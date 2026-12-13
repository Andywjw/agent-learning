import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app import agent

app = FastAPI(title="Agent Chatbot API")

# Some OpenAI-compatible gateways batch hundreds of token chunks into one
# network read. A small delay prevents the browser from batching all React
# state updates into one paint. Set to 0 to disable this display pacing.
STREAM_EVENT_DELAY_SECONDS = 0.01

# Allow CORS for the frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Serialization helpers
# ---------------------------------------------------------------------------

def serialize_message(msg: Any) -> dict:
    """Serialize a LangChain message object to a JSON-safe dict."""
    # Try model_dump (Pydantic v2) with JSON mode first
    if hasattr(msg, "model_dump"):
        try:
            d = msg.model_dump(mode="json")
            # Ensure 'type' field is present (some versions use 'role' instead)
            if "type" not in d and hasattr(msg, "type"):
                d["type"] = msg.type
            return d
        except Exception:
            pass
    # Fallback to dict()
    if hasattr(msg, "dict"):
        try:
            return msg.dict()
        except Exception:
            pass
    # Last resort
    return {
        "content": str(getattr(msg, "content", "")),
        "type": getattr(msg, "type", "unknown"),
        "id": getattr(msg, "id", None),
    }


def serialize_state(state: dict) -> dict:
    """Serialize the agent state (which contains message objects) to JSON-safe dicts."""
    result = {}
    for key, value in state.items():
        if key == "messages" and isinstance(value, list):
            result[key] = [serialize_message(m) for m in value]
        else:
            try:
                json.dumps(value)
                result[key] = value
            except (TypeError, ValueError):
                result[key] = str(value)
    return result


def format_sse(event: str, data: Any) -> str:
    """Format a Server-Sent Event string."""
    payload = json.dumps(data, default=str, ensure_ascii=False)
    return f"event: {event}\ndata: {payload}\n\n"


# ---------------------------------------------------------------------------
# API routes (LangGraph-compatible protocol for useStream)
# ---------------------------------------------------------------------------

@app.get("/")
async def root():
    return {"status": "ok"}


@app.get("/info")
async def info():
    return {"version": "1.0", "graphs": {"agent": "agent"}}


@app.post("/threads")
async def create_thread():
    thread_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    return {
        "thread_id": thread_id,
        "created_at": now,
        "updated_at": now,
        "state_updated_at": now,
        "metadata": {},
        "status": "idle",
        "config": {},
        "values": None,
    }


@app.get("/threads/{thrcead_id}/state")
async def get_thread_state(thread_id: str):
    config = {"configurable": {"thread_id": thread_id}}
    try:
        state = await agent.aget_state(config)
        if state and state.values:
            return {
                "thread_id": thread_id,
                "values": serialize_state(state.values),
                "next": list(state.next) if state.next else [],
                "tasks": [],
                "metadata": state.metadata or {},
                "created_at": datetime.now(timezone.utc).isoformat(),
                "parent_config": None,
            }
    except Exception:
        pass
    return {
        "thread_id": thread_id,
        "values": {},
        "next": [],
        "tasks": [],
        "metadata": {},
    }


@app.post("/threads/{thread_id}/runs/stream")
async def stream_run(thread_id: str, request: Request):
    body = await request.json()
    input_data = body.get("input", {})
    stream_mode = body.get("stream_mode", ["values", "messages"])
    # Normalize stream_mode to a list
    if isinstance(stream_mode, str):
        stream_mode = [stream_mode]

    # The SDK sends "messages-tuple" and "tools" which are not recognized
    # by LangGraph Python's astream(). Translate them to the modes it
    # actually supports ("messages", "updates").
    SDK_MODE_MAP = {"messages-tuple": "messages", "tools": "updates"}
    lg_stream_mode = [SDK_MODE_MAP.get(m, m) for m in stream_mode]

    config = {"configurable": {"thread_id": thread_id}}
    run_id = str(uuid.uuid4())

    async def event_stream():
        # 1. Send metadata event
        yield format_sse("metadata", {"run_id": run_id, "thread_id": thread_id})

        try:
            # 2. Stream agent output
            chunk_count = 0
            async for chunk in agent.astream(
                input_data,
                config=config,
                stream_mode=lg_stream_mode,
            ):
                # Multi-mode streaming yields (mode, data) tuples
                if isinstance(chunk, tuple) and len(chunk) == 2:
                    mode, data = chunk
                else:
                    mode = lg_stream_mode[0] if isinstance(lg_stream_mode, list) else lg_stream_mode
                    data = chunk

                chunk_count += 1
                if mode == "messages":
                    _msg = data[0] if isinstance(data, tuple) else data
                    _content = getattr(_msg, "content", "")
                    _type = type(_msg).__name__
                    print(f"chunk #{chunk_count} mode={mode} type={_type} content={_content!r}", flush=True)
                else:
                    print(f"chunk #{chunk_count} mode={mode}", flush=True)

                if mode == "values":
                    # data is the full state dict (e.g. {"messages": [...]})
                    state = serialize_state(data)
                    yield format_sse("values", state)

                elif mode == "messages":
                    # data is (message_chunk, metadata) tuple
                    if isinstance(data, tuple) and len(data) == 2:
                        message, metadata = data
                    else:
                        message = data
                        metadata = {}

                    msg_dict = serialize_message(message)

                    # The current LangGraph JS SDK expects raw message tuples:
                    #   event: messages
                    #   data: [serialized_message_chunk, metadata]
                    # Its MessageTupleManager performs chunk accumulation in the
                    # browser. The legacy messages/partial event is ignored by the
                    # current useStream implementation and only updates at `values`.
                    yield format_sse("messages", [msg_dict, metadata])
                    # Also expose the chunk through the SDK's stable custom-event
                    # callback. The frontend uses it to render token updates when
                    # a locally hosted SDK does not project `messages` events.
                    yield format_sse("custom", {"type": "message_chunk", "message": msg_dict})
                    if STREAM_EVENT_DELAY_SECONDS:
                        await asyncio.sleep(STREAM_EVENT_DELAY_SECONDS)

                elif mode == "updates":
                    # data is {node_name: state_update}
                    yield format_sse("updates", data)

            # 3. Send final values (ensure the complete state is sent)
            try:
                final_state = await agent.aget_state(config)
                if final_state and final_state.values:
                    yield format_sse("values", serialize_state(final_state.values))
            except Exception:
                pass

            # 4. Send end event
            yield format_sse("end", "done")

        except Exception as e:
            import traceback
            traceback.print_exc()
            yield format_sse("error", {"error": type(e).__name__, "message": str(e)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=2024)

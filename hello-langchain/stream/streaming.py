import os

from dotenv import load_dotenv

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.messages import AIMessageChunk
from langchain_core.utils.uuid import uuid7
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langchain.messages import AIMessage, AIMessageChunk, AnyMessage, ToolMessage
from middleware.safety_guardrail import safety_guardrail
load_dotenv()

# def get_weather(city: str) -> str:
#     """Get weather for a given city."""
#     return f"It's always sunny in {city}!"

model = ChatOpenAI(
    model=os.environ["LLM_MODEL_ID"],
    api_key=os.environ["LLM_API_KEY"],
    base_url=os.environ["LLM_BASE_URL"],
)

# agent = create_agent(
#     model=model,
#     tools=[get_weather],
#     checkpointer=InMemorySaver()
# )
## Agent progress
# config = {"configurable": {"thread_id": str(uuid7())}}
# stream = agent.stream_events(
#     {"messages": [{"role": "user", "content": "What is the weather in SF?"}]},
#     config=config,
#     version="v3",
# )

# for kind, item in stream.interleave("messages", "tool_calls"):
#     if kind == "messages":
#         for token in item.text:
#             print(token, end="", flush=True)
#     elif kind == "tool_calls":
#         print(f"\nTool call: {item.tool_name}({item.input})")
#         for delta in item.output_deltas:
#             print(delta, end="", flush=True)
#         print(f"\nTool result: {item.output}")
#
# final_state = stream.output

## LLM tokens
# for chunk in agent.stream(
#     {"messages": [{"role": "user", "content": "What is the weather in SF?"}]},
#     stream_mode="messages",
#     version="v2",
# ):
#     if chunk["type"] == "messages":
#         token, metadata = chunk["data"]
#         print(f"node: {metadata['langgraph_node']}")
#         print(f"content: {token.content_blocks}")
#         print("\n")

# for chunk in agent.stream(
#     {"messages": [{"role": "user", "content": "What is the weather in SF?"}]},
#     stream_mode="custom",
#     version="v2",
# ):
#     if chunk["type"] == "custom":
#         print(chunk["data"])

# stream = agent.stream_events(
#     {"messages": [{"role": "user", "content": "What is the weather in SF?"}]},
#     version="v3",
# )
# for message in stream.messages:
#     for token in message.reasoning:
#         print(f"[thinking] {token}", end="")
#     for token in message.text:
#         print(token, end="", flush=True)

def get_weather(city: str) -> str:
    """Get weather for a given city."""

    return f"It's always sunny in {city}!"


agent = create_agent(model, tools=[get_weather])


def _render_message_chunk(token: AIMessageChunk) -> None:
    if token.text:
        print(token.text, end="|")
    if token.tool_call_chunks:
        print(token.tool_call_chunks)
    # N.B. all content is available through token.content_blocks


def _render_completed_message(message: AnyMessage) -> None:
    if isinstance(message, AIMessage) and message.tool_calls:
        print(f"Tool calls: {message.tool_calls}")
    if isinstance(message, ToolMessage):
        print(f"Tool response: {message.content_blocks}")


input_message = {"role": "user", "content": "What is the weather in Boston?"}
for chunk in agent.stream(
    {"messages": [input_message]},
    stream_mode=["messages", "updates"],
    version="v2",
):
    if chunk["type"] == "messages":
        token, metadata = chunk["data"]
        if isinstance(token, AIMessageChunk):
            _render_message_chunk(token)
    elif chunk["type"] == "updates":
        for source, update in chunk["data"].items():
            if source in ("model", "tools"):  # `source` captures node name
                _render_completed_message(update["messages"][-1])
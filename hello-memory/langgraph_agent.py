from typing import TypedDict, Annotated, Sequence
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage
from mem0 import Memory
from openai import OpenAI
import os

# Mem0 configuration from existing config
mem0_config = {
    "llm": {
        "provider": "openai",
        "config": {
            "openai_base_url": "https://test-openai-inner.speiyou.com/service-ai/openai-compatible/v1",
            "api_key": "test",
            "model": "deepseek-v4-flash"
        },
    },
    "embedder": {
        "provider": "openai",
        "config": {
            "openai_base_url": "https://test-openai.speiyou.com/service-ai/openai-compatible/v1",
            "api_key": "front-test",
            "model": "text-embedding-v4",
            "embedding_dims": 1536
        },
    },
    "vector_store": {
        "provider": "qdrant",
        "config": {
            "path": f"/tmp/qdrant_mem0_{os.getpid()}"  # Use process-specific path
        }
    }
}

# Lazy initialization to avoid conflicts with Flask reloader
_memory_instance = None

def get_memory():
    """Get or create the Memory singleton instance"""
    global _memory_instance
    if _memory_instance is None:
        _memory_instance = Memory.from_config(config_dict=mem0_config)
    return _memory_instance

# Initialize OpenAI client
client = OpenAI(
    base_url="https://test-openai-inner.speiyou.com/service-ai/openai-compatible/v1",
    api_key="test"
)


class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], add_messages]
    user_id: str
    relevant_memories: list


def retrieve_memories(state: AgentState):
    """Retrieve relevant memories for the user"""
    user_id = state["user_id"]
    messages = state["messages"]

    # Get the last user message
    last_message = messages[-1].content if messages else ""

    # Search for relevant memories
    try:
        memory = get_memory()
        memories = memory.search(
            query=last_message,
            filters={"user_id": user_id},
            limit=5
        )

        # Extract memory strings from results
        relevant_memories = []
        if memories and isinstance(memories, dict) and "results" in memories:
            for mem in memories["results"]:
                if isinstance(mem, dict) and "memory" in mem:
                    relevant_memories.append(mem["memory"])

            if relevant_memories:
                print(f"Retrieved {len(relevant_memories)} relevant memories for user {user_id}")

    except Exception as e:
        print(f"Error retrieving memories: {e}")
        relevant_memories = []

    return {"relevant_memories": relevant_memories}


def generate_response(state: AgentState):
    """Generate response using LLM with memory context"""
    messages = state["messages"]
    relevant_memories = state.get("relevant_memories", [])

    # Build system message with memory context
    system_message = "You are a helpful assistant with memory of past conversations."
    if relevant_memories:
        system_message += "\n\nRelevant memories from past conversations:\n"
        for i, mem in enumerate(relevant_memories, 1):
            system_message += f"{i}. {mem}\n"

    # Prepare messages for API call
    api_messages = [{"role": "system", "content": system_message}]

    for msg in messages:
        if isinstance(msg, HumanMessage):
            api_messages.append({"role": "user", "content": msg.content})
        elif isinstance(msg, AIMessage):
            api_messages.append({"role": "assistant", "content": msg.content})

    # Call LLM
    try:
        response = client.chat.completions.create(
            model="deepseek-v4-flash",
            messages=api_messages,
            temperature=0.7
        )
        ai_message = AIMessage(content=response.choices[0].message.content)
    except Exception as e:
        print(f"Error generating response: {e}")
        ai_message = AIMessage(content=f"Sorry, I encountered an error: {str(e)}")

    return {"messages": [ai_message]}


def save_to_memory(state: AgentState):
    """Save the conversation to memory"""
    messages = state["messages"]
    user_id = state["user_id"]

    # Get the last user message and AI response
    if len(messages) >= 2:
        user_message = messages[-2].content if isinstance(messages[-2], HumanMessage) else None
        ai_message = messages[-1].content if isinstance(messages[-1], AIMessage) else None

        if user_message:
            try:
                # Save user message to memory
                memory = get_memory()
                memory.add(user_message, user_id=user_id, agent_id="chat-agent")
            except Exception as e:
                print(f"Error saving to memory: {e}")

    return {}


# Build the graph
workflow = StateGraph(AgentState)

# Add nodes
workflow.add_node("retrieve_memories", retrieve_memories)
workflow.add_node("generate_response", generate_response)
workflow.add_node("save_to_memory", save_to_memory)

# Add edges
workflow.set_entry_point("retrieve_memories")
workflow.add_edge("retrieve_memories", "generate_response")
workflow.add_edge("generate_response", "save_to_memory")
workflow.add_edge("save_to_memory", END)

# Compile the graph
app = workflow.compile()


def chat(user_input: str, user_id: str = "default_user"):
    """Main chat function"""
    initial_state = {
        "messages": [HumanMessage(content=user_input)],
        "user_id": user_id,
        "relevant_memories": []
    }

    result = app.invoke(initial_state)

    # Extract the AI response
    ai_response = result["messages"][-1].content
    return ai_response


if __name__ == "__main__":
    print("Chat Agent with Memory (type 'quit' to exit)")
    print("-" * 50)

    user_id = input("Enter your user ID (or press Enter for 'default_user'): ").strip()
    if not user_id:
        user_id = "default_user"

    while True:
        user_input = input(f"\n[{user_id}] You: ").strip()

        if user_input.lower() in ['quit', 'exit', 'q']:
            print("Goodbye!")
            break

        if not user_input:
            continue

        try:
            response = chat(user_input, user_id)
            print(f"\nAssistant: {response}")
        except Exception as e:
            print(f"\nError: {e}")

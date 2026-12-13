import os

from dotenv import load_dotenv

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.utils.uuid import uuid7
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.postgres import PostgresSaver
from langchain.agents import create_agent, AgentState
load_dotenv()

def get_weather(city: str) -> str:
    """Get weather for a given city."""
    return f"It's always sunny in {city}!"

class CustomAgentState(AgentState):
    user_id: str
    preferences: dict

model = ChatOpenAI(
    model=os.environ["LLM_MODEL_ID"],
    api_key=os.environ["LLM_API_KEY"],
    base_url=os.environ["LLM_BASE_URL"],
)

def get_user_info() -> str:
    """Look up information about the current user."""
    return "No user profile on file."

# # in-memory-checkpointer
# agent = create_agent(
#     model=model,
#     tools=[get_user_info],
#     checkpointer=InMemorySaver(),
# )

DB_URI = "postgresql://db_rw:yg3dwvFFwf%26fIFzQ@10.108.4.59:5432/learning"
with PostgresSaver.from_conn_string(DB_URI) as checkpointer:
    checkpointer.setup() # auto create tables in PostgreSQL
    agent = create_agent(
        model,
        tools=[get_user_info],
        state_schema=CustomAgentState,
        checkpointer=checkpointer,
    )

    thread_config = {"configurable": {"thread_id": "1"}}
    response = agent.invoke(
        {"messages": [{"role": "user", "content": "Hi! My name is Bob."}],
         "user_id": "user_123",
         "preferences": {"theme": "dark"}
         },
        thread_config,
    )["messages"][-1].content

    print(response)  # "Hi Bob! Nice to see you here. How are you doing?"

    response = agent.invoke(
        {"messages": [{"role": "user", "content": "What's my name?"}],
         "user_id": "user_123",
         "preferences": {"theme": "dark"}
         },
        thread_config,
    )["messages"][-1].content

    print(response)  # "You are Bob!"
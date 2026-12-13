import os

from dotenv import load_dotenv
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

load_dotenv()

model = ChatOpenAI(
    model=os.environ["LLM_MODEL_ID"],
    api_key=os.environ["LLM_API_KEY"],
    base_url=os.environ["LLM_BASE_URL"],
    streaming=True,
)


@tool
def get_weather(city: str) -> str:
    """Get the current weather for a given city."""
    weather_data = {
        "beijing": "晴, 25°C, 湿度 40%",
        "shanghai": "多云, 22°C, 湿度 65%",
        "san francisco": "Foggy, 16°C, 湿度 80%",
    }
    return weather_data.get(city.lower(), f"暂无 {city} 的天气数据，预计晴朗 20°C")


@tool
def search_web(query: str) -> str:
    """Search the web for information on a given query."""
    return f"搜索结果: 找到了关于 '{query}' 的 3 条相关信息。这是模拟搜索结果。"


tools = [get_weather, search_web]
model_with_tools = model.bind_tools(tools)


async def call_model(state: MessagesState, config: RunnableConfig) -> dict:
    """Call the model while preserving LangGraph's streaming callbacks.

    Python 3.10 cannot automatically propagate LangGraph's runnable context
    into every async model call. Passing ``config`` explicitly is required;
    otherwise ``stream_mode="messages"`` receives one aggregated AIMessage
    instead of a sequence of AIMessageChunk objects.
    """
    response = await model_with_tools.ainvoke(state["messages"], config=config)
    return {"messages": [response]}


builder = StateGraph(MessagesState)
builder.add_node("model", call_model)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "model")
builder.add_conditional_edges("model", tools_condition)
builder.add_edge("tools", "model")

agent = builder.compile()

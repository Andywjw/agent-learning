from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore
from langchain_core.messages import HumanMessage, AIMessage  # 导入消息类型

def echo_node(state: MessagesState):
    # 取最后一条用户消息，通过 .content 属性获取内容
    user_message = state["messages"][-1].content
    # 返回的消息也必须是消息对象（或包含消息的列表）
    return {"messages": [AIMessage(content=f"You said: {user_message}")]}

# 构建图
builder = StateGraph(MessagesState)
builder.add_node("echo", echo_node)
builder.add_edge(START, "echo")
builder.add_edge("echo", END)

checkpointer = InMemorySaver()
store = InMemoryStore()  # 若不需要可移除

graph = builder.compile(checkpointer=checkpointer, store=store)

config = {"configurable": {"thread_id": "thread-1"}}
result = graph.invoke(
    {"messages": [HumanMessage(content="Hi, my name is Bob.")]},  # 使用 HumanMessage 对象
    config
)
print(result)
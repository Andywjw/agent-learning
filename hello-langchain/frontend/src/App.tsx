import { useState, useRef, useEffect } from "react";
import { useStream } from "@langchain/langgraph-sdk/react";
import type { BaseMessage } from "langchain";

interface AgentState {
  messages: BaseMessage[];
}

type MessageData = Record<string, unknown>;

function normalizeChunk(chunk: MessageData): MessageData {
  const type = typeof chunk.type === "string" ? chunk.type : "unknown";
  return {
    ...chunk,
    type: type.endsWith("MessageChunk")
      ? type.slice(0, -"MessageChunk".length).toLowerCase()
      : type,
  };
}

function appendChunk(messages: MessageData[], chunk: MessageData): MessageData[] {
  const normalized = normalizeChunk(chunk);
  const id = normalized.id;
  const index = messages.findIndex((message) => message.id === id);
  if (index === -1) return [...messages, normalized];

  const previous = messages[index];
  const previousContent = previous.content;
  const chunkContent = normalized.content;
  const content =
    typeof previousContent === "string" && typeof chunkContent === "string"
      ? previousContent + chunkContent
      : chunkContent ?? previousContent;
  const next = [...messages];
  next[index] = { ...previous, ...normalized, content };
  return next;
}

function App() {
  const [input, setInput] = useState("");
  const [renderedMessages, setRenderedMessages] = useState<MessageData[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const stream = useStream<AgentState>({
    apiUrl: "http://localhost:2024",
    assistantId: "agent",
    onCustomEvent: (data) => {
      const event = data as { type?: string; message?: MessageData };
      if (event.type === "message_chunk" && event.message != null) {
        setRenderedMessages((previous) => appendChunk(previous, event.message!));
      }
    },
  });

  const messages = renderedMessages.length > 0 ? renderedMessages : stream.messages ?? [];

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || stream.isLoading) return;
    const content = input.trim();
    setRenderedMessages((previous) => [
      ...previous,
      { type: "human", content, id: `local-${Date.now()}` },
    ]);
    stream.submit({
      messages: [{ type: "human", content }],
    } as Partial<AgentState>);
    setInput("");
  };

  const getMessageType = (msg: Record<string, unknown>): string =>
    (msg.type as string) ?? "unknown";

  const getMessageContent = (msg: Record<string, unknown>): string => {
    const content = msg.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
        .map((part: unknown) =>
          typeof part === "string" ? part : (part as { text?: string })?.text ?? "",
        )
        .join("");
    }
    return String(content ?? "");
  };

  const getMessageLabel = (type: string): string => {
    const labels: Record<string, string> = {
      human: "你",
      ai: "Agent",
      tool: "Tool",
      system: "System",
    };
    return labels[type] ?? type;
  };

  const getErrorMessage = (error: unknown): string => {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    if (error && typeof error === "object" && "message" in error) {
      return String((error as { message: unknown }).message);
    }
    return String(error);
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <h1>Agent Chatbot</h1>
          <span className={`status ${stream.isLoading ? "loading" : "idle"}`}>
            {stream.isLoading ? "thinking..." : "online"}
          </span>
        </div>
      </header>

      <div className="messages-container">
        {messages.length === 0 && !stream.isLoading && (
          <div className="empty-state">
            <div className="empty-icon">💬</div>
            <p>发送消息开始对话</p>
            <p className="hint">试试问天气或搜索信息</p>
          </div>
        )}

        {messages.map((msg, i) => {
          const m = msg as Record<string, unknown>;
          const type = getMessageType(m);
          const content = getMessageContent(m);
          const label = getMessageLabel(type);
          // Skip empty AI messages (during streaming, content may be empty briefly)
          if (type === "ai" && !content && !(m as { tool_calls?: unknown[] }).tool_calls?.length) {
            return null;
          }
          return (
            <div key={i} className={`message message-${type}`}>
              <div className="message-bubble">
                <div className="message-label">{label}</div>
                <div className="message-content">{content}</div>
                {(m as { tool_calls?: Array<{ name: string; args: unknown }> }).tool_calls?.map(
                  (tc, j) => (
                    <div key={j} className="tool-call">
                      🔧 {tc.name}({JSON.stringify(tc.args)})
                    </div>
                  ),
                )}
              </div>
            </div>
          );
        })}

        {stream.isLoading && messages.length > 0 && (
          <div className="message message-ai">
            <div className="message-bubble">
              <div className="message-label">Agent</div>
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {stream.error != null && (
        <div className="error-bar">⚠ {getErrorMessage(stream.error)}</div>
      )}

      <form className="input-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入消息..."
          disabled={stream.isLoading}
          autoFocus
        />
        {stream.isLoading ? (
          <button type="button" onClick={() => void stream.stop()} className="btn-stop">
            停止
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()} className="btn-send">
            发送
          </button>
        )}
      </form>
    </div>
  );
}

export default App;

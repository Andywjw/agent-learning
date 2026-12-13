# Chat Agent with Mem0 Memory

A simple chat agent built with LangGraph and Mem0, featuring persistent memory across conversations.

## Features

- **LangGraph Integration**: State-based conversation flow with memory retrieval and storage
- **Mem0 Memory**: Persistent memory that remembers user preferences and past conversations
- **Web Interface**: Simple and beautiful chat interface
- **User Management**: Support for multiple users with separate memory contexts

## Architecture

The agent consists of three main nodes in the LangGraph workflow:

1. **Retrieve Memories**: Searches for relevant past conversations based on the current input
2. **Generate Response**: Uses LLM with memory context to generate contextual responses
3. **Save to Memory**: Stores the conversation for future reference

## Setup

### 1. Install Dependencies

```bash
pip install -r requirements.txt
```

**Optional: For enhanced NLP features (lemmatization, etc.):**
```bash
pip install mem0ai[nlp]
```

**Note:** The basic installation includes `fastembed` for BM25 keyword search. The NLP features are optional but can improve memory quality.

### 2. Configuration

The agent uses the configuration from `mem0_base_operation.py`:
- LLM Provider: OpenAI-compatible API (DeepSeek)
- Embedder: Custom text embedding model
- Vector Store: Default (can be configured to use PostgreSQL/pgvector)

### 3. Run the Application

#### Option A: Command Line Interface

```bash
python langgraph_agent.py
```

#### Option B: Web Interface

```bash
python web_server.py
```

Then open your browser and navigate to: `http://localhost:5012`

## Usage

### Command Line

1. Run the script
2. Enter your user ID (or press Enter for default)
3. Start chatting! The agent will remember your preferences and past conversations
4. Type 'quit' to exit

### Web Interface

1. Open the web page in your browser
2. Enter your user ID in the header (optional)
3. Type your message and click Send or press Enter
4. The agent will respond with context from your previous conversations

## How Memory Works

- Each conversation is stored with the user_id and agent_id
- When you send a message, the system searches for relevant past conversations
- The top 5 most relevant memories are retrieved and used as context
- This allows the agent to provide personalized responses based on your history

## Example Conversations

The system automatically extracts and stores key information from conversations:

**Session 1:**
```
You: My name is 吴俊伟 (Wu Junwei)
Assistant: Nice to meet you, 吴俊伟! How can I help you today?
[System stores: "User's name is 吴俊伟 (Wu Junwei)"]

You: I really like Tesla cars
Assistant: That's great! Tesla makes some impressive electric vehicles.
[System stores: "User likes Tesla cars"]

You: I work in Beijing
Assistant: Beijing is a wonderful city! How's work going?
[System stores: "User works in Beijing"]
```

**Session 2 (same user_id, later time):**
```
You: What's my name?
Assistant: Your name is 吴俊伟 (Wu Junwei).
[Retrieved from memory]

You: Where do I work?
Assistant: You work in Beijing.
[Retrieved from memory]

You: What kind of cars do I like?
Assistant: You like Tesla cars.
[Retrieved from memory]
```

The memory system automatically:
- Extracts key facts from conversations
- Stores them with relevance scores
- Retrieves the most relevant memories for each query
- Provides contextual responses based on past interactions

## Managing Memories

### View All Memories for a User

```python
from langgraph_agent import get_memory

memory = get_memory()
all_memories = memory.get_all(filters={"user_id": "1234"})
print(all_memories)
```

### Search Memories

```python
results = memory.search(
    query="Tesla",
    filters={"user_id": "1234"},
    limit=5
)
for result in results["results"]:
    print(f"Memory: {result['memory']}")
    print(f"Score: {result['score']}")
    print(f"Created: {result['created_at']}")
```

### Memory Storage

- **Default**: Memories are stored in `/tmp/qdrant_mem0_{process_id}` (local Qdrant)
- **Production**: Configure pgvector in `mem0_config` for persistent storage
- Each process uses its own Qdrant instance to avoid lock conflicts

## File Structure

```
.
├── langgraph_agent.py      # Core agent with LangGraph and Mem0 integration
├── web_server.py            # Flask web server
├── templates/
│   └── index.html          # Web interface
├── mem0_base_operation.py  # Mem0 configuration
├── requirements.txt        # Python dependencies
└── README.md              # This file
```

## Customization

### Change LLM Model

Edit the `mem0_config` in `langgraph_agent.py`:

```python
mem0_config = {
    "llm": {
        "provider": "openai",
        "config": {
            "model": "your-model-name"
        }
    }
}
```

### Add Vector Store

Uncomment and configure the vector_store section in `mem0_config`:

```python
"vector_store": {
    "provider": "pgvector",
    "config": {
        "host": "your-host",
        "port": "5432",
        "dbname": "mem0",
        # ... other config
    }
}
```

## Troubleshooting

- **Connection errors**: Check your API endpoints and credentials
- **Memory not persisting**: Ensure you're using the same user_id across conversations
- **Web interface not loading**: Make sure Flask is running and port 5000 is available

## License

MIT

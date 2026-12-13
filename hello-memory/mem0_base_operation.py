import os

from mem0 import Memory

config = {
    "llm" : {
        "provider": "openai",
        "config": {"openai_base_url": "https://test-openai-inner.speiyou.com/service-ai/openai-compatible/v1",
                   "api_key": "test",
                   "model": "deepseek-v4-flash"},
    },
    "embedder": {
        "provider": "openai",
        "config": {"openai_base_url": "https://test-openai.speiyou.com/service-ai/openai-compatible/v1",
                   "api_key": "front-test",
                   "model": "text-embedding-v4", "embedding_dims": 1536},
    }
    # ,
    # "vector_store": {
    #     "provider": "pgvector",
    #     "config": {
    #         "host": os.getenv("PGVECTOR_HOST"),
    #         "port": os.getenv("PGVECTOR_PORT", "80"),
    #         "dbname": os.getenv("PGVECTOR_DBNAME", "mem0"),
    #         "user": os.getenv("PGVECTOR_USER"),
    #         "password": os.getenv("PGVECTOR_PASSWORD"),
    #         "collection_name": "memories",
    #     },
    # }
}

m = Memory.from_config(config_dict=config)

debug = True
# Using only user_id
result = m.add("I like pizza", user_id="alice")
if debug:
    print(result)

result = m.add("I hate pizza", user_id="alice")
if debug:
    print(result)

result = m.add("I like football", user_id="alice", metadata={"category": "hobbies"})
if debug:
    print(result)

# Using both user_id and agent_id
result = m.add("I like pizza", user_id="alice", agent_id="food-assistant")
if debug:
    print(result)

result = m.get_all(filters={"user_id": "alice"})
print(result)
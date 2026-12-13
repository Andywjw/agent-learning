"""
Debug script to understand mem0 search() return structure
"""
from langgraph_agent import get_memory
import json

def debug_mem0_api():
    print("=" * 60)
    print("Debugging mem0 API structure")
    print("=" * 60)

    try:
        memory = get_memory()
        print("\n✓ Memory instance created")

        # Add a test memory
        print("\n1. Adding test memory...")
        add_result = memory.add(
            "I love debugging Python code",
            user_id="debug_user",
            agent_id="chat-agent"
        )
        print(f"   Add result type: {type(add_result)}")
        print(f"   Add result: {add_result}")

        # Search for memories
        print("\n2. Searching for memories...")
        search_result = memory.search(
            query="Python",
            filters={"user_id": "debug_user"},
            limit=5
        )

        print(f"\n   Search result type: {type(search_result)}")
        print(f"   Search result: {search_result}")

        # Inspect structure
        if search_result:
            print("\n3. Detailed structure inspection:")

            if isinstance(search_result, list):
                print(f"   - It's a list with {len(search_result)} items")
                if search_result:
                    print(f"   - First item type: {type(search_result[0])}")
                    print(f"   - First item: {search_result[0]}")
                    if isinstance(search_result[0], dict):
                        print(f"   - Keys: {search_result[0].keys()}")

            elif isinstance(search_result, dict):
                print(f"   - It's a dict")
                print(f"   - Keys: {search_result.keys()}")
                for key, value in search_result.items():
                    print(f"   - {key}: {type(value)} = {value[:100] if isinstance(value, str) else value}")

            else:
                print(f"   - Unknown type: {type(search_result)}")

        # Get all memories for this user
        print("\n4. Getting all memories...")
        try:
            all_memories = memory.get_all(filters={"user_id": "debug_user"})
            print(f"   Get_all result type: {type(all_memories)}")
            print(f"   Get_all result: {all_memories}")
        except Exception as e:
            print(f"   Error with get_all: {e}")

        print("\n" + "=" * 60)
        print("✓ Debug complete")
        print("=" * 60)

    except Exception as e:
        print(f"\n✗ Error: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    debug_mem0_api()

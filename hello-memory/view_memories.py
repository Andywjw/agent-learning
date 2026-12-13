"""
Script to view all memories for a specific user
"""
from langgraph_agent import get_memory
import sys
from datetime import datetime

def view_memories(user_id):
    """View all memories for a user"""
    print("=" * 70)
    print(f"Memories for user: {user_id}")
    print("=" * 70)

    try:
        memory = get_memory()

        # Get all memories for this user
        result = memory.get_all(filters={"user_id": user_id})

        if not result:
            print("\nNo memories found for this user.")
            return

        # Handle different return formats
        memories = result.get("results", result) if isinstance(result, dict) else result

        if not memories:
            print("\nNo memories found for this user.")
            return

        print(f"\nFound {len(memories)} memories:\n")

        for i, mem in enumerate(memories, 1):
            if isinstance(mem, dict):
                print(f"{i}. Memory: {mem.get('memory', 'N/A')}")
                print(f"   ID: {mem.get('id', 'N/A')}")
                print(f"   Agent: {mem.get('agent_id', 'N/A')}")

                created = mem.get('created_at', 'N/A')
                if created != 'N/A':
                    try:
                        created_dt = datetime.fromisoformat(created.replace('Z', '+00:00'))
                        created = created_dt.strftime('%Y-%m-%d %H:%M:%S')
                    except:
                        pass
                print(f"   Created: {created}")

                if 'score' in mem:
                    print(f"   Score: {mem['score']:.4f}")

                print()
            else:
                print(f"{i}. {mem}\n")

        print("=" * 70)

    except Exception as e:
        print(f"\nError retrieving memories: {e}")
        import traceback
        traceback.print_exc()


def search_memories(user_id, query):
    """Search memories for a user"""
    print("=" * 70)
    print(f"Searching memories for user: {user_id}")
    print(f"Query: {query}")
    print("=" * 70)

    try:
        memory = get_memory()

        result = memory.search(
            query=query,
            filters={"user_id": user_id},
            limit=10
        )

        if not result or not result.get("results"):
            print("\nNo matching memories found.")
            return

        memories = result["results"]
        print(f"\nFound {len(memories)} matching memories:\n")

        for i, mem in enumerate(memories, 1):
            print(f"{i}. Memory: {mem.get('memory', 'N/A')}")
            print(f"   Relevance Score: {mem.get('score', 0):.4f}")
            print(f"   Created: {mem.get('created_at', 'N/A')}")
            print()

        print("=" * 70)

    except Exception as e:
        print(f"\nError searching memories: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage:")
        print("  View all memories:    python view_memories.py <user_id>")
        print("  Search memories:      python view_memories.py <user_id> <search_query>")
        print("\nExamples:")
        print("  python view_memories.py 1234")
        print("  python view_memories.py 1234 'Tesla'")
        sys.exit(1)

    user_id = sys.argv[1]

    if len(sys.argv) >= 3:
        query = " ".join(sys.argv[2:])
        search_memories(user_id, query)
    else:
        view_memories(user_id)

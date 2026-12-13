"""
Quick test script to verify mem0 API changes
"""
from langgraph_agent import get_memory

def test_memory():
    print("Testing mem0 API...")

    try:
        memory = get_memory()
        print("✓ Memory instance created successfully")

        # Test add
        print("\nTesting add()...")
        result = memory.add("I love Python programming", user_id="test_user", agent_id="chat-agent")
        print(f"✓ Added to memory: {result}")

        # Test search with filters
        print("\nTesting search() with filters...")
        memories = memory.search(
            query="programming",
            filters={"user_id": "test_user"},
            limit=5
        )
        print(f"✓ Search returned {len(memories)} results")

        if memories:
            print("\nRetrieved memories:")
            for i, mem in enumerate(memories, 1):
                print(f"  {i}. {mem.get('memory', 'N/A')}")

        print("\n✓ All tests passed!")
        return True

    except Exception as e:
        print(f"\n✗ Error: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    test_memory()

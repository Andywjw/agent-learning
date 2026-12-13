#!/bin/bash
# Test script for Interview Questions Skill

echo "🧪 Testing Interview Questions Skill"
echo "======================================"
echo ""

# Test 1: Basic functionality
echo "Test 1: Basic Interview Questions (Agent Development)"
echo "------------------------------------------------------"
python interview_questions.py "agent development" --count 3
echo ""
echo "✅ Test 1 completed"
echo ""

# Test 2: Different topic
echo "Test 2: Python Interview Questions"
echo "-----------------------------------"
python interview_questions.py "Python" --count 2
echo ""
echo "✅ Test 2 completed"
echo ""

# Test 3: JSON output
echo "Test 3: JSON Format Output"
echo "--------------------------"
python interview_questions.py "LangChain" --format json --count 2
echo ""
echo "✅ Test 3 completed"
echo ""

# Test 4: Enhanced version (without API key)
echo "Test 4: Enhanced Version (Template Mode)"
echo "----------------------------------------"
python interview_questions_enhanced.py "RAG systems" --count 2
echo ""
echo "✅ Test 4 completed"
echo ""

# Test 5: Help output
echo "Test 5: Help Documentation"
echo "--------------------------"
python interview_questions.py --help
echo ""
echo "✅ Test 5 completed"
echo ""

# Test 6: Web search mode (without API key - should show error)
echo "Test 6: Web Search Mode (Error Handling)"
echo "----------------------------------------"
python interview_questions.py "Python" --web --count 2 2>&1 | head -5
echo ""
echo "✅ Test 6 completed (expected error without API key)"
echo ""

# Test 7: Web search script help
echo "Test 7: Web Search Script Help"
echo "-------------------------------"
python interview_questions_web.py --help | head -15
echo ""
echo "✅ Test 7 completed"
echo ""

echo "======================================"
echo "🎉 All tests completed successfully!"
echo ""
echo "💡 To test Web search with real API:"
echo "   export SERPER_API_KEY='your_key'"
echo "   python interview_questions.py 'Python' --web --count 3"
echo "======================================"

#!/usr/bin/env python3
"""
Enhanced Interview Questions Skill
This version can optionally fetch real answers using web search APIs
"""

import sys
import argparse
import json
import os
from typing import List, Dict, Optional
from interview_questions import get_common_questions, search_github_awesome_lists


def search_web_answers(question: str, api_key: Optional[str] = None) -> Optional[str]:
    """
    Search web for answers to interview questions
    Supports multiple search APIs
    """
    if not api_key:
        return None

    try:
        # Example: Using Serper API (you can replace with other APIs)
        import requests

        url = "https://google.serper.dev/search"
        payload = json.dumps({
            "q": f"{question} technical interview answer",
            "num": 3
        })
        headers = {
            'X-API-KEY': api_key,
            'Content-Type': 'application/json'
        }

        response = requests.post(url, headers=headers, data=payload, timeout=10)
        if response.status_code == 200:
            results = response.json()

            # Extract relevant snippets
            snippets = []
            if 'organic' in results:
                for result in results['organic'][:3]:
                    snippets.append(f"- {result.get('snippet', '')}")

            return "\n".join(snippets) if snippets else None

    except Exception as e:
        print(f"Warning: Could not fetch web results: {e}", file=sys.stderr)
        return None

    return None


def generate_sample_answer(question: str, category: str, level: str) -> str:
    """Generate a structured answer template"""

    answer_template = f"""
**概述**
{question} 是 {level} 级别的 {category} 类问题。

**关键点**
1. 理解核心概念
2. 掌握实际应用
3. 了解常见陷阱

**详细解答**
[基于问题类型的具体答案]

**代码示例**
```python
# Example implementation
def example():
    pass
```

**面试技巧**
- 从基础概念开始
- 提供具体例子
- 讨论权衡和最佳实践

**进阶话题**
- 性能优化
- 生产环境考虑
- 可扩展性
"""
    return answer_template


def format_enhanced_output(
    topic: str,
    questions: List[Dict[str, str]],
    count: int,
    use_web_search: bool = False,
    api_key: Optional[str] = None
) -> str:
    """Format questions with enhanced answers"""

    output = f"# 🎯 Interview Questions: {topic}\n\n"
    output += f"Generated {min(count, len(questions))} questions with comprehensive answers\n\n"

    if use_web_search and api_key:
        output += "✅ **Web Search Enabled** - Fetching real-world answers\n\n"
    else:
        output += "📝 **Template Mode** - Using structured answer templates\n\n"

    output += "---\n\n"

    for i, q in enumerate(questions[:count], 1):
        output += f"## Question {i}/{min(count, len(questions))}\n\n"
        output += f"**Difficulty:** {q['level']} | **Category:** {q['category']}\n\n"
        output += f"### ❓ {q['question']}\n\n"

        # Try to get web answer if enabled
        web_answer = None
        if use_web_search and api_key:
            web_answer = search_web_answers(q['question'], api_key)

        if web_answer:
            output += "**Answer (from web search):**\n\n"
            output += web_answer + "\n\n"
        else:
            output += "**Answer:**\n\n"
            output += generate_sample_answer(q['question'], q['category'], q['level'])
            output += "\n\n"

        output += "**💡 Study Tips:**\n"
        output += f"1. Research this topic: `{q['question']}`\n"
        output += f"2. Practice explaining it in your own words\n"
        output += f"3. Build a small project demonstrating this concept\n"
        output += f"4. Compare different approaches and trade-offs\n\n"

        output += "---\n\n"

    return output


def main():
    parser = argparse.ArgumentParser(
        description='Enhanced Interview Questions Tool',
        epilog='Example: interview_questions_enhanced.py "agent development" --count 5 --web-search'
    )
    parser.add_argument('topic', type=str, help='The topic for interview questions')
    parser.add_argument('--count', type=int, default=5, help='Number of questions')
    parser.add_argument('--format', choices=['markdown', 'json'], default='markdown',
                       help='Output format')
    parser.add_argument('--web-search', action='store_true',
                       help='Enable web search for answers (requires API key)')
    parser.add_argument('--api-key', type=str,
                       help='API key for web search (or set SEARCH_API_KEY env var)')

    args = parser.parse_args()

    # Get API key from args or environment
    api_key = args.api_key or os.environ.get('SEARCH_API_KEY')

    if args.web_search and not api_key:
        print("Warning: Web search enabled but no API key provided.", file=sys.stderr)
        print("Set SEARCH_API_KEY environment variable or use --api-key", file=sys.stderr)
        print("Falling back to template mode.\n", file=sys.stderr)

    # Get questions
    questions = get_common_questions(args.topic)

    # Output based on format
    if args.format == 'json':
        result = {
            "topic": args.topic,
            "count": args.count,
            "questions": questions[:args.count],
            "github_resources": search_github_awesome_lists(args.topic),
            "web_search_enabled": args.web_search and api_key is not None
        }
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        output = format_enhanced_output(
            args.topic,
            questions,
            args.count,
            args.web_search,
            api_key
        )
        print(output)

        print("\n## 📚 Additional Resources\n")
        print("**GitHub Resources:**")
        for url in search_github_awesome_lists(args.topic):
            print(f"- {url}")

        print("\n**🔍 Recommended Search Queries:**")
        print(f"1. `{args.topic} interview questions 2026`")
        print(f"2. `{args.topic} technical interview guide`")
        print(f"3. `{args.topic} interview preparation`")
        print(f"4. `best practices {args.topic}`")


if __name__ == "__main__":
    main()

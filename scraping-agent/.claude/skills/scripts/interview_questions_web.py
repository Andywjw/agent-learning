#!/usr/bin/env python3
"""
Web-based Interview Questions Finder
Uses web search to find REAL interview questions from the internet
"""

import sys
import argparse
import json
import os
import re
from typing import List, Dict, Optional


def search_questions_serper(query: str, api_key: str, num_results: int = 10) -> List[Dict]:
    """
    Search for interview questions using Serper API
    """
    try:
        import requests

        url = "https://google.serper.dev/search"
        payload = json.dumps({
            "q": query,
            "num": num_results
        })
        headers = {
            'X-API-KEY': api_key,
            'Content-Type': 'application/json'
        }

        response = requests.post(url, headers=headers, data=payload, timeout=10)

        if response.status_code == 200:
            results = response.json()
            extracted_questions = []

            # Extract from organic results
            if 'organic' in results:
                for result in results['organic']:
                    extracted_questions.append({
                        'title': result.get('title', ''),
                        'snippet': result.get('snippet', ''),
                        'link': result.get('link', ''),
                        'source': result.get('link', '').split('/')[2] if '/' in result.get('link', '') else 'unknown'
                    })

            # Extract from people also ask
            if 'peopleAlsoAsk' in results:
                for paa in results['peopleAlsoAsk']:
                    extracted_questions.append({
                        'title': paa.get('question', ''),
                        'snippet': paa.get('snippet', ''),
                        'link': paa.get('link', ''),
                        'source': 'Google People Also Ask'
                    })

            return extracted_questions
        else:
            print(f"Error: API returned status code {response.status_code}", file=sys.stderr)
            return []

    except ImportError:
        print("Error: 'requests' library not installed. Run: pip install requests", file=sys.stderr)
        return []
    except Exception as e:
        print(f"Error searching web: {e}", file=sys.stderr)
        return []


def extract_questions_from_results(results: List[Dict], count: int) -> List[Dict]:
    """
    Extract and parse interview questions from search results
    """
    questions = []

    for result in results[:count * 2]:  # Get more than needed to filter
        title = result.get('title', '')
        snippet = result.get('snippet', '')
        link = result.get('link', '')
        source = result.get('source', 'unknown')

        # Try to extract question from title or snippet
        question_text = None

        # Pattern 1: Direct question in title
        if '?' in title:
            question_text = title
        # Pattern 2: Question in snippet
        elif '?' in snippet:
            # Extract sentence with question mark
            sentences = snippet.split('.')
            for sentence in sentences:
                if '?' in sentence:
                    question_text = sentence.strip()
                    break
        # Pattern 3: Title looks like a question topic
        elif any(keyword in title.lower() for keyword in ['how to', 'what is', 'explain', 'difference between', 'why']):
            question_text = title
        # Pattern 4: Use snippet as context
        else:
            question_text = title if title else snippet[:100]

        if question_text and len(question_text) > 10:
            # Infer difficulty level
            level = "Mid"
            if any(word in question_text.lower() for word in ['basic', 'beginner', 'introduction', 'simple']):
                level = "Junior"
            elif any(word in question_text.lower() for word in ['advanced', 'expert', 'complex', 'optimize', 'production']):
                level = "Senior"

            # Infer category
            category = "General"
            if any(word in question_text.lower() for word in ['architecture', 'design', 'pattern']):
                category = "Architecture"
            elif any(word in question_text.lower() for word in ['implement', 'code', 'build']):
                category = "Implementation"
            elif any(word in question_text.lower() for word in ['framework', 'library', 'tool']):
                category = "Framework"
            elif any(word in question_text.lower() for word in ['concept', 'theory', 'fundamental']):
                category = "Fundamentals"

            questions.append({
                'question': question_text,
                'snippet': snippet,
                'source': source,
                'link': link,
                'level': level,
                'category': category
            })

        if len(questions) >= count:
            break

    return questions[:count]


def format_web_questions(topic: str, questions: List[Dict]) -> str:
    """
    Format questions found from web search
    """
    if not questions:
        return f"# ⚠️ No questions found for: {topic}\n\nPlease check your API key and try again."

    output = f"# 🌐 Real Interview Questions: {topic}\n\n"
    output += f"Found {len(questions)} real interview questions from the web\n\n"
    output += "---\n\n"

    sources_used = set()

    for i, q in enumerate(questions, 1):
        output += f"## Question {i}/{len(questions)}\n\n"
        output += f"**Difficulty:** {q['level']} | **Category:** {q['category']}\n"
        output += f"**Source:** [{q['source']}]({q['link']})\n\n"
        output += f"### ❓ {q['question']}\n\n"

        if q.get('snippet'):
            output += "**Context from source:**\n\n"
            output += f"> {q['snippet']}\n\n"

        output += "**💡 How to answer:**\n"
        output += "1. Start with a clear definition\n"
        output += "2. Provide concrete examples\n"
        output += "3. Discuss trade-offs and best practices\n"
        output += "4. Relate to real-world scenarios\n\n"

        output += "**🔍 Research tips:**\n"
        output += f"- Search: `{q['question']}`\n"
        output += f"- Visit source: {q['link']}\n"
        output += f"- Look for code examples and explanations\n\n"

        output += "---\n\n"

        sources_used.add((q['source'], q['link']))

    # Add sources section
    output += "## 📚 Sources\n\n"
    for i, (source, link) in enumerate(sorted(sources_used), 1):
        output += f"{i}. [{source}]({link})\n"

    return output


def main():
    parser = argparse.ArgumentParser(
        description='Search the web for real interview questions',
        epilog='Example: interview_questions_web.py "agent development" --count 5 --api-key YOUR_KEY'
    )
    parser.add_argument('topic', type=str, help='Topic for interview questions')
    parser.add_argument('--count', type=int, default=5, help='Number of questions to find')
    parser.add_argument('--api-key', type=str, help='Serper API key (or set SERPER_API_KEY env var)')
    parser.add_argument('--format', choices=['markdown', 'json'], default='markdown', help='Output format')

    args = parser.parse_args()

    # Get API key
    api_key = args.api_key or os.environ.get('SERPER_API_KEY') or os.environ.get('SEARCH_API_KEY')

    if not api_key:
        print("❌ Error: No API key provided!", file=sys.stderr)
        print("\nPlease provide an API key using one of these methods:", file=sys.stderr)
        print("1. Command line: --api-key YOUR_KEY", file=sys.stderr)
        print("2. Environment variable: export SERPER_API_KEY=YOUR_KEY", file=sys.stderr)
        print("3. Environment variable: export SEARCH_API_KEY=YOUR_KEY", file=sys.stderr)
        print("\n💡 Get a free API key at: https://serper.dev/", file=sys.stderr)
        sys.exit(1)

    # Search for questions
    print(f"🔍 Searching the web for '{args.topic}' interview questions...", file=sys.stderr)

    search_query = f"{args.topic} interview questions and answers"
    results = search_questions_serper(search_query, api_key, args.count * 3)

    if not results:
        print("❌ No results found. Please check your API key and internet connection.", file=sys.stderr)
        sys.exit(1)

    print(f"✅ Found {len(results)} search results", file=sys.stderr)

    # Extract questions
    questions = extract_questions_from_results(results, args.count)
    print(f"📝 Extracted {len(questions)} questions", file=sys.stderr)

    # Output
    if args.format == 'json':
        output = {
            'topic': args.topic,
            'count': len(questions),
            'questions': questions,
            'search_query': search_query
        }
        print(json.dumps(output, indent=2, ensure_ascii=False))
    else:
        print(format_web_questions(args.topic, questions))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Interview Questions Skill - Searches and retrieves interview questions
This script can be used standalone or as part of Claude Code skills
"""

import sys
import argparse
import json
import urllib.request
import urllib.parse
from typing import List, Dict


def search_github_awesome_lists(topic: str) -> List[str]:
    """Search GitHub for awesome lists related to the topic"""
    urls = []

    # Common awesome list patterns
    patterns = [
        f"https://github.com/topics/{topic.lower().replace(' ', '-')}-interview-questions",
        f"https://github.com/search?q=awesome+{topic.replace(' ', '+')}+interview",
        f"https://github.com/search?q={topic.replace(' ', '+')}+interview+questions"
    ]

    return patterns


def get_common_questions(topic: str) -> List[Dict[str, str]]:
    """Return common interview question templates based on topic"""

    # Base questions applicable to most technical topics
    base_questions = [
        {
            "question": f"What is {topic} and why is it important?",
            "level": "Junior",
            "category": "Fundamentals"
        },
        {
            "question": f"Explain the key components/concepts of {topic}",
            "level": "Junior",
            "category": "Fundamentals"
        },
        {
            "question": f"What are the main advantages and disadvantages of {topic}?",
            "level": "Mid",
            "category": "Analysis"
        },
        {
            "question": f"How would you implement/use {topic} in a production environment?",
            "level": "Mid",
            "category": "Practical"
        },
        {
            "question": f"Describe a challenging problem you solved using {topic}",
            "level": "Senior",
            "category": "Experience"
        }
    ]

    # Topic-specific questions
    if "agent" in topic.lower():
        specific_questions = [
            {
                "question": "What are the key components of an AI agent architecture?",
                "level": "Mid",
                "category": "Architecture"
            },
            {
                "question": "How do you handle tool selection and orchestration in agent systems?",
                "level": "Senior",
                "category": "Design"
            },
            {
                "question": "Explain the difference between ReAct and other agent frameworks",
                "level": "Mid",
                "category": "Frameworks"
            },
            {
                "question": "How do you implement memory in agent systems?",
                "level": "Senior",
                "category": "Implementation"
            },
            {
                "question": "What are the challenges in building reliable and safe agent systems?",
                "level": "Senior",
                "category": "Advanced"
            }
        ]
    elif "python" in topic.lower():
        specific_questions = [
            {
                "question": "Explain the difference between lists and tuples in Python",
                "level": "Junior",
                "category": "Data Structures"
            },
            {
                "question": "What are decorators and how do you use them?",
                "level": "Mid",
                "category": "Advanced Features"
            },
            {
                "question": "Explain Python's GIL and its implications",
                "level": "Senior",
                "category": "Internals"
            }
        ]
    elif "langchain" in topic.lower() or "llm" in topic.lower():
        specific_questions = [
            {
                "question": "What is LangChain and what problems does it solve?",
                "level": "Junior",
                "category": "Fundamentals"
            },
            {
                "question": "Explain the concept of chains and how to compose them",
                "level": "Mid",
                "category": "Architecture"
            },
            {
                "question": "How do you implement RAG (Retrieval Augmented Generation)?",
                "level": "Senior",
                "category": "Implementation"
            }
        ]
    else:
        specific_questions = base_questions

    return specific_questions if "agent" in topic.lower() or "langchain" in topic.lower() or "python" in topic.lower() else base_questions


def format_output(topic: str, questions: List[Dict[str, str]], count: int) -> str:
    """Format the questions into readable markdown"""

    output = f"# Interview Questions: {topic}\n\n"
    output += f"Generated {min(count, len(questions))} questions\n\n"
    output += "---\n\n"

    for i, q in enumerate(questions[:count], 1):
        output += f"## Question {i}\n\n"
        output += f"**Level:** {q['level']}\n"
        output += f"**Category:** {q['category']}\n\n"
        output += f"### {q['question']}\n\n"
        output += "**Answer:**\n\n"
        output += "_[This is a template question. For detailed answers, please use web search to find comprehensive responses]_\n\n"
        output += "**Recommended approach:**\n"
        output += "1. Search online for: " + q['question'] + "\n"
        output += f"2. Look for authoritative sources (official docs, technical blogs, GitHub)\n"
        output += f"3. Practice explaining the concept in your own words\n\n"
        output += "---\n\n"

    return output


def main():
    parser = argparse.ArgumentParser(
        description='Search for interview questions on a specific topic',
        epilog='Example: interview_questions.py "agent development" --count 5'
    )
    parser.add_argument('topic', type=str, help='The topic for interview questions')
    parser.add_argument('--count', type=int, default=5, help='Number of questions to retrieve')
    parser.add_argument('--format', choices=['markdown', 'json'], default='markdown', help='Output format')
    parser.add_argument('--web', action='store_true',
                       help='Search web for real questions (requires API key)')
    parser.add_argument('--api-key', type=str,
                       help='API key for web search (or set SERPER_API_KEY env var)')

    args = parser.parse_args()

    # If web search is requested, delegate to web script
    if args.web:
        import os
        import subprocess

        script_dir = os.path.dirname(os.path.abspath(__file__))
        web_script = os.path.join(script_dir, 'interview_questions_web.py')

        cmd = [sys.executable, web_script, args.topic, '--count', str(args.count), '--format', args.format]
        if args.api_key:
            cmd.extend(['--api-key', args.api_key])

        try:
            result = subprocess.run(cmd, check=True)
            sys.exit(result.returncode)
        except subprocess.CalledProcessError as e:
            sys.exit(e.returncode)
        except FileNotFoundError:
            print(f"Error: Web search script not found at {web_script}", file=sys.stderr)
            print("Using local template mode instead...\n", file=sys.stderr)

    # Get questions
    questions = get_common_questions(args.topic)

    # Output based on format
    if args.format == 'json':
        result = {
            "topic": args.topic,
            "count": args.count,
            "questions": questions[:args.count],
            "github_resources": search_github_awesome_lists(args.topic)
        }
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print(format_output(args.topic, questions, args.count))
        print("\n## Additional Resources\n")
        print("**GitHub Resources:**")
        for url in search_github_awesome_lists(args.topic):
            print(f"- {url}")
        print("\n**Recommendation:**")
        print("For the most up-to-date and comprehensive answers, use web search with queries like:")
        print(f"- '{args.topic} interview questions 2026'")
        print(f"- '{args.topic} technical interview preparation'")
        print(f"- '{args.topic} common interview questions and answers'")


if __name__ == "__main__":
    main()

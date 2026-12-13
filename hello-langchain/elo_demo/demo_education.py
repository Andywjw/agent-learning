"""命令行演示：初始化测评后进入自适应练习。"""

from __future__ import annotations

from datetime import datetime, timezone

from education_elo.fixtures import build_demo_engine
from education_elo.models import Attempt


def main() -> None:
    engine = build_demo_engine()
    student_id = "s-anna"
    engine.start_placement(student_id)
    outcomes = [True, True, False, True, False, True, True, False]
    print("=== 初始化诊断测评 ===")
    for index, correct in enumerate(outcomes, start=1):
        recommendation = engine.recommend_placement_question(student_id)
        if not recommendation:
            break
        result = engine.submit_attempt(Attempt(f"placement-{index}", student_id, recommendation.question_id, correct, datetime.now(timezone.utc)))
        print(f"第 {index} 题：{'答对' if correct else '答错'} | 预测 {result.expected_correct_probability:.0%} | 能力 {result.student_ability_before:.1f} → {result.student_ability_after:.1f}")
    print("\n=== 初始能力报告 ===")
    print(engine.student_report(student_id)["student"])
    recommendations = engine.recommend_practice_questions(student_id)
    print("\n=== 下一题推荐 ===")
    for item in recommendations:
        print(f"{item.question_id}: {item.prompt}（预测正确率 {item.expected_probability:.0%}）")


if __name__ == "__main__":
    main()

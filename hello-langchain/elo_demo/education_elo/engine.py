"""学生能力、题目难度及自适应推荐的 ELO 引擎。"""

from __future__ import annotations

from dataclasses import asdict, replace
from math import sqrt
from typing import Iterable

from .config import EloConfig
from .models import AssessmentResult, Attempt, Question, Recommendation, Student


class EducationEloEngine:
    def __init__(self, config: EloConfig | None = None) -> None:
        self.config = config or EloConfig()
        self.students: dict[str, Student] = {}
        self.questions: dict[str, Question] = {}
        self._results: dict[str, AssessmentResult] = {}

    def add_student(self, student: Student) -> None:
        if student.id in self.students:
            raise ValueError(f"学生已存在: {student.id}")
        self.students[student.id] = student

    def add_question(self, question: Question) -> None:
        if question.id in self.questions:
            raise ValueError(f"题目已存在: {question.id}")
        self.questions[question.id] = question

    def start_placement(self, student_id: str) -> Student:
        student = self._student(student_id)
        if student.assessment_stage == "practice":
            return student
        student.assessment_stage = "placement"
        return student

    def expected_probability(self, student_id: str, question_id: str) -> float:
        student = self._student(student_id)
        question = self._question(question_id)
        return self._probability(student.ability, question.difficulty)

    def recommend_placement_question(self, student_id: str) -> Recommendation | None:
        student = self._student(student_id)
        if student.assessment_stage == "not_started":
            self.start_placement(student_id)
        if student.assessment_stage != "placement":
            return None
        candidates = list(self._available_questions(student))
        if not candidates:
            return None
        target = self.config.placement_target_probability
        def sort_key(question: Question) -> tuple[float, int, int, str]:
            probability = self._probability(student.ability, question.difficulty)
            bucket = self._difficulty_bucket(question.difficulty)
            recently_seen = int(
                self.config.placement_coverage_enabled
                and bucket in student.recent_placement_buckets[-2:]
            )
            return (abs(probability - target), recently_seen, question.attempts, question.id)
        question = min(candidates, key=sort_key)
        probability = self._probability(student.ability, question.difficulty)
        reason = f"诊断测评：预测正确率 {probability:.0%}，接近测评目标 {target:.0%}"
        if self.config.placement_coverage_enabled:
            reason += "；同时兼顾难度覆盖"
        return self._recommendation(question, probability, reason)

    def recommend_practice_questions(self, student_id: str, limit: int | None = None) -> list[Recommendation]:
        student = self._student(student_id)
        if student.assessment_stage != "practice":
            return []
        target = self.config.recommendation_target_probability
        def sort_key(question: Question) -> tuple[float, int, str]:
            probability = self._probability(student.ability, question.difficulty)
            sample_priority = question.attempts if self.config.prefer_low_sample_questions else 0
            return (abs(probability - target), sample_priority, question.id)
        selected = sorted(self._available_questions(student), key=sort_key)[: limit or self.config.recommendation_limit]
        return [
            self._recommendation(
                question,
                self._probability(student.ability, question.difficulty),
                f"练习推荐：预测正确率接近目标 {target:.0%}",
            )
            for question in selected
        ]

    def submit_attempt(self, attempt: Attempt) -> AssessmentResult:
        previous = self._results.get(attempt.event_id)
        if previous:
            return replace(previous, idempotent_replay=True)
        student = self._student(attempt.student_id)
        question = self._question(attempt.question_id)
        if student.assessment_stage == "not_started":
            self.start_placement(student.id)
        if question.id in student.answered_question_ids:
            raise ValueError("同一学生不能重复作答同一道题")
        if student.skill_id != question.skill_id:
            raise ValueError("学生与题目不属于同一能力维度")

        probability = self._probability(student.ability, question.difficulty)
        actual = 1.0 if attempt.correct else 0.0
        student_k = self._k(self.config.student_base_k, self.config.student_min_k, student.attempts)
        question_k = self._k(self.config.question_base_k, self.config.question_min_k, question.attempts)
        before_student, before_question = student.ability, question.difficulty
        student_delta = student_k * (actual - probability)
        question_delta = question_k * (probability - actual)
        student.ability += student_delta
        question.difficulty += question_delta
        student.attempts += 1
        student.correct_count += int(attempt.correct)
        question.attempts += 1
        question.correct_count += int(attempt.correct)
        student.answered_question_ids.add(question.id)

        placement_completed = False
        stage_before = student.assessment_stage
        if stage_before == "placement":
            student.placement_attempts += 1
            student.recent_placement_buckets.append(self._difficulty_bucket(before_question))
            if student.placement_attempts >= self.config.placement_question_count:
                student.assessment_stage = "practice"
                student.placement_ability = student.ability
                placement_completed = True

        flags: list[str] = []
        if attempt.duration_seconds < self.config.min_valid_duration_seconds:
            flags.append("作答时间低于最短有效时长，建议人工复核。");
        result = AssessmentResult(
            event_id=attempt.event_id,
            expected_correct_probability=probability,
            student_delta=student_delta,
            question_delta=question_delta,
            student_ability_before=before_student,
            student_ability_after=student.ability,
            question_difficulty_before=before_question,
            question_difficulty_after=question.difficulty,
            student_k=student_k,
            question_k=question_k,
            assessment_stage=student.assessment_stage,
            placement_completed=placement_completed,
            idempotent_replay=False,
            data_quality_flags=tuple(flags),
            config_snapshot=self.config.snapshot(),
        )
        self._results[attempt.event_id] = result
        return result

    def student_report(self, student_id: str) -> dict[str, object]:
        student = self._student(student_id)
        practice = self.recommend_practice_questions(student_id)
        placement = self.recommend_placement_question(student_id) if student.assessment_stage == "placement" else None
        return {
            "student": self._student_dict(student),
            "confidence": self._confidence(student.attempts),
            "next_placement_question": asdict(placement) if placement else None,
            "practice_recommendations": [asdict(item) for item in practice],
        }

    def questions_report(self) -> list[dict[str, object]]:
        return [
            {
                "id": question.id,
                "prompt": question.prompt,
                "difficulty": round(question.difficulty, 2),
                "attempts": question.attempts,
                "correct_rate": round(question.correct_count / question.attempts, 3) if question.attempts else None,
                "calibration_status": "已校准" if question.attempts >= self.config.question_stable_attempts else "样本不足",
            }
            for question in sorted(self.questions.values(), key=lambda item: item.difficulty)
        ]

    def _available_questions(self, student: Student) -> Iterable[Question]:
        return (
            question for question in self.questions.values()
            if question.skill_id == student.skill_id and question.id not in student.answered_question_ids
        )

    def _probability(self, ability: float, difficulty: float) -> float:
        return 1 / (1 + 10 ** ((difficulty - ability) / self.config.scale))

    def _k(self, base: float, minimum: float, attempts: int) -> float:
        return max(minimum, base / sqrt(1 + attempts / self.config.k_decay_attempts))

    @staticmethod
    def _difficulty_bucket(difficulty: float) -> int:
        if difficulty < 900:
            return 0
        if difficulty < 1100:
            return 1
        return 2

    @staticmethod
    def _confidence(attempts: int) -> str:
        return "高" if attempts >= 20 else "中" if attempts >= 5 else "低"

    @staticmethod
    def _student_dict(student: Student) -> dict[str, object]:
        return {
            "id": student.id,
            "name": student.name,
            "skill_id": student.skill_id,
            "ability": round(student.ability, 2),
            "attempts": student.attempts,
            "correct_count": student.correct_count,
            "assessment_stage": student.assessment_stage,
            "placement_attempts": student.placement_attempts,
            "placement_ability": round(student.placement_ability, 2) if student.placement_ability else None,
        }

    def _recommendation(self, question: Question, probability: float, reason: str) -> Recommendation:
        return Recommendation(question.id, question.prompt, probability, reason, question.difficulty, question.attempts)

    def _student(self, student_id: str) -> Student:
        try:
            return self.students[student_id]
        except KeyError as exc:
            raise ValueError(f"未知学生: {student_id}") from exc

    def _question(self, question_id: str) -> Question:
        try:
            return self.questions[question_id]
        except KeyError as exc:
            raise ValueError(f"未知题目: {question_id}") from exc

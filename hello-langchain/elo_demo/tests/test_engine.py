from __future__ import annotations

from datetime import datetime, timezone
import unittest

from education_elo.config import EloConfig
from education_elo.engine import EducationEloEngine
from education_elo.fixtures import SKILL_ID
from education_elo.models import Attempt, Question, Student


def attempt(event_id: str, student_id: str, question_id: str, correct: bool) -> Attempt:
    return Attempt(event_id, student_id, question_id, correct, datetime.now(timezone.utc))


class EducationEloEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = EducationEloEngine(EloConfig(placement_question_count=2))
        self.engine.add_student(Student("s1", "测试学生", SKILL_ID))
        self.engine.add_question(Question("easy", "简单题", SKILL_ID, difficulty=800))
        self.engine.add_question(Question("hard", "难题", SKILL_ID, difficulty=1200))
        self.engine.add_question(Question("middle", "中等题", SKILL_ID, difficulty=1000))

    def test_correct_hard_question_gains_more_than_correct_easy_question(self) -> None:
        self.engine.start_placement("s1")
        hard = self.engine.submit_attempt(attempt("hard-win", "s1", "hard", True))
        other = EducationEloEngine(EloConfig(placement_question_count=2))
        other.add_student(Student("s2", "另一学生", SKILL_ID))
        other.add_question(Question("easy", "简单题", SKILL_ID, difficulty=800))
        other.start_placement("s2")
        easy = other.submit_attempt(attempt("easy-win", "s2", "easy", True))
        self.assertGreater(hard.student_delta, easy.student_delta)

    def test_question_is_calibrated_in_opposite_direction(self) -> None:
        self.engine.start_placement("s1")
        result = self.engine.submit_attempt(attempt("correct", "s1", "middle", True))
        self.assertLess(result.question_delta, 0)
        self.assertLess(result.question_difficulty_after, result.question_difficulty_before)

    def test_placement_transitions_to_practice_and_saves_initial_ability(self) -> None:
        self.engine.start_placement("s1")
        self.engine.submit_attempt(attempt("p1", "s1", "easy", True))
        result = self.engine.submit_attempt(attempt("p2", "s1", "middle", True))
        student = self.engine.students["s1"]
        self.assertTrue(result.placement_completed)
        self.assertEqual(student.assessment_stage, "practice")
        self.assertEqual(student.placement_ability, student.ability)

    def test_event_is_idempotent(self) -> None:
        self.engine.start_placement("s1")
        first = self.engine.submit_attempt(attempt("same", "s1", "easy", True))
        replay = self.engine.submit_attempt(attempt("same", "s1", "easy", True))
        self.assertFalse(first.idempotent_replay)
        self.assertTrue(replay.idempotent_replay)
        self.assertEqual(self.engine.students["s1"].attempts, 1)

    def test_practice_recommendation_tracks_target_probability(self) -> None:
        self.engine.start_placement("s1")
        self.engine.submit_attempt(attempt("p1", "s1", "easy", True))
        self.engine.submit_attempt(attempt("p2", "s1", "hard", False))
        recommendations = self.engine.recommend_practice_questions("s1")
        self.assertEqual(recommendations[0].question_id, "middle")


class ConfigTests(unittest.TestCase):
    def test_rejects_invalid_k_range(self) -> None:
        with self.assertRaises(ValueError):
            EloConfig.from_dict({"student_base_k": 10, "student_min_k": 11})


if __name__ == "__main__":
    unittest.main()

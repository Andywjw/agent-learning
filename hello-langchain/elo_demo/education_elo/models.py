"""领域数据模型。"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class Student:
    id: str
    name: str
    skill_id: str
    ability: float = 1000.0
    attempts: int = 0
    correct_count: int = 0
    assessment_stage: str = "not_started"
    placement_attempts: int = 0
    placement_ability: float | None = None
    answered_question_ids: set[str] = field(default_factory=set)
    recent_placement_buckets: list[int] = field(default_factory=list)


@dataclass
class Question:
    id: str
    prompt: str
    skill_id: str
    difficulty: float = 1000.0
    attempts: int = 0
    correct_count: int = 0


@dataclass(frozen=True)
class Attempt:
    event_id: str
    student_id: str
    question_id: str
    correct: bool
    answered_at: datetime
    duration_seconds: int = 0


@dataclass(frozen=True)
class Recommendation:
    question_id: str
    prompt: str
    expected_probability: float
    reason: str
    difficulty: float
    sample_count: int


@dataclass(frozen=True)
class AssessmentResult:
    event_id: str
    expected_correct_probability: float
    student_delta: float
    question_delta: float
    student_ability_before: float
    student_ability_after: float
    question_difficulty_before: float
    question_difficulty_after: float
    student_k: float
    question_k: float
    assessment_stage: str
    placement_completed: bool
    idempotent_replay: bool
    data_quality_flags: tuple[str, ...]
    config_snapshot: dict[str, object]

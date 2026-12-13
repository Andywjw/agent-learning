"""评分策略配置与校验。"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class EloConfig:
    initial_student_ability: float = 1000.0
    initial_question_difficulty: float = 1000.0
    scale: float = 400.0
    student_base_k: float = 32.0
    question_base_k: float = 12.0
    student_min_k: float = 8.0
    question_min_k: float = 3.0
    k_decay_attempts: float = 10.0
    placement_question_count: int = 8
    placement_target_probability: float = 0.50
    placement_coverage_enabled: bool = True
    recommendation_target_probability: float = 0.70
    recommendation_limit: int = 3
    prefer_low_sample_questions: bool = True
    question_stable_attempts: int = 30
    min_valid_duration_seconds: int = 0

    @classmethod
    def coerce(cls, raw: dict[str, Any]) -> "EloConfig":
        defaults = asdict(cls())
        values = {**defaults, **{key: value for key, value in raw.items() if key in defaults}}
        int_fields = {
            "placement_question_count",
            "recommendation_limit",
            "question_stable_attempts",
            "min_valid_duration_seconds",
        }
        bool_fields = {"placement_coverage_enabled", "prefer_low_sample_questions"}
        for field in defaults:
            if field in int_fields:
                values[field] = int(values[field])
            elif field in bool_fields:
                values[field] = bool(values[field])
            else:
                values[field] = float(values[field])
        return cls(**values)

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> "EloConfig":
        config = cls.coerce(raw)
        errors = config.validation_errors()
        if errors:
            raise ValueError("; ".join(errors.values()))
        return config

    def validation_errors(self) -> dict[str, str]:
        errors: dict[str, str] = {}
        positive = (
            "scale",
            "student_base_k",
            "question_base_k",
            "student_min_k",
            "question_min_k",
            "k_decay_attempts",
            "placement_question_count",
            "recommendation_limit",
            "question_stable_attempts",
        )
        for name in positive:
            if getattr(self, name) <= 0:
                errors[name] = "必须大于 0"
        if self.student_min_k > self.student_base_k:
            errors["student_min_k"] = "不能高于学生基础 K 值"
        if self.question_min_k > self.question_base_k:
            errors["question_min_k"] = "不能高于题目基础 K 值"
        for name in ("placement_target_probability", "recommendation_target_probability"):
            if not 0 < getattr(self, name) < 1:
                errors[name] = "必须大于 0 且小于 1"
        if self.min_valid_duration_seconds < 0:
            errors["min_valid_duration_seconds"] = "不能小于 0"
        return errors

    def warnings(self) -> list[str]:
        warnings: list[str] = []
        if self.student_base_k > 48:
            warnings.append("学生基础 K 值较高，单次答题可能导致能力分明显波动。")
        if self.placement_question_count < 5:
            warnings.append("诊断题数量偏少，初始能力估计可能不稳定。")
        if self.recommendation_target_probability < 0.55:
            warnings.append("练习目标正确率偏低，学生可能持续遇到挫败性难题。")
        return warnings

    def snapshot(self) -> dict[str, Any]:
        return asdict(self)


FIELD_HELP = {
    "initial_student_ability": "学生开始诊断时使用的中性先验分。",
    "initial_question_difficulty": "新题录入时采用的默认难度分。",
    "scale": "能力差映射为预测正确率的尺度；越大，分差影响越平缓。",
    "student_base_k": "新学生每次答题的最大更新幅度。",
    "question_base_k": "新题目难度每次被校准的最大更新幅度。",
    "student_min_k": "学生答题量增大后仍保留的最小更新幅度。",
    "question_min_k": "题目样本增多后仍保留的最小校准幅度。",
    "k_decay_attempts": "K 值随答题数量衰减的速度参数。",
    "placement_question_count": "诊断测评结束前需要完成的题数。",
    "placement_target_probability": "诊断期目标正确率；50% 最利于区分当前能力附近的学生。",
    "placement_coverage_enabled": "诊断期优先覆盖不同难度区间，避免连续同难度题。",
    "recommendation_target_probability": "练习期目标正确率；约 70% 兼顾挑战与正反馈。",
    "recommendation_limit": "每次展示的练习候选题数量。",
    "prefer_low_sample_questions": "候选题接近时，优先选择样本少的题帮助校准。",
    "question_stable_attempts": "达到该答题量后，题目难度显示为已校准。",
    "min_valid_duration_seconds": "低于此秒数的作答会被标记为异常；Demo 不拦截提交。",
}

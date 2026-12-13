"""Demo 用的确定性题库和学生数据。"""

from .config import EloConfig
from .engine import EducationEloEngine
from .models import Question, Student


SKILL_ID = "junior_math_algebra"


def build_demo_engine(config: EloConfig | None = None) -> EducationEloEngine:
    active_config = config or EloConfig()
    engine = EducationEloEngine(active_config)
    engine.add_student(Student("s-anna", "安娜", SKILL_ID, ability=active_config.initial_student_ability))
    engine.add_student(Student("s-ben", "本", SKILL_ID, ability=active_config.initial_student_ability))
    difficulty_offset = active_config.initial_question_difficulty - 1000
    questions = [
        ("q-01", "解方程：x + 3 = 7", 760),
        ("q-02", "解方程：2x - 5 = 11", 840),
        ("q-03", "解方程：3(x - 2) = 12", 920),
        ("q-04", "解方程：4x + 3 = 2x + 15", 980),
        ("q-05", "解方程：5(x - 1) = 3x + 9", 1040),
        ("q-06", "解方程：2(x + 3) - 4 = 3(x - 1)", 1100),
        ("q-07", "解方程：x/3 + x/4 = 7", 1170),
        ("q-08", "解方程：0.4x - 1.2 = 0.15x + 2.3", 1240),
        ("q-09", "解含参数方程：a(x - 1) = 2x + 3 的解的条件", 1320),
        ("q-10", "求满足两个一次不等式的整数解集合", 1400),
        ("q-11", "根据实际问题列二元一次方程组并求解", 1480),
        ("q-12", "化简并求解含分式的一元一次方程", 1560),
        ("q-13", "解方程：6x - 7 = 4x + 9", 1060),
        ("q-14", "解方程：3(x + 2) - 5 = 2(x + 4)", 1120),
        ("q-15", "解方程：x/2 - x/5 = 9", 1180),
        ("q-16", "用一元一次方程解决行程问题", 1260),
        ("q-17", "含括号与分数的一元一次方程应用", 1340),
        ("q-18", "根据图表列方程并解释解的意义", 1420),
        ("q-19", "含参数的一元一次方程分类讨论", 1500),
        ("q-20", "综合应用：分式方程与实际意义检验", 1580),
    ]
    for question_id, prompt, difficulty in questions:
        engine.add_question(Question(question_id, prompt, SKILL_ID, difficulty=float(difficulty + difficulty_offset)))
    return engine

# 教育 ELO 学生能力评估 Demo：建设方案

## 1. 设计结论

采用“**学生能力分 vs. 题目难度分**”的双向 ELO 模型，并提供独立的 Web 配置台。它具有三个适合 Demo 的特点：实现简单、解释直观、每次答题后都能实时更新。推荐模块不依据题目绝对难度，而是依据该学生对该题的预测正确率。

```mermaid
flowchart LR
  P[前端策略配置] --> V[配置校验与快照]
  V --> B
  A[学生提交答题结果] --> B[读取学生能力与题目难度]
  B --> C[计算预测正确率]
  C --> D[更新学生能力分]
  C --> E[反向校准题目难度]
  D --> F[写入答题事件与审计信息]
  E --> F
  F --> G[学生报告 / 教师报告]
  V --> G
  D --> H[按目标正确率推荐下一题]
```

## 2. 模型设计

### 2.1 预测正确率

设学生能力为 `A`，题目难度为 `D`：

```text
P(correct) = 1 / (1 + 10 ^ ((D - A) / SCALE))
```

首版 `SCALE = 400`。当 `A = D`，预测正确率为 50%；学生能力比题目难度高 200 分时，预测正确率约为 76%。

### 2.2 学生能力更新

```text
actual = 1（答对）或 0（答错）
delta_student = K_student × (actual - probability)
A_new = A_old + delta_student
```

因此：

- 答对预期正确率低的题，`delta_student` 大；
- 答错预期正确率高的题，`delta_student` 负值绝对值大；
- 符合预期的作答，分数变化较小。

### 2.3 题目难度反向校准

题目将“学生答错”理解为自己相对更难，“学生答对”理解为自己相对更易：

```text
delta_question = K_question × (probability - actual)
D_new = D_old + delta_question
```

为避免单个学生影响题目难度，`K_question` 小于 `K_student`，且只有达到最低校准样本量后，题目统计才在报告中标为稳定。

### 2.4 动态 K 值和置信度

建议默认参数：

| 参数 | 默认值 | 说明 |
| --- | ---: | --- |
| 初始能力/难度 | 1000 | 中性先验 |
| 学生基础 K | 32 | 新学生可较快收敛 |
| 题目基础 K | 12 | 题目校准更保守 |
| K 衰减 | `1 / sqrt(1 + attempts / 10)` | 样本多时降低单次波动 |
| 最低 K | 学生 8，题目 3 | 保留对能力变化和题目漂移的响应 |
| 题目稳定样本量 | 30 | 达到后标记为“已校准” |

置信度在 Demo 中以答题数分级显示：`0–4：低`、`5–19：中`、`20+：高`。生产环境可替换为标准误、评分偏差或后验方差。

## 3. 自适应选题策略

系统以状态机区分“初始化测评”和“练习期”，两者共用 ELO 结算公式，但目标不同。

```mermaid
stateDiagram-v2
  [*] --> NotStarted
  NotStarted --> Placement: 开始诊断测评
  Placement --> Placement: 答题后更新临时能力并推荐下一题
  Placement --> Practice: 达到测评题数/置信度阈值
  Practice --> Practice: 推荐题 → 答题 → ELO 更新 → 重推荐
```

### 3.1 初始化测评选题

1. 过滤：只选择指定 `skill_id`、学生未作答且可用的题目。
2. 优先选择预期正确率最接近测评目标值（默认 50%）的题，最大化当前能力附近的区分度。
3. 对首题或能力估计不稳定的阶段，加入难度覆盖约束：优先从易、中、难不同难度桶取题，避免连续同难度题。
4. 达到 `placement_question_count`（默认 8）后完成测评并保存当时能力分为初始测评结果。

### 3.2 练习期动态推荐

1. 过滤：只在指定 `skill_id`、未完成且可作答的题目中选择。
2. 计算每题预测正确率。
3. 计算与练习目标正确率（默认 0.70）的距离。
4. 按“距离由小到大、题目样本数由少到多、ID”排序。
5. 返回前 N 道题，并说明推荐原因。

学生每答一题后，先按 ELO 更新学生能力与题目难度，再基于最新能力分执行本策略。因此推荐不是静态题单，而是逐题动态调整。

这个策略避免练习期持续给学生“刚好 50%”的题：约 70% 的正确率通常能兼顾挑战和正反馈；而初始化测评使用约 50% 的目标，以提升测量信息量。

## 4. 配置模型

所有可调策略集中在不可变的 `EloConfig` 数据对象内，不允许将公式阈值散落在业务代码中。引擎实例创建时接收该配置；每个结算结果保留 `config_snapshot`，用于结果可追溯。

```text
EloConfig(
  initial_student_ability=1000.0,
  initial_question_difficulty=1000.0,
  scale=400.0,
  student_base_k=32.0,
  question_base_k=12.0,
  student_min_k=8.0,
  question_min_k=3.0,
  k_decay_attempts=10.0,
  placement_question_count=8,
  placement_target_probability=0.50,
  placement_coverage_enabled=True,
  recommendation_target_probability=0.70,
  recommendation_limit=3,
  prefer_low_sample_questions=True,
  question_stable_attempts=30,
  min_valid_duration_seconds=0
)
```

配置校验规则：

- 所有 K 值、`scale`、K 衰减参数和稳定样本量必须大于 0；
- `student_min_k <= student_base_k`，`question_min_k <= question_base_k`；
- 推荐目标正确率满足 `0 < value < 1`；
- 初始化测评题数必须为正整数，初始化测评目标正确率满足 `0 < value < 1`；
- 违反约束时后端返回字段级错误，保留上一次生效配置；
- 允许低于推荐参数的“激进”数值，但前端需提示可能导致评分波动增大。

## 5. 前端 Demo 方案

由于当前仓库已有 Vite + React 前端，教育 ELO Demo 将使用其独立路由/页面，不改动已有 Agent 聊天页的业务逻辑。前端通过 Python Demo 服务的 JSON API 读取和提交数据。

页面布局：

```text
┌────────────────────────────────────────────────────────────────┐
│ 教育 ELO 能力评估 Demo                         [恢复默认] [运行] │
├─────────────────────┬──────────────────────────────────────────┤
│ 策略配置台           │ 模拟与结果                                │
│ - 评分基础           │ - 学生能力卡 / 置信度                     │
│ - 更新速度           │ - 推荐题与预测正确率                     │
│ - 初始化测评          │ - 诊断测评进度与初始能力结论               │
│ - 推荐策略           │ - 本次答题结算明细                       │
│ - 数据质量           │ - 题目校准状态                           │
│ [字段说明/校验提示]  │ - 当前配置快照                           │
└─────────────────────┴──────────────────────────────────────────┘
```

交互约束：

- 页面本地维护草稿配置；只有点击“应用配置并重新运行模拟”才提交给后端；
- 运行期间锁定提交按钮，避免一次模拟使用混合配置；
- 后端返回的 `config_snapshot` 作为页面“实际生效配置”的唯一依据；
- 提供一键恢复默认值，恢复的是后端定义的默认 `EloConfig`；
- 首版无需保存策略配置；刷新页面后重置为默认值。

## 6. Python Demo 架构

```text
elo_demo/
  EDUCATION_PRODUCT_REQUIREMENTS.md  # 产品需求
  EDUCATION_SOLUTION_DESIGN.md       # 本文档
  education_elo/
    __init__.py
    config.py                        # EloConfig、默认值、校验
    models.py                        # Student、Question、Attempt、Result
    engine.py                        # ELO 计算、去重、结算
    recommendation.py                # 自适应选题
    reporting.py                     # 可解释报告
    api.py                           # 标准库 HTTP JSON API
  web/
    index.html                       # 配置台与结果页（React 构建产物可后续替换）
  demo_education.py                  # 命令行演示
  tests/
    test_engine.py
    test_recommendation.py
```

模块职责：

- `models.py`：纯数据对象，不包含业务公式。
- `config.py`：策略参数的唯一来源，负责默认值、类型转换和业务校验。
- `engine.py`：作为唯一写入入口，负责幂等校验、计算概率、更新学生与题目分数、保存事件；每次操作都显式接收或持有 `EloConfig`。
- `recommendation.py`：只读调用预测函数，输出按目标正确率排序的候选题。
- `reporting.py`：输出面向学生/教师的文本报告，显示置信度与模型限制。
- `api.py`：使用 Python 标准库 `http.server` 暴露 JSON 接口，并提供前端静态文件；这样首版依然不需要第三方 Python 依赖。
- `demo_education.py`：构造可重复的样例数据，展示完整闭环。

## 7. 数据模型与接口草案

```text
Student(
  id, name, skill_id, ability=1000.0,
  attempts=0, correct_count=0,
  assessment_stage="not_started",
  placement_attempts=0,
  placement_ability=None
)

Question(
  id, prompt, skill_id, difficulty=1000.0,
  attempts=0, correct_count=0
)

Attempt(
  event_id, student_id, question_id,
  correct, answered_at
)

AssessmentResult(
  expected_correct_probability,
  student_delta, question_delta,
  student_ability_before, student_ability_after,
  question_difficulty_before, question_difficulty_after,
  idempotent_replay,
  config_snapshot
)
```

核心接口：

```python
engine.add_student(student: Student) -> None
engine.add_question(question: Question) -> None
engine.start_placement(student_id: str, skill_id: str) -> PlacementStatus
engine.submit_attempt(attempt: Attempt) -> AssessmentResult
engine.expected_probability(student_id: str, question_id: str) -> float
engine.recommend_placement_question(student_id: str, skill_id: str) -> Recommendation | None
engine.recommend_practice_questions(student_id: str, skill_id: str, limit: int = 3) -> list[Recommendation]
```

HTTP 接口草案：

```text
GET  /api/config/defaults         -> 默认配置及字段说明
POST /api/config/validate         -> 校验配置草稿，返回字段级错误和警告
POST /api/simulation/run          -> 使用配置重置并运行预置模拟，返回完整报告
POST /api/students/{id}/placement/start -> 开始初始化测评
GET  /api/students/{id}/placement/next  -> 返回下一道诊断题及推荐原因
POST /api/attempts                -> 提交一次答题，返回结算结果与生效配置快照
GET  /api/students/{id}/report    -> 学生报告和推荐题
GET  /api/questions/report        -> 题目校准报告
```

## 8. 验证计划

- **公式单元测试**：能力与难度相同的预测正确率为 0.5；高能力答对难题的增分大于答对易题。
- **题目校准测试**：相同学生答对时，题目难度下降；答错时，题目难度上升。
- **幂等测试**：相同 `event_id` 重复提交不会二次计分。
- **推荐测试**：优先返回预测正确率最接近 70% 的题目。
- **初始化测评测试**：诊断期优先推荐接近 50% 且符合难度覆盖的题；完成配置题数后将学生状态切换为练习期并保存初始能力分。
- **动态闭环测试**：练习期每次答题后，学生能力变化可导致下一题推荐发生变化。
- **配置测试**：非法配置被拒绝；合法前端配置会改变推荐结果与 ELO 结算。
- **API 测试**：配置校验、运行模拟与答题结算均返回实际生效的配置快照。
- **端到端演示**：输出稳定可复现的学生能力和题目难度变化过程。

## 9. 生产化演进路线

| 阶段 | 能力 | 触发条件 |
| --- | --- | --- |
| P0：Demo | 单维 ELO、对错、自适应推荐 | 当前阶段 |
| P1：教学试点 | 按知识点独立评分、持久化、教师看板 | 有稳定题库与真实答题数据 |
| P2：测量升级 | IRT 2PL/3PL、题目区分度与猜测参数 | 单题样本量达到统计建模要求 |
| P3：学习过程建模 | BKT/DKT、知识遗忘、学习路径 | 有带时间顺序的大规模学习数据 |

上线前应做离线回放、A/B 测试、题目内容审核、异常数据治理和隐私/公平性评审；模型输出应始终作为教学辅助信息，而非唯一裁决。

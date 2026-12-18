# CHANGELOG

## v1.5.0 — 2026-12-17

**按真实约束修正动画音频 / 总部校验 / 独立测试集**

- 更新 `voiceprint-asr-research.md` 至 v0.3：大屏动画音频是**负向排除类**（会被误判为老师），老师声纹为正向，其余聚类为学生；补充音频指纹 / 负向声纹、动画播放日志、老师声纹污染与拒识类；当前 ASR 为阿里（云端 API / FunASR 自建待确认）
- 更新 `scoring-calibration-design.md`：每周 100 节、各城市 / 校区负责人标注已确认；新增独立测试集构造建议、跨城市 / 校区一致性要求与「区间校验」示意例子
- 更新 `project-discovery.md`：动画负类、阿里 ASR、总部每周抽样等事实

## v1.4.1 — 2026-12-17

- `index-context-experiment.md` 新增「合理区间推算」：输入 token 的 80% 关系、时延按输入处理占比的条件上限表、成本公式，以及「准确率不能由 token 减少推导」的边界
- 明确推算只能作为假设 / 面试口径，不能写成实测数据

## v1.4.0 — 2026-12-17

**按真实约束更新声纹 / 评分闭环 / 指标**

- 更新 `project-discovery.md`：不采集学生声纹（老师 + 固定动漫角色已知声纹，其余聚类为学生，老师点名归属）；总部四区间抽样 100 节校准；上下文 index 优化约 80% 输入减少（时延 / 准确率待测）；老师端查看时长 / 板块点击 / 复制分析等埋点
- 更新 `voiceprint-asr-research.md` 至 v0.2：按新约束改写方案与评测；本地 ASR 初版选型为 FunASR 系（CPU → SenseVoiceSmall；GPU → Paraformer-zh / Fun-ASR-Nano；已知声纹 → CAM++），云端作对照 / 兜底
- 更新 `product-metrics-draft.md`：加入查看时长、板块点击、复制率、打分 / 建议认可度口径
- 新增 `2026-12-17-scoring-calibration-design.md`：校准 / 评估数据切分、规则与锚点记忆、区间校准、human-in-the-loop 闭环、评估指标
- 新增 `2026-12-17-index-context-experiment.md`：A/B 验证方案（不得编造时延 / 准确率；80% 输入减少是已有事实）
- `record/prep/README.md` 增加 design / experiment 归档类型；`SKILL.md` 同步

## v1.3.0 — 2026-12-17

**真实项目访谈与专题调研**

- 更新 `record/prep/2026-12-17-project-discovery.md`：音频分析项目的真实场景、6 个月 / 1w+ 老师 / 周末 2W+ 课程、评分规则与总部校验、上下文 index 优化、500 并发与 Redis/AQS 限流器等事实
- 新增 `record/prep/2026-12-17-voiceprint-asr-research.md`：声纹 / 说话人分离的方案地图、公开基准、云端与本地成本测算、本地 ASR 可靠性清单、2–3 周验证计划
- 新增 `record/prep/2026-12-17-product-metrics-draft.md`：北极星候选、使用 / 留存 / 导出 / 质量 / 业务指标口径与埋点建议
- `record/prep/README.md` 增加 research / metrics 归档类型；`SKILL.md` 准备模式同步

## v1.2.0 — 2026-12-17

**新增「非 Agent 项目包装」方法与个人项目包装方案**

### 文档

- `references/preparation.md` 新增 3.8：非 Agent 项目怎么往 Agent 岗靠——先分清 workflow / Agent，按事实层 / 表达层 / 证据层包装，缺 Agent 证据时优先补工具调用、状态记忆、评测、观测
- 新增 `record/prep/2026-12-17-project-packaging.md`：教学音频分析 + 教学语音助手（目标 Agent 研发 35–50k/月）的简历 bullet 模板、架构、深挖问答、评测指标、2–3 周补强冲刺
- 新增 `record/prep/2026-12-17-project-discovery.md`：多轮项目访谈底稿（Round 1 进行中），后续所有真实数据与包装版本都从这里迭代
- `record/prep/README.md` 增加 `project-packaging` 归档类型；`SKILL.md` 准备模式同步

## v1.1.1 — 2026-12-17

**补充社招画像**：研究生毕业 1.5 年（在职社招）如何准备。

### 文档

- `references/preparation.md` 新增第 13 节：1.5 年画像、三个必答题、准备重点、简历与换工作口径、6 周在职备面计划；原「参考」顺延为第 14 节
- `SKILL.md` 准备模式补充：社招 1–3 年先读第 13 节，准备重点从「潜力」切换到「即战力 + 成长斜率 + 稳定性」

## v1.1.0 — 2026-12-17

**新增「八股之外」的准备方法**：八股用来过技术基础关，拿 offer 还要靠简历证据、项目深挖、手撕、系统设计、行为面与投递。

### 文档

- 新增 `references/preparation.md`：漏斗与学习方法、简历、旗舰项目证据卡、项目深挖 20 问、手撕清单、系统设计八步、行为面 / 反问、模拟面与复盘、投递与谈薪、8 周 / 4 周 / 2 周时间表、自检与误区
- 新增 `assets/prep-actions.json`：12 个可执行的「本期准备动作」，按日期轮换
- 新增 `record/prep/README.md`：准备计划 / 证据卡 / 模拟复盘的归档约定
- `SKILL.md`：frontmatter 增加准备类触发词；新增「准备模式」（对齐目标 → 出计划 → 模拟面试 → 简历/项目诊断 → 留记录 → 日报联动）；硬性约束补充「不写死公司流程」「数字必须来自实测」「模拟题必须来自题库」

### 脚本

- `scripts/build-report.js`：日报新增「🎯 八股之外 · 本期准备动作」段（读 `assets/prep-actions.json`，文件缺失时自动跳过）
- 重新生成 `record/2026-12-17.md` 与 `record/html/`

### 数据

- 题库仍为 36 题，不改题目与来源

## v1.0.0 — 2026-12-17

**首版**：全网抓取 Agent 工程师面试题 → 附参考答案与出处文档 → 发布到独立 COS 前缀。

### 脚本

- `scripts/search.js`：复用 agent-daily-radar 的 DeepSeek 搜索通道（读本 skill 的 `.cos.env`）
- `scripts/recall.js`：六主题 × 8–12 组 query 全网召回，按命中次数 × 日期去重排序
- `scripts/build-report.js`：题库 `assets/questions.json` → `record/YYYY-MM-DD.md`
- `scripts/build-html.js`：日报 Markdown → 单文件 HTML（App Shell：左侧主题轨 + ⌘K 搜题 + 主题/难度筛选 + 显示答案 + 已掌握进度 + 深浅色）
- `scripts/upload-cos.js`：上传到 `agent-interview-radar/` 前缀（与 agent-radar 互不覆盖），强制刷新 `live.html`

### 数据

- `assets/questions.json`：36 题 + 20 个来源（GitHub 题库 10、腾讯云/阿里云/华为云 7、真实面经 2、其他 1）
- 首期日报：`record/2026-12-17.md`

### 已知限制

- 搜索通道返回的 raw 链接可能失效，展示链接统一改成 `github.com/.../blob/main/...`
- 面经的「年份/岗位」以页面标注为准，不做二次核实
- `star` 数为抓取时点值，会变；未做二次回源（非核心字段）

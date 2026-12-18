---
name: agent-interview-radar
description: Use when the user wants a daily/weekly sweep of the hottest AI Agent engineer interview questions ("Agent 工程师面试八股文"), each with reference answers, follow-up questions and source documents, published to COS. Covers six topics: Agent runtime/harness, RAG & retrieval, memory & context engineering, prompt/context-window/caching, Agent evaluation & observability, and system design. Also use when asked to maintain the question bank in assets/questions.json, or when the user wants preparation beyond rote questions for big-tech Agent roles — resume and project evidence, coding, system design, behavioral interviews, mock interviews, personalized prep plans, and application strategy (references/preparation.md).
---

# Agent 面试雷达（Agent Interview Radar）

每期产出「全网 Agent 工程师面试题集」：六主题、每题四维（一句话答 / 答题骨架 / 常见坑 / 追问）+ 来源与相关文档。**题是门，不是排序**——按面试真实考纲收题，不按热度凑。

发布到独立的 COS 前缀 `agent-interview-radar/`（与 agent-radar 不互相覆盖）。

雷达只覆盖「题」。目标是大厂时，还要准备简历证据、旗舰项目、手撕、系统设计、行为面与投递——见下面的「准备模式」与 `references/preparation.md`。

## 红线

1. **每道题必须能回源**。题干、追问从公开面经/题库/官方文档来，成稿前打开原文核对；搜不到出处的一律不收。
2. **答案要写机制**：一句话答必须能独立背诵，答题骨架能直接答出；禁止「很重要」「很强大」这类空话。
3. **常见坑是区分度**：每道题至少一句「大家会错在哪」，这是面试官追问的落点。
4. **来源要可点**：标题链接 = 相关文档；`相关文档` 里至少 1 个可点 URL；两份文档打架时标明。
5. **不编数字**：出现数字（窗口大小、比例、年份）必须来自来源原文。

## 运行流程

| 步 | 动作 | 产出 |
|---|---|---|
| 0 | 通道探活 `node scripts/search.js --ping` | 确认搜索通道可用 |
| 1 | 全网召回 `node scripts/recall.js --days 45`（六主题 × 8–12 组 query） | 候选 40–80 条（线索） |
| 2 | 回源核实：打开候选原文，抽题、核对答案要点 | 题目清单 |
| 3 | 入库 `assets/questions.json`（题目 + 来源） | 题库 |
| 4 | 生成日报 `node scripts/build-report.js` | `record/YYYY-MM-DD.md`（含本期准备动作） |
| 5 | HTML + 索引 `node scripts/build-html.js --all --index` | `record/html/*.html` |
| 6 | 上传 `node scripts/upload-cos.js` + 验证 | 手机入口 |
| 7 | 复核：覆盖（六主题都有）、来源可点、无编造 | 通过才收工 |

### 0. 通道探活

```bash
node scripts/search.js --ping
```

- 正常 → 用 `scripts/search.js` 承担召回
- 401/错误 → 报告不可用，退回题库增补，标注「不完整轮次」

**不要用 DSH 内置的 `web_search`**（全局 key 已失效）。一律用 `scripts/search.js`，它读本 skill 的 `.cos.env`。

### 1. 召回

```bash
node scripts/recall.js                        # 全量（六主题 × 8–12 组 query，约 60 组）
node scripts/recall.js --topic harness        # 只跑一个主题
node scripts/recall.js --days 30              # 只看近 30 天
node scripts/recall.js --json                 # 结构化（写稿用）
```

- 每个主题都给了「中文面经 + 英文题库 + 探针词」三类 query；结果按 **命中 query 次数 × 日期** 去重排序
- **候选是线索不是结论**：`raw.githubusercontent.com` 链接要改写成 `github.com/.../blob/main/...`，并打开确认不是 fork 副本

### 2. 六主题（考纲）

| # | 主题 | 必考点 |
|---|---|---|
| 1 | Agent 运行时与循环（Harness） | Agent vs Workflow、ReAct 循环里到底循环什么、循环失控与终止、Function Calling 原理、工具设计、MCP/A2A、Subagent、从零设计 Agent 框架、多 Agent 编排、权限与安全 |
| 2 | RAG 与检索 | 链路七步、混合检索 + Rerank、Chunk 切分、高级优化（GraphRAG/HyDE/语义分块）、Agentic RAG、检索质量与上限 |
| 3 | 记忆与上下文工程 | 记忆 vs RAG、记忆类型、写入策略、压缩方案、冲突消解、记忆评测、团队级记忆 |
| 4 | Prompt / 上下文窗口 / 缓存 | Prompt vs Context、Lost in the Middle、Prompt Caching / KV Cache、参数与结构化输出、成本排查 |
| 5 | Agent 评测与可观测 | 评估维度、无 GT 打分、benchmark 审计、Agent 怎么测、线上失败转回归集 |
| 6 | 系统设计 | Coding Agent、MCP×A2A 多 Agent 架构、企业知识库 RAG 服务 |

### 3. 题库字段（`assets/questions.json`）

```json
{
  "id": "q-harness-react-cycle",
  "topic": "harness",
  "q": "问题原文",
  "level": "L1 | L2 | L3",
  "hot": true,
  "source_tags": ["llm-master-loop"],
  "answer_brief": "一句话能背的答案",
  "key_points": ["答题骨架 1", "2", "3"],
  "pitfalls": "常见坑",
  "followups": "面试官会继续追问什么",
  "answer_data": "来源与真题（面经出处）",
  "related_doc": "llm-master-loop"
}
```

`related_doc` 与 `source_tags` 必须指向 `sources[]` 里的 id。新增来源：

```json
{ "id": "llm-master-loop", "title": "…", "repo": "youngyangyang04/llm-master", "stars": 1881,
  "kind": "repo-docs | article | mianjing", "url": "https://github.com/…/blob/main/…",
  "raw": "https://raw.githubusercontent.com/…", "date": "2026-12-17" }
```

### 4. 出稿模板

```markdown
## 1. Agent 运行时与循环（Harness）（10 题）

### [ReAct 循环是怎么工作的？循环里到底在循环什么？](文档链接) · L1 · 高频 · 12-17

**一句话答**：…
**答题骨架**：…；…；…。
**常见坑**：…
**追问**：…
**来源与真题**：…
**相关文档**：[youngyangyang04/llm-master](…)、[bcefghj/learn-nanobot](…)

> **判断**：<这一域本周值得注意的一件事>
```

- 每主题 3–10 题；`**判断**` 每域末尾必须有一句
- 文末固定两节：`## 📚 本周文档与来源（N 个）` 表格 + `## 变更日志`
- 「🎯 八股之外 · 本期准备动作」由 `build-report.js` 从 `assets/prep-actions.json` 按日期轮换自动生成，不用手写

### 5. 发布到 COS（固定入口）

```bash
node scripts/build-html.js --all --index
node scripts/upload-cos.js
```

**手机固定入口**：

```
https://space-resource-cdn.speiyou.com/agent-interview-radar/live.html
```

上传后必须验证（两个数都 > 0 才算成功）：

```bash
curl -s "https://space-resource-cdn.speiyou.com/agent-interview-radar/live.html" | grep -c 'class="entry'
```

### 6. 归档

- 日报 → `record/YYYY-MM-DD.md`（带 YAML frontmatter）
- 网页 → `record/html/`，`live.html` 由 upload-cos.js 强制刷新
- 新题入 `assets/questions.json`，不只在日报里写
- 准备计划 / 证据卡 / 模拟复盘 → `record/prep/YYYY-MM-DD-*.md`（见 `record/prep/README.md`）

## 准备模式（八股之外）

用户说「我的目标是进大厂」「除了八股还要准备什么」「帮我做计划 / 模拟面试 / 改简历 / 项目怎么讲」时，先读 `references/preparation.md`，按下面执行。八股是入场券，录取靠证据与表达。

1. **对齐三件事**（一次问清；用户没给就按默认并标注）：目标（实习 / 校招 / 社招）、时间线（几周后面试、目标公司/岗位）、现状（简历、1 个主项目、最弱的一环）。
2. **出计划**：按可用周数裁剪 `preparation.md` 第 9 节成「周 → 动作 → 交付物 → 验收」；每周最多 3 个重点。计划写入 `record/prep/YYYY-MM-DD-plan.md`。
3. **模拟面试**：从 `assets/questions.json` 按主题/难度随机抽题（分布看 `node scripts/build-report.js --stats`），一次只问一题、先不给答案；用户答完再对照「一句话答 / 答题骨架 / 常见坑」，至少追问 2 个。按「结构 / 正确性 / 深度 / 表达 / 抗追问」给 1–5 分与改法。题目必须来自题库，不临场编题。
4. **简历 / 项目诊断**：用 `preparation.md` 的「项目深挖 20 问」逐条追问；每条 bullet 都要问清「基线、怎么量、你个人做了什么」。非 Agent 项目按第 3.8 节的三层（事实 / 表达 / 证据）包装，先分清 workflow / Agent，缺证据就补工具调用、状态记忆、评测、观测。
5. **留下记录**：证据卡、复盘、模拟结果、调研备忘、产品指标、方案设计与验证实验写入 `record/prep/`；项目访谈写 `YYYY-MM-DD-project-discovery.md`，项目包装方案写 `YYYY-MM-DD-project-packaging.md`；真实面试题先核实来源，再按题库格式入 `assets/questions.json`。
6. **日报联动**：`build-report.js` 会把 `assets/prep-actions.json` 里的动作按日期轮换写进日报的「🎯 八股之外 · 本期准备动作」，每期做掉一个动作即可。

目标为社招 1–3 年（如研究生毕业 1.5 年）时，另读 `references/preparation.md` 第 13 节：准备重点从「潜力」切换到「即战力 + 成长斜率 + 稳定性」。

## 凭据

所有凭据放在 skill 目录下 **`.cos.env`**（已被 .gitignore 忽略，不会进 zip）。首次使用：`cp .example.env .cos.env` 后填值。

| 变量 | 用途 |
|---|---|
| `OSS_SECRET_ID` / `OSS_SECRET_KEY` / `OSS_REGION` / `OSS_BUCKET` | COS 上传 |
| `OSS_CDN_DOMAIN` / `OSS_KEY_PREFIX` | 访问域名与前缀（`agent-interview-radar`） |
| `DEEPSEEK_SEARCH_BASE` / `DEEPSEEK_SEARCH_KEY` | 搜索通道 |

## 硬性约束

- 题目必须能点开来源；答案条目每条都带链接
- 严禁编造面经：没搜到出处的「某大厂真题」不写
- 同一道题只出现一次；答案与官方文档冲突时，在「常见坑」里说明
- `api.github.com` 无线程 token 时限 60 次/小时，撞 403 改用 `https://ungh.cc/repos/<owner>/<repo>`
- 不修改 `references/topics.md` 里的考纲定义，改动记入 `CHANGELOG.md`；`references/preparation.md` 的准备工作法可增补
- 准备建议不写死公司流程、轮次与录取比例；涉及流程以目标公司 JD、HR 为准
- 简历与项目的数字必须来自用户实测，或明确标注为示例；示例用 X / Y 占位，不替用户编
- 模拟面试的题必须来自 `assets/questions.json`；新题须核实来源后入库

## Read next

| Task | File |
|---|---|
| 六主题考纲与 query 矩阵 | `scripts/recall.js` 的 `TOPICS`、`references/topics.md` |
| 题目模板与写法 | 本文件「出稿模板」、`references/topics.md` |
| 八股之外：准备方法（简历 / 项目 / 手撕 / 设计 / 行为面 / 投递） | `references/preparation.md` |
| 非 Agent 项目怎么包装 | `references/preparation.md` 第 3.8 节 |
| 准备计划 / 证据卡 / 项目包装 / 模拟复盘归档 | `record/prep/` |
| 每期准备动作轮换池 | `assets/prep-actions.json` |
| 题库 | `assets/questions.json` |
| 召回脚本 | `scripts/recall.js` |
| 日报生成 | `scripts/build-report.js`（含本期准备动作） |
| HTML 生成 | `scripts/build-html.js` |
| COS 上传 | `scripts/upload-cos.js` |
| 搜索通道 | `scripts/search.js` |
| 版本与规则变更 | `CHANGELOG.md` |

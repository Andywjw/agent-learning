---
name: agent-interview-radar
description: Use when the user wants a daily/weekly sweep of the hottest AI Agent engineer interview questions ("Agent 工程师面试八股文"), each with reference answers, follow-up questions and source documents, published to COS. Covers six topics: Agent runtime/harness, RAG & retrieval, memory & context engineering, prompt/context-window/caching, Agent evaluation & observability, and system design. Also use when asked to maintain the question bank in assets/questions.json.
---

# Agent 面试雷达（Agent Interview Radar）

每期产出「全网 Agent 工程师面试题集」：六主题、每题四维（一句话答 / 答题骨架 / 常见坑 / 追问）+ 来源与相关文档。**题是门，不是排序**——按面试真实考纲收题，不按热度凑。

发布到独立的 COS 前缀 `agent-interview-radar/`（与 agent-radar 不互相覆盖）。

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
| 4 | 生成日报 `node scripts/build-report.js` | `record/YYYY-MM-DD.md` |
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
- 不修改 `references/` 里的考纲定义，改动记入 `CHANGELOG.md`

## Read next

| Task | File |
|---|---|
| 六主题考纲与 query 矩阵 | `scripts/recall.js` 的 `TOPICS`、`references/topics.md` |
| 题目模板与写法 | 本文件「出稿模板」、`references/topics.md` |
| 题库 | `assets/questions.json` |
| 召回脚本 | `scripts/recall.js` |
| 日报生成 | `scripts/build-report.js` |
| HTML 生成 | `scripts/build-html.js` |
| COS 上传 | `scripts/upload-cos.js` |
| 搜索通道 | `scripts/search.js` |
| 版本与规则变更 | `CHANGELOG.md` |

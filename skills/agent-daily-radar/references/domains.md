# 五个领域：边界、词表、来源、前沿

判定顺序：**先看它解决什么问题，再看它用什么机制**。名字里带 `agent` 不算数，描述里带 `agent` 也不算数。

---

## 1. harness —— 运行时 / 框架 / 控制面

**算**：提供 agent loop、工具调用、权限模型、会话持久化、skills 或插件分发的运行时；含「元 harness」与多 agent 控制面。

**不算**：纯 prompt 合集；纯模型；纯 UI 客户端（除非内含 loop）；只有 workflow 编排而无 agent 自主性的平台。

**词表（EN）**：agent harness, agent runtime, agent loop, coding agent, CLI agent, agent framework, agent SDK, orchestration, agent fleet, control plane, managed agents, agent IDE, worktree, sandbox runtime, durable session, subagent, skills marketplace

**词表（CN）**：智能体框架, 运行时, 智能体编排, 多智能体, 控制面, 舰队, 数字员工, 本体

**专属来源**：`/topics/agent-harness|agent-runtime|agent-orchestration|multi-agent`；GitHub trending `/python` 与 `/typescript` 视图；各家 CLI agent 的 plugin/skill 目录。

**研究前沿（2026 H2，判断「进展」时优先看这几条）**：

- **上下文压缩与交接**：compaction、handoff、summary 注入，衡量口径是「压缩率 × 答案保真度」
- **durable session**：租约、心跳、崩溃恢复、运行中改指令 —— 长任务不中断的前提
- **权限面与沙箱**：默认 `danger-full-access` 的项目要单独标注风险
- **skills 分发与市场**：从「缺插件」进入「缺筛选」阶段，收录质量比数量重要
- **多 harness 互操作**：MCP / ACP / 元 harness，决定你会不会被单一厂商锁死
- **token 经济学与模型路由**：sub-50ms 路由、成本降 40–70% 这类指标
- **agent 评测缺口**：没有 agent 界的 SWE-bench，是当前最大空白

---

## 2. memory —— 记忆与上下文

**算**：跨会话记忆、上下文压缩、检索注入、遗忘与冲突消解。

**不算**：单纯的 RAG 引擎（归 knowledge）；只是把历史全量塞回上下文。

**词表（EN）**：agent memory, long-term memory, persistent context, memory layer, context engineering, compaction, working memory, episodic memory, semantic memory, memory consolidation, spaced repetition, FSRS

**词表（CN）**：记忆层, 长期记忆, 上下文工程, 压缩, 遗忘曲线, 学情记忆

**研究前沿**：三层分工（捕获 / 压缩 / 注入）已成事实标准；真正未解的是**写入策略**（什么该记）、**记忆污染**（错的记忆如何被推翻）、**跨 agent 共享记忆**、**可解释召回**（为什么注入这一段）。

---

## 3. knowledge —— 知识库

**算**：让 agent 可检索的外部知识基础设施：解析、分块、索引、检索、出处。

**不算**：通用搜索引擎；纯向量库（缺乏编排）；静态文档站。

**词表（EN）**：RAG, GraphRAG, knowledge graph, context infrastructure, retrieval, vector store, knowledge compilation, agent-native database, citations, chunking

**词表（CN）**：知识库, 图谱, 检索增强, 出处, 引用

**研究前沿**：图结构（可审计、可复现）vs 向量（召回高、出处弱）的路线之争；knowledge compilation；多模态文档解析质量；检索结果的可 diff 性。

---

## 4. education —— 教育 agent

**算**：教学 / 学习流程由 agent 驱动：辅导、备课、批改、学情、课堂互动、语言陪练。

**不算**：题库；纯聊天问答套壳；课程视频平台；只做内容生成而无教学闭环。

**词表（EN）**：tutor, intelligent tutoring system, ITS, curriculum, lesson plan, grading, feedback, LMS, classroom, study companion, mastery learning, spaced repetition, PBL, rubric

**词表（CN）**：家教, 辅导, 备课, 课件, 批改, 学情, 掌握度, 错题, 校本, 教研

**专属来源**：`/topics/education|edtech|intelligent-tutoring-system`；arXiv cs.HC / cs.CY；教研社区与教材作者群。

**研究前沿**：**学习者状态建模**（错因、遗忘曲线、跨课程画像）是唯一真护城河；教学法的 skill 化（gate 流程模拟教研组）；**学习增益评测完全空白**；校本私有部署；批改的责任边界。

---

## 5. product-eng —— 产研协同

**算**：面向 需求 → 设计 → 开发 → 测试 → 评审 → 发布 的多 agent 协作，或承载该流程的控制面 / 规范层。

**不算**：单 agent coding copilot；单点产出工具（生成架构图、写文档）；纯项目管理 SaaS。

**词表（EN）**：managed agents, agent team, team workspace, shared board, agent workforce, control plane, agent fleet, orchestrator, issue-driven, spec-driven, agent SDLC, human-AI team, worktree, PR review agent, approval gate

**词表（CN）**：产研协同, 研发效能, 人机团队, 数字员工, AI 军团, 智能体团队, 需求到交付, 多角色协作, 值班

**专属来源**：`/topics/agent-orchestration|multi-agent|ai-governance|project-management`；中文技术社区长文（腾讯云 / 掘金 / 量子位 / 个人博客的落地案例）；厂商 case study。

**研究前沿**：**验收与合并吞吐**（真正的瓶颈）；状态载体是否可 diff / 可回放；责任归属（owner-worker 路由）；预算与审批门禁；评审 agent 的可信度。

---

## 通用注意事项

- 单独用 `agent` 召回噪音极大（百万级），必须叠领域限定词。
- 中英词表要**各自独立跑**：中文项目常用中文自述，英文词表会整体漏掉。
- 一个项目可能跨域（如 DeepTutor 既 education 又 memory），在库里用 `domain` 主域 + `subdomain` 记录次域，不要重复计数。

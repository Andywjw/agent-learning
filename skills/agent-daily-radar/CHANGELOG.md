# CHANGELOG

## v2.0.0 — 2026-12-12

**触发**：产研协同检索漏掉 60k★ 的 [multica-ai/multica](https://github.com/multica-ai/multica)。复盘见 `references/postmortem-multica.md`。

### 破坏性变更（相对 v1 的检索方式）

- **目标口径**：从「近 7 天 star 增速榜」改为「域内当前最热 ∪ 近 7 天增速最快 ∪ 近 7 天有实质进展」的并集。
- **打分**：单一 star 排序 → 复合分（log10 存量 + 增速 + 活跃 + 引用）× 维护健康度。
- **子任务约束**：禁止给候选名单；必须满足「名单外 ≥3 个」。

### 新增

- 三通道召回：榜单 / 关键词（含探针词 + `in:readme`）/ **图谱扩边**（works with · alternatives · 对比文章 → 实体回查）。
- `assets/entities.json` 持久实体库（首批 25 个：产研 8、教育 8、harness/memory/knowledge 9）。
- `scripts/check_entities.py`：库内 diff，无 token 依赖，ungh → api 降级。
- 覆盖审计：每域 Top10 命中 ≥8，否则阻断出稿。
- 中英文词表各自独立跑；中文深度长文列为独立来源。

### 已知限制

- GitHub 不提供 7 日 star 增量接口，`growth_7d` 依赖自建快照或第三方逐日榜，缺失时置 `null` 并降权。
- `github.com/trending` HTML 抓取常被导航截断，需用第三方榜单做线索 + 回源核实。
- 自定义许可（NOASSERTION / Multica License / AGPL）会在聚合器里被过滤，需要人工判断商用边界。


## v2.1.0 — 2026-12-17

**新增**
- **🧪 大模型实验室动态**：新增脚本 `scripts/labs.js`（`--fetch / --commit / --stats`），抓 OpenAI RSS、Anthropic 官网 /news 列表、Google DeepMind RSS 一手源；中文实验室走搜索线索（标「未回源」）。归档在 `assets/labs.json`。
- 日报新增 `## 🧪 大模型实验室动态（N 条）` 章节；协议见 `references/protocol.md` 的「通道 D」。
- `build-html.js` v3：**全屏 App Shell**（左侧轨道导航 / 顶部工具条 / 主阅读列；窄屏自动折叠为菜单），阅读进度条、浅/深色切换（记住偏好）、⌘K 快速跳转、六环节过滤芯片、分享/复制链接、回到顶部，单文件离线可用。保留 `.entry` / `domain` / `domain rising` 类名，旧校验脚本仍适用。

**变更**
- 页面在桌面端不再只占中部 ~760px：内容列随视口铺满，≤1080px 收起侧栏，≤640px 改扁平单列。
- `references/protocol.md` 增加「通道 D —— 模型厂商动态」；`SKILL.md` 的流程表增加 2c / 8 两步。

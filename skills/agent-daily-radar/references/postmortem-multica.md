# 事故复盘：为什么漏掉 60k★ 的 Multica

> 2026-12-12 的产研协同检索中，[multica-ai/multica](https://github.com/multica-ai/multica)（60,068★、7,887 fork、2026-01-13 创建、2026-12-11 仍在 push、定位「team workspace for coding agents」/ managed agents 平台）完全没进候选池。它比上一轮推荐的 openworker（23k）、agent-orchestrator（15.8k）都大一个量级。

## 最致命的一处

上一轮抓 `langbot-app/LangBot` 的仓库信息时，它的 description 原文写着：

> ...Integrated with ChatGPT(GPT), DeepSeek, Dify, n8n, Langflow, Coze, Claude, Gemini, GLM, Ollama, SiliconFlow, Kimi, **openclaw / hermes agent, Multica**

**数据已经到了手里，被判成「第三方兼容列表里的一个名字」扫掉了。**
不是检索没覆盖到，是覆盖到了没做实体回查 —— 通道 C 因此成为强制项。

## 六个根因

| # | 根因 | 表现 | 已打补丁 |
|---|---|---|---|
| 1 | 目标函数错位 | 把「最近最热门」执行成「本周 star 增速榜」。weekly trending 只收爆发期，漏稳态期 | 双榜：增速榜 + 存量榜；复合分含 `log10(stars)` |
| 2 | 关键词是门不是排序 | 查询式是 `multi-agent / agent-orchestration / 产研协同`；它自述 `team workspace / shared board / managed agents`。词表零交集 = 从未进池，与热度无关 | 同义词矩阵 + 探针词 + `in:readme` 通道 |
| 3 | 候选名单变成天花板 | 给子 agent 列了 orca / OpenWorker / LangBot / Archify 当「已知候选」，检索退化成「围着名单找证据」 | 禁止给名单，只给领域定义 + 名单外配额 |
| 4 | 只扫榜单型来源 | 它的主战场是中文深度长文（量子位、腾讯云、网易、个人博客、阿里云落地案例）；我只扫描榜日报 | 中文长文单列一路；「被反复写成案例」= 强热度信号 |
| 5 | 聚合器放大偏差 | 自定义 license（Multica License，非 OSI）被 awesome / 聚合器跳过，而信息源一半是这类二手聚合 | 二手只当线索，实体回源 |
| 6 | 单点 API 依赖 | 本轮 `api.github.com` 直接 403（60 次/小时无 token） | 降级链：ungh → API → HTML |

## 结构性结论

前六条都是操作层面，真正的结构性问题是第七条：

> **没有持久化的实体库，所以每一轮都在从零猜词表，同一个错误可以无限重复。**

补法是把「检索问题」降级成「维护问题」：`assets/entities.json` + 每日 diff。Multica 入过一次库，就再也不会漏第二次。

## 这次改动的可验证差异

| 场景 | v1 | v2 |
|---|---|---|
| Multica 这类「描述用别的词」的项目 | 漏 | 通道 B 探针词 `team workspace` / `shared board` 直接命中 |
| 「只出现在别人 README 里」的项目 | 漏 | 通道 C 抽边回查 |
| 已过爆发期的稳态顶流 | 漏 | 存量榜 + `log10(stars)` 权重 |
| 同类错误重复发生 | 会 | 实体库 diff，只可能新错 |

---
name: agent-daily-radar
description: Use when the user asks for a daily or weekly sweep of the hottest open-source AI agent projects and their progress, covering agent harnesses/runtimes, agent memory and context engineering, agent knowledge bases, education agents, and product-engineering (产研) multi-agent collaboration. Also use when auditing an earlier sweep for missed projects, or maintaining the watchlist in assets/entities.json. Discovery, verification, scoring and coverage audit only; no model training, no non-agent open source.
---

# Agent daily radar

每次运行产出一份「每领域并集」：**领域内当前最热 ∪ 近 7 天增速最快 ∪ 近 7 天有实质进展**，每域 5–8 个，全部带已核实的数字，拿不到证据的一律显式标注「未核实」。

## 四条红线

1. **词是门，不是排序。** GitHub search 的 `q=` 是字面 token 匹配。项目描述里没有你的词，它就不在候选池里，跟它多热无关。任何只用单组关键词的召回都不合格。
2. **候选名单是天花板。** 派子任务时禁止给具体项目名，只给领域定义、判定准则和「名单外配额」。
3. **共现即线索。** `works with` / `integrations` / `alternatives` / `vs` / 对比文章里出现的名字是知识图谱的边，必须回查实体，不能当噪音扫掉。
4. **没有记忆就会重复犯错。** 先 diff `assets/entities.json`，再做库外发现。漏掉 60k★ 的 Multica，就是因为每轮都在从零猜词表。

## 运行流程

| 步 | 动作 | 产出 |
|---|---|---|
| 1 | 库内 diff：`python scripts/check_entities.py` | 涨星 / 发版 / 停更清单 |
| 2 | 三通道召回（榜单 · 关键词 · 图谱） | 候选池 30–50 个 |
| 3 | 归一 + 回源核实（star / push / license / issue 关闭率） | 带证据的实体表 |
| 4 | 覆盖审计：每域 Top10 至少覆盖 8 个 | 缺口清单；不达标不许出稿 |
| 5 | 复合分排序 + 分桶出稿 + 变更日志 | 日报 |

## 硬性约束

- 星数与许可证一律回源，**禁止引用日报 / 聚合站数字**（已实测会失真：把 topic 聚合数当星数）。
- `api.github.com` 无 token 限 60 次/小时，撞 403 立刻切 `https://ungh.cc/repos/<owner>/<repo>`。
- 「热门」用复合分判定，不用单一 star，公式见 `references/scoring.md`。
- 出稿末尾必须附变更日志：本周新入库、本周补录的漏项、仍未核实的字段。

## Read next

| Task | File |
|---|---|
| 五个领域的边界、同义词矩阵、专属来源、研究前沿 | `references/domains.md` |
| 三通道召回的查询模板、核实链路、输出模板、反模式 | `references/protocol.md` |
| 热度复合分、维护健康度、覆盖审计算法 | `references/scoring.md` |
| 为什么漏掉 60k★ 的 Multica（v1 事故复盘） | `references/postmortem-multica.md` |
| 种子实体库（产研 / 教育 / harness） | `assets/entities.json` |
| 实体库 diff 脚本 | `scripts/check_entities.py` |
| 版本与规则变更记录 | `CHANGELOG.md` |

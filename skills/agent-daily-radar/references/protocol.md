# 召回协议：三通道 + 核实 + 出稿

三通道**必须全跑**，缺一路即判定本轮不合格。

---

## 通道 A —— 榜单（捞爆发）

| 目标 | 地址 |
|---|---|
| 日榜（全语言） | `https://github.com/trending` |
| 周榜（全语言） | `https://github.com/trending?since=weekly` |
| 语言视图 | `https://github.com/trending/python?since=weekly`、`/typescript?since=weekly` |
| 领域 topic | `https://github.com/topics/agent-orchestration`、`multi-agent`、`agent-harness`、`managed-agents`、`rag`、`education` |
| 第三方日/周榜文章 | 腾讯云 / 掘金 / 七牛 / 各 AI 日报（**仅作线索**，数字回源） |

**已知缺陷**：`github.com/trending` 的 HTML 抓取常被导航栏截断，拿不到项目列表。绕法：读第三方周榜文章提取项目名 → 逐个回源核实，而不是解析 trending DOM。

**口径限制**：榜单只收「近 7 天增速前 ~20」，**收爆发期、漏稳态期**。60k★ 的 Multica 就属于长期爬坡型，周榜未必有它 —— 这正是必须配通道 B/C 的原因。

---

## 通道 B —— 关键词（捞词表错位）

模板（每组换词重跑）：

```text
https://api.github.com/search/repositories?q=<TERM>+in:name,description+pushed:>YYYY-MM-DD+stars:>200&sort=stars&order=desc&per_page=10
https://api.github.com/search/repositories?q=<TERM>+in:readme+pushed:>YYYY-MM-DD&sort=stars&order=desc&per_page=10
https://api.github.com/search/repositories?q=topic:<TOPIC>+pushed:>YYYY-MM-DD&sort=stars&order=desc&per_page=10
```

规则：

1. 每域至少 **12 组** query，覆盖同义词矩阵的两两组合（中英分开跑）。
2. 必须含 **≥3 组「探针词」**——刻意用描述里**不含领域名**的词去钓：`shared board`、`team workspace`、`workforce`、`human + AI team`、`数字员工`、`AI 军团`。
3. `in:readme` 是必备通道：README 常含 description 没有的领域词。
4. 结果进候选池时**只记名字**，不记星数（星数统一在核实阶段取）。

---

## 通道 C —— 图谱（捞「只出现在别人描述里」的项目）

这是漏 Multica 那次的直接补丁。

```text
1. 抓每个入选项的 README：
   https://raw.githubusercontent.com/<owner>/<repo>/HEAD/README.md
2. grep 这些行（英文 + 中文）：
   works with | integrates | compatible | alternative to | vs | powers |
   兼容 | 集成 | 替代 | 对比 | 支持
3. 从命中行里抽实体：owner/repo 形态、CamelCase 产品名、反引号包裹的名字
4. 每个实体 ungh 回查一次：存在 → 进候选池；不存在 → 记入「误报」不纠缠
5. 中文长文里出现的对比对象（"Multica vs Orca"）同样抽实体回查
```

判据：**一条边通向一个实体，实体必须被回查一次**。共现 ≠ 噪音。

---

## 核实链路（逐级降级）

```text
1. https://ungh.cc/repos/<owner>/<repo>
   → { name, description, stars, forks, createdAt, pushedAt }
2. https://api.github.com/repos/<owner>/<repo>   （拿 license / open_issues）
3. https://github.com/<owner>/<repo> 的 HTML <title>（只兜底定位与 tagline）
4. 全失败 → 标「未核实」，不猜
```

必须记录的字段：`stars`、`pushedAt`、`createdAt`、`license`、`open_issues`、`forks`。
**禁止**采用日报里的 star 数（实测会把 topic 聚合数当星数，误差可达两个数量级）。

---

## 出稿模板

```markdown
# Agent 雷达 · YYYY-MM-DD

## 本周结论（3 条，必须含 1 条「判断」而非事实）

## <领域>（5–8 个）
| 项目 | ★ | 许可 | 一句话 | 本周信号 | 证据时间 |
|---|---:|---|---|---|---|
...

## 变更日志
- 新入库：
- 补录漏项：（附原因）
- 未核实：
```

每个项目最多两行：一行它是什么，一行它这周动了什么。**判断写在领域末尾，不要每条都写。**

---

## 反模式（红线，逐条对照）

| 反模式 | 后果 | 替代做法 |
|---|---|---|
| 给子 agent 候选名单 | 名单变天花板，名单外全漏 | 只给领域定义 + 判定准则 + 「名单外 ≥3 个」配额 |
| 只用「近 7 天增速」 | 漏掉稳态热门（Multica） | 双榜：增速榜 + 存量榜（域内 Top N by stars，近 7 天有 push） |
| 跳过共现实体 | 漏掉只活在别人描述里的项目 | 通道 C 强制执行 |
| 只用榜单型来源 | 漏掉「被写成深度长文」的成熟项目 | 中文长文单列一路 |
| 引用日报数字 | 数据失真、结论错误 | 一律 ungh / API 回源 |
| 星数排序进候选池 | 新项目/小项目永远进不来 | 候选池按「是否命中领域」收，按复合分排序 |

---

## 质量门槛（不达标就重跑）

- 每域 5–8 个，且**至少 1 个**「名字与描述都不含领域词」的项目（证明词表没把池子锁死）
- 每个数字带 `verified_at`；未核实项显式标注
- 覆盖审计通过：每域 Top10 命中 ≥8

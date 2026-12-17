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
| 0 | 通道探活：`node scripts/search.js --ping` | 确认搜索是否可用 |
| 1 | 库内 diff：`python scripts/check_entities.py` | 涨星 / 发版 / 停更清单 |
| 2 | 三通道召回（榜单 · 关键词 · 图谱） | 候选池 30–50 个 |
| 2b | **新势力召回**：按 `references/rising.md` 跑四条通道 | 近 7 天崛起的小项目 3–5 个 |
| 2c | **模型厂商动态**：`node scripts/labs.js --fetch` | 🧪 大模型实验室动态 3–9 条 |
| 3 | 归一 + 回源核实（star / push / license / issue 关闭率） | 带证据的实体表 |
| 4 | 覆盖审计：每域 Top10 至少覆盖 8 个 | 缺口清单；不达标不许出稿 |
| 5 | 复合分排序 + 分桶出稿 + 变更日志 | 日报 |
| 6 | 归档：日报存入 `record/`，新实体并入 `assets/entities.json` | 长期记录 |
| 7 | 生成 HTML 并上传 COS：`node scripts/build-html.js --all --index` → `node scripts/upload-cos.js` | 手机可离线阅读的链接 |
| 8 | 归档 labs：`node scripts/labs.js --commit record/YYYY-MM-DD.md` | `assets/labs.json` |

## 模型厂商动态（每期必写，🧪 大模型实验室动态）

除了五领域和新势力，**每期再加一节「🧪 大模型实验室动态」**：抓模型厂商官网的最新一手动态（OpenAI / Anthropic / Google DeepMind / MSRA…），只收和「AI Agent、课堂场景、模型能力」有关的。写法：每条两个维度——**要点**（机制 + 已核实的数字）、**为什么值得看**（落到六环节或「关联弱」）。

```bash
node scripts/labs.js --fetch --days 7            # 抓官网 RSS/列表页（● 一手）+ 搜索线索（○ 未回源）
node scripts/labs.js --commit record/YYYY-MM-DD.md  # 把成稿里的 labs 条目登记进 assets/labs.json
```

- 一手源 → 直接写；搜索线索 → 必须标注「媒体线索，未回源」，回官网确认后再用
- 至多 3–9 条，同一厂商同周最多 3 条；节末写一句 `> **判断**：`

## 新势力（每期必写）

除了五个常规领域，**每期必须再加一节「🌱 新势力」**。它和常规领域方向相反：常规领域找「现在最该用的」，新势力找「半年后你可能必须知道的」。

**入选三条硬标准**（缺一不可，详见 `references/rising.md`）：

1. **时间新**：创建于 90 天内；或创建早但近 7 天 star 增幅 > 总星数的 15%
2. **体量小**：star < 5k；或 star < 15k 且近 7 天增幅 > 30%
3. **有差异点**：能一句话说清它和现有做法的机制差异，不是「又一个同类实现」

**数量 3–5 个，宁缺毋滥。找不到就写「本周无符合标准的新势力」，绝不为了凑数降低标准。**

每个新势力写四个维度（与常规领域不同）：

```markdown
### [owner/repo](https://github.com/owner/repo) ★820 · 创建 23 天 · +410★ 本周

**突起原因**：具体事件或数据——发了论文 / 被谁转发 / 解决了什么新痛点。
**新鲜在哪**：机制差异，一句话。
**潜力判断**：它需要证明什么、可能失败在哪。这一维最重要，必须写风险。
**课堂怎么用**：具体环节 + 前置条件；关联弱就直说。
```

**「潜力判断」必须写风险**，例如：「只有单人开发，不解决维护问题会烂尾」「依赖某厂私有 API，厂商改协议就废」「技术成立但没看到真实用户案例」。

同一项目不进两处：新势力里的项目长成头部后，下期移入常规领域，变更日志记一句「X 已从新势力毕业」。

## 凭据配置（自包含）

所有凭据都放在 skill 目录下的 **`.cos.env`**（已被 .gitignore 忽略），不依赖任何外部项目：首次使用请 `cp .example.env .cos.env` 后填入真实值。

| 变量 | 用途 |
|---|---|
| `OSS_SECRET_ID` / `OSS_SECRET_KEY` / `OSS_REGION` / `OSS_BUCKET` | COS 上传 |
| `OSS_CDN_DOMAIN` / `OSS_KEY_PREFIX` | 访问域名与前缀 |
| `DEEPSEEK_SEARCH_BASE` / `DEEPSEEK_SEARCH_KEY` | 搜索通道 |

**不要**改 `~/.dsh/.credentials.yaml` 里的全局 key——`web_search` 用的是那一份，它可能已失效。

## 搜索通道

DSH 内置的 `web_search` 依赖 `~/.dsh/.credentials.yaml` 的全局 key，**该 key 可能失效（401）**。
遇到 401 不要硬跑，改用本 skill 自带的搜索脚本：

```bash
node scripts/search.js --ping                                  # 先测连通
node scripts/search.js "agent harness runtime open source"     # 单次查询
node scripts/search.js --multi "query1" "query2" "query3"      # 多组并行
node scripts/search.js --json "query"                          # 结构化输出
```

- 走 DeepSeek 搜索端点（`POST /v1/tools/search`），与 `web_search` 同源但用本 skill 的 key。
- 返回 `title / url / text / date / site`，其中 `url` 可直接用于回源核实。
- 先 `--ping` 确认可用，再批量查询；失败会明确报错而不是静默降级。

**通道状态判定**：
- `web_search` 可用 → 三通道全跑，标注「完整轮次」
- `web_search` 401 但 `search.js` 可用 → 用 search.js 承担关键词与榜单通道，仍算完整
- 两者都不可用 → 只剩图谱通道（靠 README 共现），标注「不完整轮次」

## 发布到 COS（手机固定链接）

日报写成 Markdown 后，跑两步：

```bash
node scripts/build-html.js --all --index   # Markdown → record/html/*.html（含合并索引）
node scripts/upload-cos.js                 # 上传，并强制刷新 live.html
```

**手机固定入口**（每天打开这一个，内容自动更新）：

```
https://space-resource-cdn.speiyou.com/agent-radar/live.html
```

- `live.html` 采用「先删后传」策略绕开 CDN 缓存，确保指向当天最新内容。
- 上传后**必须验证**：
  ```bash
  curl -s "https://space-resource-cdn.speiyou.com/agent-radar/live.html" | grep -c 'class="entry"'
  ```
  条目数 > 0 才算成功；仍是旧内容就重跑一次上传。
- HTML 是单文件自包含（CSS 内联、零外部请求），断网也能正常阅读。
- 上传失败不阻断归档：Markdown 与 HTML 都已落盘，可稍后重跑。

## 归档规则（长期积累）

日报不是一次性的，**每轮必须落盘**，否则下一轮又会从零猜词表。

1. **日报正文** → `record/YYYY-MM-DD.md`（当天日期，Asia/Shanghai）。同一天重复运行时覆盖同名文件；重要修订在文件末尾追加「## 修订记录」而不是另建文件。
   日报文件开头必须带 YAML frontmatter，便于后续脚本检索：

   ```markdown
   ---
   date: 2026-12-14
   generated_at: 2026-12-14T09:03:00+08:00
   entities_count: 32
   domains: [harness, memory, knowledge, education, product-eng]
   ---
   ```

2. **实体库** → 用 `python scripts/check_entities.py --write` 把核实后的 star / pushed / stars_history 写回 `assets/entities.json`。**同一数据源原则**：`stars_history` 一旦由某个源（ungh / api）建立，后续固定用同一源，跨源算 delta 会造出假的下滑。

3. **新发现的项目** 在当天并入 `assets/entities.json` 的 `entities` 数组，必填 `full_name` / `domain` / `tier` / `verified_at`，并初始化 `stars_history`。禁止只写进日报正文而不入库——那等于下一轮又要重新发现。

4. **不要修改 `references/` 下的领域定义与评分公式**，除非用户明确要求调整规则；规则变更记入 `CHANGELOG.md`。

5. `record/` 只放日报正文与归档摘要；`assets/entities.json` 是唯一事实来源，两者冲突时**以 entities.json 为准**。

## 硬性约束

- 星数与许可证一律回源，**禁止引用日报 / 聚合站数字**（已实测会失真：把 topic 聚合数当星数）。
- `api.github.com` 无 token 限 60 次/小时，撞 403 立刻切 `https://ungh.cc/repos/<owner>/<repo>`。
- 「热门」用复合分判定，不用单一 star，公式见 `references/scoring.md`。
- 出稿末尾必须附变更日志：本周新入库、本周补录的漏项、仍未核实的字段。

## 输出格式（深度版，四条硬规定）

每个项目写成一个**结构化条目**，四个维度缺一不可、都要写实：

```markdown
### [owner/repo](https://github.com/owner/repo) ★396k · MIT · +522★ · 12-13

**是什么**：定位与形态（运行时/SDK/平台），面向谁。
**解决什么问题**：消除的具体痛点，不写「提升效率」这种空话。
**和别人差在哪**：与同域最接近的 1–2 个项目对比机制差异。
**课堂怎么用**：落到具体环节 + 能否替代教师某一步 + 前置条件。
```

| # | 规定 |
|---|---|
| 1 | **每个项目必须带可点击链接**：`[owner/repo](https://github.com/owner/repo)`。裸文本不可接受。 |
| 2 | **四维必写**：是什么 / 解决什么问题 / 和别人差在哪 / 课堂怎么用。每个项目 8–10 行，每域 5–8 个。宁可少写写透，不要多写写虚。 |
| 3 | **写机制不写形容词**：出现「强大 / 领先 / 一站式 / 全新 / 赋能」就重写。星数用 k 缩写（`396k`），日期并入信号行。 |
| 4 | **课堂场景要具体**：落到六个环节之一（课前备课 / 课堂互动 / 课后批改 / 学情分析 / 教研迭代 / 家长沟通），说清替代或辅助教师哪一步。**关联弱就直说**，不要硬凑。 |

「和别人差在哪」必须是**同域同层**的项目比较。跨层比较（如沙箱运行时 vs 记忆库）没有意义。

完整模板见 `references/protocol.md` 的「出稿模板」；业务场景写法见 `references/business.md`。

## Read next

| Task | File |
|---|---|
| 五个领域的边界、同义词矩阵、专属来源、研究前沿 | `references/domains.md` |
| **线下课堂业务场景**：六个环节的痛点、「课堂怎么用」的写作标准、五领域映射 | `references/business.md` |
| **新势力**：入选标准、四条召回通道、潜力判断写法 | `references/rising.md` |
| 三通道召回的查询模板、核实链路、输出模板、反模式 | `references/protocol.md` |
| 热度复合分、维护健康度、覆盖审计算法 | `references/scoring.md` |
| 为什么漏掉 60k★ 的 Multica（v1 事故复盘） | `references/postmortem-multica.md` |
| 种子实体库（产研 / 教育 / harness） | `assets/entities.json` |
| 实体库 diff 脚本 | `scripts/check_entities.py` |
| 搜索通道（替代失效的 web_search） | `scripts/search.js` |
| 模型厂商动态抓取 / 归档 | `scripts/labs.js` |
| 日报 → 单文件 HTML | `scripts/build-html.js` |
| 上传 COS 并刷新固定入口 | `scripts/upload-cos.js` |
| 版本与规则变更记录 | `CHANGELOG.md` |

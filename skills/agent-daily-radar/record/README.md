# 日报归档

本目录存放 `agent-daily-radar` 每日产出的日报正文，用于长期积累与回溯。

## 文件约定

- 文件名：`YYYY-MM-DD.md`（Asia/Shanghai 日期）
- 每天一个文件；同日重复运行覆盖同名文件，修订写在末尾「## 修订记录」
- 开头带 YAML frontmatter：`date` / `generated_at` / `entities_count` / `domains`

## 与实体库的关系

`../assets/entities.json` 是**唯一事实来源**（star、pushed、stars_history、license 等核实值）。
本目录的日报是**快照与叙事**，两者冲突时以 `entities.json` 为准。

## 回溯用法

```bash
# 最近 7 天的日报
ls -1 record/*.md | tail -7

# 某项目在各期日报中的出现情况
grep -l "multica-ai/multica" record/*.md

# 统计每期实体数
grep -h "^entities_count:" record/*.md
```

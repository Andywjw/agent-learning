# CHANGELOG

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

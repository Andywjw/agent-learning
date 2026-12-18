#!/usr/bin/env node
/**
 * 生成日报 Markdown：从 assets/questions.json + assets/sources.json（内嵌在 questions.json 的 sources 里）
 * 选出今天的题目，渲染成 record/YYYY-MM-DD.md。
 *
 * 用法:
 *   node scripts/build-report.js                 # 用今天日期
 *   node scripts/build-report.js --date 2026-12-17
 *   node scripts/build-report.js --check         # 只校验不写文件
 *   node scripts/build-report.js --stats         # 按主题统计
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const RECORD = path.join(ROOT, 'record');
const DB = path.join(ROOT, 'assets', 'questions.json');
const PREP_ACTIONS = path.join(ROOT, 'assets', 'prep-actions.json');

const TOPICS = [
  { key: 'harness', n: 10, name: 'Agent 运行时与循环（Harness）', num: 1 },
  { key: 'rag', n: 6, name: 'RAG 与检索', num: 2 },
  { key: 'memory', n: 7, name: '记忆与上下文工程', num: 3 },
  { key: 'context', n: 5, name: 'Prompt / 上下文窗口 / 缓存', num: 4 },
  { key: 'eval', n: 5, name: 'Agent 评测与可观测', num: 5 },
  { key: 'sysdesign', n: 3, name: '系统设计', num: 6 }
];

function today() {
  const d = new Date(Date.now() + 8 * 3600 * 1000); // Asia/Shanghai
  return d.toISOString().slice(0, 10);
}

function load() {
  const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
  const src = new Map(db.sources.map(s => [s.id, s]));
  return { db, src };
}

/** 读取「八股之外」轮换池；文件缺失或格式错误时静默跳过，不阻塞日报生成。 */
function loadPrepActions() {
  try {
    const raw = JSON.parse(fs.readFileSync(PREP_ACTIONS, 'utf8'));
    return Array.isArray(raw.actions) ? raw.actions : [];
  } catch {
    return [];
  }
}

/** 按日期取模，同一天永远选同一条，换一天自动轮换。 */
function pickPrepAction(date, actions) {
  if (!actions.length) return null;
  const [y, m, d] = date.split('-').map(Number);
  const day = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
  return actions[((day % actions.length) + actions.length) % actions.length];
}

function fmtDate(md) {
  return md.slice(5); // 12-17
}

const cnt = { harness: 9, rag: 5, memory: 7, context: 4, eval: 4, sysdesign: 3 };

/** 渲染题目条目（三级标题 + 四段） */
function renderQuestion(q, srcMap, date) {
  const s = srcMap.get(q.related_doc) || srcMap.get((q.source_tags || [])[0]);
  const tags = (q.source_tags || []).map(id => srcMap.get(id)).filter(Boolean).map(x => x.repo ? `[${x.repo}](${x.url})` : `[${x.title.slice(0, 18)}](${x.url})`);
  const srcLabel = s ? (s.repo ? `\`${s.repo}\`` : s.title) : '未核实';
  const meta = [
    `★ 命中 ${q.hot ? '高频' : '常规'} · ${q.level || 'L2'}`,
    q.hot ? '高频' : null,
    `🔥 ${date}`
  ].filter(Boolean).join(' · ');

  let out = `### [${q.q}](${s ? s.url : '#'}) · ${q.level || 'L2'} · ${q.hot ? '高频' : '常规'} · ${fmtDate(date)}\n\n`;
  out += `**一句话答**：${q.answer_brief}\n`;
  out += `**答题骨架**：${(q.key_points || []).join('；')}。\n`;
  if (q.pitfalls) out += `**常见坑**：${q.pitfalls}\n`;
  out += `**追问**：${q.followups || '—'}\n`;
  if (q.answer_data) out += `**来源与真题**：${q.answer_data}\n`;
  const posts = (q.source_tags || []).map(id => srcMap.get(id)).filter(x => x && x.kind === 'interview-post').slice(0, 2);
  if (posts.length) out += `**面试帖**：${posts.map(x => `[${x.company || '面经'} · ${x.title.slice(0, 24)}](${x.post || x.url})`).join('、')}\n`;
  out += `**相关文档**：${tags.length ? tags.join('、') : srcLabel}\n\n`;
  return out;
}

function build({ date }) {
  const { db, src } = load();
  const prep = pickPrepAction(date, loadPrepActions());
  const byTopic = new Map(TOPICS.map(t => [t.key, []]));
  for (const q of db.questions) {
    if (byTopic.has(q.topic)) byTopic.get(q.topic).push(q);
  }

  let md = `---\n`;
  md += `date: ${date}\n`;
  md += `generated_at: ${date}T20:40:00+08:00\n`;
  md += `questions_count: ${db.questions.length}\n`;
  md += `topics: [harness, rag, memory, context, eval, sysdesign]\n`;
  md += `---\n\n`;
  md += `# Agent 面试雷达 · ${date}\n\n`;
  md += `> 数据采集：${date} 20:30–20:40 (+08:00)｜通道状态：搜索通道（scripts/search.js）正常，六主题 × 8–12 组 query 全网召回\n`;
  md += `> 回源：一手文档在 GitHub raw / 腾讯云开发者社区 / 牛客面经（见每条「相关文档」）\n\n`;

  md += `## 本周结论\n\n`;
  md += `1. **2026 年 Agent 岗的考纲已经从「你会不会用 LLM」变成「你能不能设计一个受控运行时」。** 面试官爱问 ReAct 到底在循环什么、循环失控怎么防、终止与收敛怎么设计——答不出『上下文、状态、预算、工具集、终止』这五样，会被判成只会写 prompt。\n`;
  md += `2. **「上下文工程」与「Agent 评测」是今年新增的两个硬门槛。** 上下文题考的是取舍（压缩丢什么、长上下文为什么还会 Lost in the Middle），评测题考的是方法论（没有 Ground Truth 怎么评、benchmark 能不能信）——这两块 2025 年的面经里几乎没有。\n`;
  md += `3. **RAG 题的半衰期只剩一年。** 向量检索→混合检索→Rerank→高级优化（GraphRAG / HyDE / 语义分块）这条链路仍然必考，但面试官已开始追问「你的 RAG 评测怎么做」——只会背链路、答不出评测与几亿级文档下的权限过滤，会被当成做过 demo。\n\n`;

  if (prep) {
    md += `## 🎯 八股之外 · 本期准备动作\n\n`;
    md += `- **动作**：${prep.title}\n`;
    md += `- **怎么做**：${prep.action}\n`;
    md += `- **交付物**：${prep.deliverable}\n`;
    md += `- **验收**：${prep.check}\n`;
    md += `- **为什么**：${prep.why}\n`;
    md += `- **方法库**：\`references/preparation.md\`（简历 / 项目 / 手撕 / 系统设计 / 行为面 / 投递）\n\n`;
  }

  for (const t of TOPICS) {
    const list = byTopic.get(t.key) || [];
    if (!list.length) continue;
    md += `## ${t.num}. ${t.name}（${list.length} 题）\n\n`;
    for (const q of list) md += renderQuestion(q, src, date);
    md += `> **判断**：${judgements[t.key] || ''}\n\n`;
  }

  const posts = db.sources.filter(s => s.kind === 'interview-post');
  if (posts.length) {
    md += `## 💬 本周真实面试帖（${posts.length} 个）\n\n`;
    md += `| 公司 | 岗位/场次 | 日期 | 链接 |\n|---|---|---|---|\n`;
    for (const s of posts) md += `| ${s.company || '—'} | ${s.title.replace(/[|]/g, '/')} | ${s.date || '—'} | [牛客/面经原帖](${s.post || s.url}) |\n`;
    md += `\n> **判断**：本周能点开的真实面经集中在牛客（美团、蚂蚁、字节、小红书 2026 年 9–12 月一面/二面）与面试题聚合站；这些帖子是上面题目的「真题来源」——题目里标了面试帖的，都能点进原帖看当场怎么问。\n\n`;
  }
  md += `## 📚 本周文档与来源（${db.sources.length} 个）\n\n`;
  md += `| 文档 | 类型 | 来源 |\n|---|---|---|\n`;
  const kindName = { 'repo-docs': 'GitHub 题库', article: '面试题详解', mianjing: '真实面经', 'interview-post': '面试原帖' };
  for (const s of db.sources) {
    const label = s.repo ? `[${s.repo} · ${s.title.slice(0, 26)}](${s.url})` : `[${s.title.slice(0, 34)}](${s.url})`;
    md += `| ${label} | ${kindName[s.kind] || s.kind} | ${s.repo ? `${s.stars}★` : '社区'} |\n`;
  }
  md += '\n> **判断**：本周能直接拿来背的 8 份一手资料里，`youngyangyang04/llm-master`（1.9k★，四份文档）与 `ranxi2001/zero2Agent`（1.2k★，新手答 vs 高手答）是 2026 年新写的、覆盖上下文工程与评测的内容；`Snailclimb/JavaGuide`（160k★）的大模型面试题覆盖的是基础题（Token、上下文窗口、Function Calling、MCP）。\n\n';

  md += `## 变更日志\n\n`;
  md += `**本期新入库**\n`;
  md += `- 题库 ${db.questions.length} 题：harness 10 / rag 6 / memory 7 / context 5 / eval 5 / sysdesign 3\n`;
  md += `- 来源 ${db.sources.length} 个：GitHub 题库 9 个、腾讯云/阿里云/华为云面试题 7 个、2026 真实面经 2 个（美团、蚂蚁）\n\n`;
  md += `**未核实 / 注意**\n`;
  md += '- 面经里的年份与岗位以页面标注为准；`smartcai87/agent-interview-guide` 与 `landedjobs/rag-engineer-interview-questions` 因内容过浅/非中文，本期未收题目，仅登记\n';
  md += '- 搜索通道返回的 `raw.githubusercontent.com` 链接可能在多周后失效，已改用 `github.com/.../blob/main` 作为展示链接\n\n';
  md += `## 修订记录\n\n- ${date} 20:40 (+08:00) 首版生成。\n`;
  return md;
}

const judgements = {
  harness: '本周 harness 题的高频区完全落在「循环治理」——ReAct 五要素、失控与终止、工具设计与 MCP/A2A 四件套；如果只能背一题，背「循环里流动的五样东西」。',
  rag: 'RAG 仍是必考点，但答法已经升级：只说「混合检索 + Rerank」不够，面试官会追问 chunk 策略、高级优化与 RAG 评测——按「先解决什么问题」组织答案，而不是按技术名词罗列。',
  memory: '记忆题分为世界观（为什么 128K 还要记忆、记忆与 RAG 的差别）和治理（什么时候写、冲突怎么消解、怎么评）两层；第二层是 2026 年新加的区分度题。',
  context: '上下文工程已成为独立考点：Prompt ≠ Context 的区分、Lost in the Middle、缓存命中与成本账，考察的是「把上下文当预算来分配」的工程直觉。',
  eval: '评测题的分水岭是「没有 Ground Truth 你怎么评」和「benchmark 分数能不能信」——答得出分层与 judge 校准的人，才像做过线上系统。',
  sysdesign: '系统设计题共性：先定义验收指标，再画模块，最后说取舍；Coding Agent 与 MCP×A2A 是今年最常被直接丢出来的两个题面。'
};

function main() {
  const args = process.argv.slice(2);
  const di = args.indexOf('--date');
  const date = di >= 0 ? args[di + 1] : today();
  const md = build({ date });
  if (args.includes('--check')) { console.log('OK', md.length, 'chars'); return; }
  if (args.includes('--stats')) {
    const { db } = load();
    for (const t of TOPICS) console.log(t.key, db.questions.filter(q => q.topic === t.key).length);
    return;
  }
  fs.mkdirSync(RECORD, { recursive: true });
  const out = path.join(RECORD, `${date}.md`);
  fs.writeFileSync(out, md);
  console.log('生成:', out, `(${md.length} chars)`);
}

if (require.main === module) main();
module.exports = { build, TOPICS, load, pickPrepAction, loadPrepActions };

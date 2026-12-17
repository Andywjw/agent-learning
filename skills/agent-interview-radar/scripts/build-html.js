#!/usr/bin/env node
/**
 * Agent 面试雷达 · 日报 Markdown → 单文件 HTML（v1，沿用 agent-daily-radar v3 的 App Shell UI）
 *
 * - 桌面端：左侧轨道导航（主题/新题/进度）+ 顶部工具条 + 主阅读列，全宽铺满
 * - 手机端：侧栏收起为抽屉、条目单列
 * - 交互：阅读进度条、浅/深色切换（记住偏好）、⌘K 搜索题目、主题筛选、卡片「显示答案」、
 *   ✓ 已掌握（localStorage 记住）、分享、回到顶部
 * - 兼容：class="entry" / section.domain 与 agent-daily-radar 一致，旧校验脚本可用
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const RECORD = path.join(ROOT, 'record');

/* ---------------- Markdown 解析 ---------------- */

function parseFrontmatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return { meta, body: src.slice(m[0].length) };
}

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  return s;
}

function parseTable(lines) {
  const rows = lines.filter(l => /^\s*\|/.test(l));
  if (rows.length < 2) return null;
  const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const header = cells(rows[0]);
  const body = rows.slice(1).filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(cells);
  return { header, body };
}

/* 题目标题：### [问题](url) · L1 · 高频 · 12-17 */
function parseQuestion(heading, lines) {
  const m = heading.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+|#)\)\s*(.*)$/);
  if (!m) return null;
  const parts = m[3].split('·').map(x => x.trim()).filter(Boolean);
  const level = parts.find(x => /^L\d$/.test(x)) || 'L2';
  const hot = parts.includes('高频');
  const date = parts.find(x => /^\d{2}-\d{2}$/.test(x)) || '';
  const fields = { brief: '', points: '', pitfall: '', followup: '', source: '', docs: '' };
  for (const line of lines) {
    const fm = line.match(/^\*\*(一句话答|答题骨架|常见坑|追问|来源与真题|相关文档)\*\*[：:]\s*(.+)$/);
    if (!fm) continue;
    const k = fm[1];
    if (k === '一句话答') fields.brief = fm[2];
    else if (k === '答题骨架') fields.points = fm[2];
    else if (k === '常见坑') fields.pitfall = fm[2];
    else if (k === '追问') fields.followup = fm[2];
    else if (k === '来源与真题') fields.source = fm[2];
    else if (k === '相关文档') fields.docs = fm[2];
  }
  return { q: m[1], url: m[2], level, hot, date, fields };
}

function renderQuestion(it, idx, domain) {
  const f = it.fields;
  const qid = 'q-' + idx;
  let html = `<article class="entry entry-q level-${esc(it.level)}" id="${qid}" data-domain="${esc(domain)}" data-level="${esc(it.level)}" data-hot="${it.hot ? '1' : '0'}">\n`;
  html += `<div class="entry-head">`;
  html += `<div class="q-top"><span class="q-level">${esc(it.level)}</span>${it.hot ? '<span class="q-hot">高频</span>' : ''}<span class="q-date">${esc(it.date)}</span></div>`;
  html += `<a class="entry-repo q-title" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.q)}</a>`;
  html += `<div class="q-actions"><button class="q-toggle" type="button" data-qid="${qid}">显示答案</button><button class="q-master" type="button" data-qid="${qid}" title="标记已掌握">○ 未掌握</button></div>`;
  html += `</div>\n`;
  html += `<div class="q-answer" data-qid="${qid}">\n`;
  if (f.points) html += `<div class="q-skeleton"><span class="skeleton-label">答题骨架</span>${inline(f.points)}</div>\n`;
  if (f.brief) html += `<p class="entry-field"><span class="flabel">一句话答</span><span class="ftext">${inline(f.brief)}</span></p>\n`;
  if (f.pitfall) html += `<p class="entry-field pitfall"><span class="flabel">常见坑</span><span class="ftext">${inline(f.pitfall)}</span></p>\n`;
  if (f.followup) html += `<p class="entry-field"><span class="flabel">追问</span><span class="ftext">${inline(f.followup)}</span></p>\n`;
  if (f.source) html += `<p class="q-source">${inline(f.source)}</p>\n`;
  if (f.docs) html += `<p class="q-docs"><span class="flabel">相关文档</span><span class="ftext">${inline(f.docs)}</span></p>\n`;
  html += `</div>\n</article>\n`;
  return html;
}

function renderDomain(title, lines, idx) {
  // 标题形如「1. Agent 运行时与循环（Harness）（10 题）」：末尾 (N 题) 是计数，填入的是全角括号
  let core = title, count = '';
  const cm = title.match(/（\s*(\d+)\s*题）\s*$/);
  if (cm) { count = cm[1]; core = title.slice(0, cm.index).trim(); }
  const nm = core.match(/^(\d+)\.\s*(.+)$/);
  const num = nm ? nm[1] : '';
  const name = nm ? nm[2].trim() : core;
  const slug = 'd' + (num || '');

  let html = `<section class="domain" id="${slug}" data-domain="${esc(name)}">\n<header class="domain-head"><h2><span class="num">${esc(num)}</span><span class="dname">${esc(name)}</span>${count ? `<span class="count">${esc(count)} 题</span>` : ''}</h2></header>\n`;

  const blocks = [];
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^###\s+(.+)$/);
    if (h) { cur = { heading: h[1], lines: [] }; blocks.push(cur); }
    else if (cur) cur.lines.push(line);
  }
  const items = blocks.map(b => parseQuestion(b.heading, b.lines)).filter(Boolean);

  if (items.length) {
    html += '<div class="entry-grid">';
    for (const it of items) html += renderQuestion(it, idx.n++, name);
    html += '</div>';
  }

  for (const line of lines) {
    if (line.startsWith('>')) {
      const t = line.replace(/^>\s*/, '');
      const mm = t.match(/^\*\*判断\*\*[：:]\s*(.+)$/);
      html += mm ? `<blockquote class="verdict"><span class="tag">判断</span><span>${inline(mm[1])}</span></blockquote>\n` : `<blockquote>${inline(t)}</blockquote>\n`;
    }
  }
  return html + '</section>\n';
}

function renderMisc(title, lines) {
  const tbl = parseTable(lines);
  let html = `<section class="misc" data-domain="${esc(title)}">\n<header class="domain-head"><h2><span class="num">▦</span><span class="dname">${esc(title)}</span></h2></header>\n`;
  if (tbl) {
    html += '<div class="table-wrap"><table class="simple"><tbody>\n';
    for (const r of tbl.body) html += `<tr><td>${inline(r[0] || '')}</td><td>${inline(r[1] || '')}</td><td>${inline(r[2] || '')}</td></tr>\n`;
    html += '</tbody></table></div>\n';
  } else {
    for (const l of lines) {
      const li = l.match(/^\s*[-*]\s+(.+)$/);
      const grp = l.match(/^\*\*(.+?)\*\*\s*$/);
      if (grp) html += `<p class="grp">${inline(grp[1])}</p>\n`;
      else if (li) html += `<p class="logline">${inline(li[1])}</p>\n`;
    }
  }
  return html + '</section>\n';
}

function renderConclusions(items) {
  if (!items.length) return '';
  let html = '<section class="conclusions" id="d-concl" data-domain="本周结论">\n<header class="domain-head"><h2><span class="num">✦</span><span class="dname">本周结论</span><span class="count">' + items.length + ' 条</span></h2></header>\n<div class="concl-list">\n';
  items.forEach((it, i) => {
    let s = inline(it);
    s = s.replace(/^<strong>(.+?)<\/strong>/, '<span class="lead">$1</span>');
    html += `<div class="concl"><span class="concl-num">${String(i + 1).padStart(2, '0')}</span><p class="concl-text">${s}</p></div>\n`;
  });
  return html + '</div>\n</section>\n';
}

/* ---------------- 共享样式（沿用 agent-daily-radar v3 的 App Shell） ---------------- */
const SHARED_CSS = `
*,*::before,*::after{box-sizing:border-box;-webkit-text-size-adjust:100%}
:root{
  --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --bg:#05060b; --bg-elev:#0b0e1a; --card:#0e1322; --card-2:#121a2e; --line: rgba(255,255,255,.075);
  --line-strong: rgba(255,255,255,.16);
  --text:#eef1fb; --text-2:#b9c2d9; --muted:#7e8aa6; --dim:#5a6581;
  --accent:#7c9bff; --accent-2:#b388ff;
  --hot:#ff6b81; --warn:#f5b942; --ok:#34d399; --cyan:#22d3ee;
  --grad: linear-gradient(135deg,#7c9bff,#b388ff 55%,#ff6b9d);
  --grad-2: linear-gradient(135deg,#22d3ee,#34d399);
  --ring: 0 0 0 1px rgba(255,255,255,.06), 0 20px 50px -20px rgba(0,0,0,.7);
  --read: 0;
  color-scheme: dark;
}
html[data-theme="light"]{
  --bg:#f3f5fb; --bg-elev:#ffffff; --card:#ffffff; --card-2:#f6f8ff; --line: rgba(16,24,48,.08);
  --line-strong: rgba(16,24,48,.16);
  --text:#0f1730; --text-2:#33405f; --muted:#5d6a88; --dim:#8490ab;
  --accent:#3b5bfd; --accent-2:#7b5cff;
  --hot:#e0455f; --warn:#b7791f; --ok:#0f9d6e; --cyan:#0891b2;
  --ring: 0 0 0 1px rgba(16,24,48,.06), 0 18px 40px -22px rgba(16,24,48,.35);
  color-scheme: light;
}
html{scroll-behavior:smooth;scroll-padding-top:72px}
html,body{margin:0;padding:0}
body{background:var(--bg); color:var(--text); font-family:var(--font); line-height:1.66; -webkit-font-smoothing:antialiased; min-height:100vh; overflow-x:hidden; font-size:15px}
body::before{content:""; position:fixed; inset:0; z-index:-1; pointer-events:none;
  background: radial-gradient(1100px 520px at 8% -8%, rgba(124,155,255,.18), transparent 60%), radial-gradient(900px 500px at 100% 0%, rgba(179,136,255,.13), transparent 55%), radial-gradient(700px 600px at 50% 110%, rgba(34,211,238,.08), transparent 60%)}
html[data-theme="light"] body::before{opacity:.55}
a{color:var(--accent);text-decoration:none;border-bottom:1px solid rgba(124,155,255,.35)}
a:hover{border-bottom-color:var(--accent)}
code{background:var(--card-2);padding:1px 6px;border-radius:6px;font-size:.88em;font-family:var(--mono);border:1px solid var(--line)}

.progress{position:fixed;top:0;left:0;right:0;height:2px;z-index:60;background:transparent;pointer-events:none}
.progress i{display:block;height:100%;width:calc(var(--read) * 100%);background:var(--grad);box-shadow:0 0 12px rgba(124,155,255,.7);transition:width .08s linear}

.app{display:grid;grid-template-columns:236px minmax(0,1fr);max-width:none;margin:0;min-height:100vh}
.side{position:sticky;top:0;height:100vh;padding:22px 16px 18px;display:flex;flex-direction:column;gap:18px;border-right:1px solid var(--line);background:linear-gradient(180deg,rgba(10,14,26,.7),rgba(10,14,26,.35));backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);z-index:40}
html[data-theme="light"] .side{background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.6))}
.brand{display:flex;align-items:center;gap:10px;padding:2px 6px}
.brand-mark{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--grad);color:#fff;font-weight:800;font-size:12px;letter-spacing:-.5px;box-shadow:0 8px 24px -8px rgba(124,155,255,.8)}
.brand-text{display:flex;flex-direction:column;line-height:1.15}
.brand-text b{font-size:14.5px;letter-spacing:-.2px}
.brand-text small{font-size:10.5px;color:var(--dim);margin-top:2px}
.side-date{display:flex;align-items:baseline;gap:8px;padding:0 6px;color:var(--muted);font-size:11.5px}
.side-date b{color:var(--text);font-size:20px;letter-spacing:-.4px;font-variant-numeric:tabular-nums}
.side-nav{display:flex;flex-direction:column;gap:2px;margin-top:4px;overflow:auto;padding-right:2px}
.side-nav::-webkit-scrollbar{width:0}
.nav-item{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:9px;color:var(--muted);font-size:12.5px;border:1px solid transparent;transition:all .15s ease}
.nav-item:hover{color:var(--text);background:rgba(255,255,255,.035)}
.nav-item.active{color:var(--text);background:var(--card-2);border-color:var(--line-strong)}
.nav-item .nd{width:20px;height:20px;border-radius:6px;display:grid;place-items:center;background:rgba(124,155,255,.14);color:var(--accent);font-size:10px;font-weight:700;flex:0 0 auto}
.nav-item.active .nd{background:var(--grad);color:#fff}
.nav-item .ncount{margin-left:auto;font-size:10.5px;color:var(--dim);font-variant-numeric:tabular-nums}
.nav-item .ncount.done{color:var(--ok)}
.side-foot{margin-top:auto;padding:10px 6px 0;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:8px;font-size:11px;color:var(--dim)}
.side-foot .theme-btn{align-self:flex-start}
.side-stats{padding:10px 8px;background:var(--card);border:1px solid var(--line);border-radius:11px;font-size:11px;color:var(--muted);display:flex;flex-direction:column;gap:6px}
.side-stats b{color:var(--text);font-variant-numeric:tabular-nums}
.side-stats .bar{height:5px;border-radius:99px;background:var(--card-2);overflow:hidden}
.side-stats .bar i{display:block;height:100%;background:var(--grad-2);width:0}

.main{min-width:0;padding:22px clamp(14px,2vw,28px) 90px}
.topbar{display:flex;align-items:center;gap:10px;margin-bottom:26px;flex-wrap:wrap}
.topbar .title{display:flex;align-items:center;gap:10px;min-width:0}
.topbar h1{margin:0;font-size:clamp(20px,2vw,26px);font-weight:750;letter-spacing:-.5px;white-space:nowrap}
.topbar .title small{color:var(--muted);font-size:12px;margin-left:4px}
.tools{margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.icon-btn{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--text-2);font-size:12px;font-family:inherit;cursor:pointer;transition:all .15s ease}
.icon-btn:hover{color:var(--text);border-color:var(--line-strong);background:var(--card-2)}
.icon-btn kbd{font-family:var(--mono);font-size:10px;border:1px solid var(--line);border-radius:5px;padding:1px 5px;color:var(--dim)}
.search-open{min-width:180px}

.hero{margin-bottom:26px;position:relative;overflow:hidden;border-radius:18px;background:var(--card);border:1px solid var(--line);padding:0 0 18px;box-shadow:var(--ring)}
.hero-top{position:relative;display:flex;gap:18px;align-items:flex-end;padding:22px 22px 16px;min-height:132px;color:#fff;background:radial-gradient(120% 120% at 0% 0%,#7c9bff 0%,#6d5bd0 38%,#3b2f7a 72%,#1a1740 100%)}
.hero-top::after{content:"";position:absolute;right:-40px;top:-70px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(255,107,157,.55),transparent 65%);filter:blur(10px)}
.hero-date{font-size:44px;font-weight:800;letter-spacing:-2px;line-height:.95;font-variant-numeric:tabular-nums;position:relative;z-index:1}
.hero-date small{display:block;font-size:11px;font-weight:600;letter-spacing:.5px;opacity:.75;margin-top:4px;text-transform:uppercase}
.hero-sum{position:relative;z-index:1;font-size:12px;line-height:1.6;max-width:560px;opacity:.92}
.hero-sum b{color:#fff}
.hero-body{padding:16px 22px 0}
.hero-text{font-size:12px;color:var(--muted);margin:0 0 2px}
.hero-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.stat{background:var(--card-2);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.stat b{display:block;font-size:19px;font-weight:750;letter-spacing:-.3px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;line-height:1.2}
.stat span{font-size:10.5px;color:var(--dim)}
.hero-badges{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.hbadge{font-size:10.5px;padding:3px 8px;border-radius:6px;background:rgba(124,155,255,.12);color:var(--accent);border:1px solid rgba(124,155,255,.22)}
.hbadge.ok{background:rgba(52,211,153,.12);color:var(--ok);border-color:rgba(52,211,153,.25)}

.filterbar{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 22px;padding:10px 14px;background:var(--card);border:1px solid var(--line);border-radius:14px;align-items:center;color:var(--muted);font-size:12px}
.filterbar .fl{font-size:10.5px;color:var(--dim);margin-right:2px}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;padding:5px 11px;border-radius:99px;border:1px solid var(--line);background:transparent;color:var(--text-2);cursor:pointer;font-family:inherit;transition:all .15s ease}
.chip:hover{color:var(--text);border-color:var(--line-strong)}
.chip.on{background:var(--grad);border-color:transparent;color:#fff;font-weight:600}
.filterbar .result{margin-left:auto;font-size:11px;color:var(--dim)}

section{margin-bottom:34px;scroll-margin-top:78px}
.domain-head{display:flex;align-items:center;gap:10px;margin:0 0 14px}
.domain-head h2{display:flex;align-items:center;gap:10px;margin:0;font-size:16px;font-weight:750;letter-spacing:-.3px;padding:0 0 10px;border-bottom:1px solid var(--line);width:100%;flex-wrap:wrap}
.domain-head h2 .num{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:8px;background:var(--grad);color:#fff;font-size:11px;font-weight:750;flex:0 0 auto}
.domain-head h2 .dname{color:var(--text)}
.domain-head h2 .count{margin-left:auto;font-size:11px;font-weight:550;color:var(--muted);background:var(--card-2);border:1px solid var(--line);padding:2px 9px;border-radius:99px}

.entry{position:relative;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px 12px;margin-bottom:10px;box-shadow:var(--ring);transition:border-color .18s ease;overflow:hidden}
.entry::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--grad);opacity:0;transition:opacity .18s ease}
.entry:hover::before{opacity:1}
.entry:hover{border-color:var(--line-strong)}
.entry-head{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
.entry-repo{display:inline-block;font-size:15.5px;font-weight:700;letter-spacing:-.2px;line-height:1.4;color:var(--text);border-bottom:1px solid transparent;word-break:break-word;width:fit-content;max-width:100%}
.entry-repo:hover{color:var(--accent);border-bottom-color:rgba(124,155,255,.4)}
.entry-meta{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.entry-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 16px;align-items:start}
.entry-field{display:flex;gap:10px;margin:0;font-size:13px;line-height:1.72;color:var(--muted);grid-column:span 1}
.entry-field.usecase,.entry-field.potential{grid-column:1/-1}
.entry-fields > .entry-field:only-child{grid-column:1/-1}
.flabel{flex:0 0 auto;align-self:flex-start;font-size:10px;font-weight:700;color:var(--accent);background:rgba(124,155,255,.10);border:1px solid rgba(124,155,255,.22);padding:2px 7px;border-radius:6px;line-height:1.5;white-space:nowrap;margin-top:1px}
.ftext{min-width:0}

/* 面试题卡 */
.entry-q{border-radius:16px;padding:18px 18px 14px}
.entry-q .entry-head{gap:10px;margin-bottom:14px}
.q-top{display:flex;align-items:center;gap:7px}
.q-level{font-family:var(--mono);font-size:10.5px;font-weight:700;color:var(--accent);background:rgba(124,155,255,.12);border:1px solid rgba(124,155,255,.28);padding:1px 7px;border-radius:6px}
.q-hot{font-size:10.5px;font-weight:700;color:#fff;background:linear-gradient(135deg,#ff6b81,#f43f5e);padding:1px 7px;border-radius:6px}
.q-date{margin-left:auto;font-size:11px;color:var(--dim);font-variant-numeric:tabular-nums}
.q-title{font-size:16px;font-weight:700;line-height:1.5;letter-spacing:-.2px}
.q-actions{display:flex;gap:7px;flex-wrap:wrap}
.q-toggle,.q-master{font-size:11px;font-family:inherit;border:1px solid var(--line);background:var(--card-2);color:var(--text-2);border-radius:8px;padding:4px 11px;cursor:pointer;transition:all .15s ease}
.q-toggle:hover,.q-master:hover{color:var(--text);border-color:var(--line-strong)}
.q-toggle{color:var(--accent);border-color:rgba(124,155,255,.3);background:rgba(124,155,255,.08);font-weight:600}
.q-master.mastered{color:var(--ok);border-color:rgba(52,211,153,.35);background:rgba(52,211,153,.12);font-weight:600}
.entry-q.mastered{opacity:.72}
.entry-q.mastered::before{opacity:1;background:var(--grad-2)}
.q-answer[hidden]{display:none}
.q-skeleton{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.72;color:var(--text-2);background:rgba(245,185,66,.06);border-left:3px solid rgba(245,185,66,.55);border-radius:0 10px 10px 0;padding:10px 12px;margin-bottom:8px}
.skeleton-label{flex:0 0 auto;font-size:10px;font-weight:700;color:var(--warn);background:rgba(245,185,66,.12);border:1px solid rgba(245,185,66,.3);padding:2px 7px;border-radius:6px;margin-top:1px}
.q-source{font-size:11.5px;color:var(--dim);margin:8px 0 0;line-height:1.6}
.q-docs{display:flex;gap:10px;margin:8px 0 0;font-size:11.5px;color:var(--muted)}
.q-docs .flabel{color:var(--cyan);background:rgba(34,211,238,.09);border-color:rgba(34,211,238,.22)}
.entry-field.pitfall .flabel{color:var(--hot);background:rgba(255,107,129,.10);border-color:rgba(255,107,129,.28)}

blockquote{margin:14px 0 0;padding:12px 15px;font-size:12.5px;line-height:1.72;color:var(--text-2);background:linear-gradient(90deg,rgba(124,155,255,.10),rgba(124,155,255,.03));border-left:3px solid var(--accent);border-radius:0 12px 12px 0;display:flex;gap:9px;align-items:flex-start}
blockquote .tag{flex:0 0 auto;display:inline-block;font-size:10px;font-weight:700;color:#fff;background:var(--grad);padding:2px 7px;border-radius:6px;margin-top:2px}
.concl-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;align-items:stretch}
.concl{display:flex;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:15px 16px;box-shadow:var(--ring);height:100%}
.concl-num{flex:0 0 auto;font-family:var(--mono);font-size:11px;font-weight:700;color:var(--accent);background:rgba(124,155,255,.1);border:1px solid rgba(124,155,255,.22);border-radius:7px;padding:3px 7px;height:fit-content;margin-top:2px}
.concl-text{margin:0;font-size:13.5px;line-height:1.75;color:var(--text-2);min-width:0;overflow-wrap:anywhere}
.concl-text .lead{color:var(--text);font-weight:700}

.entry-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(560px,1fr));gap:12px;align-items:start}
.entry-grid > .entry{margin-bottom:0}

.misc h2{font-size:14px}
.table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:14px;background:var(--card);box-shadow:var(--ring)}
table{width:100%;border-collapse:collapse;font-size:12.5px}
thead th{position:sticky;top:0;background:var(--card-2);color:var(--muted);font-weight:600;font-size:11px;text-align:left;padding:9px 12px;border-bottom:1px solid var(--line)}
tbody td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top;color:var(--text-2)}
tbody tr:last-child td{border-bottom:0}
.grp{font-size:12px;font-weight:650;color:var(--accent);margin:16px 0 6px}
.logline{font-size:12px;color:var(--muted);margin:4px 0;padding-left:14px;position:relative;line-height:1.65}
.logline::before{content:"";position:absolute;left:3px;top:.62em;width:4px;height:4px;border-radius:50%;background:var(--accent)}
footer{max-width:1440px;margin:0 auto;padding:26px 36px 46px;font-size:11px;color:var(--dim);text-align:center;line-height:1.9}

.to-top{position:fixed;right:22px;bottom:22px;width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--text-2);display:grid;place-items:center;cursor:pointer;opacity:0;transform:translateY(10px);pointer-events:none;transition:all .2s ease;z-index:50;font-size:16px;box-shadow:0 8px 28px -8px rgba(0,0,0,.6)}
.to-top.show{opacity:1;transform:none;pointer-events:auto}
.to-top:hover{color:var(--text);border-color:var(--line-strong)}

.cmdk{position:fixed;inset:0;z-index:80;background:rgba(4,6,12,.62);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:none;padding:12vh 16px 0;justify-content:center;align-items:flex-start}
.cmdk.open{display:flex}
.cmdk-panel{width:min(620px,100%);background:var(--bg-elev);border:1px solid var(--line-strong);border-radius:16px;box-shadow:0 30px 80px -20px rgba(0,0,0,.8);overflow:hidden}
.cmdk-input{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}
.cmdk-input input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:var(--text);font-size:14px;font-family:inherit}
.cmdk-input kbd{font-family:var(--mono);font-size:10px;border:1px solid var(--line);border-radius:5px;padding:1px 6px;color:var(--dim)}
.cmdk-list{max-height:52vh;overflow:auto;padding:6px}
.cmdk-item{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;cursor:pointer;font-size:12.5px;color:var(--text-2)}
.cmdk-item:hover,.cmdk-item.on{background:var(--card-2);color:var(--text)}
.cmdk-item .ci-kind{font-size:10px;color:var(--dim);margin-left:auto;flex:0 0 auto}
.cmdk-empty{padding:22px;text-align:center;color:var(--dim);font-size:12px}

@media (max-width:1080px){
  .app{grid-template-columns:1fr}
  .entry-grid{grid-template-columns:1fr}
  .side{position:fixed;left:0;top:0;bottom:0;width:264px;transform:translateX(-102%);transition:transform .22s ease;height:100vh;box-shadow:24px 0 60px -20px rgba(0,0,0,.6)}
  body.nav-open .side{transform:none}
  body.nav-open::after{content:"";position:fixed;inset:0;background:rgba(4,6,12,.55);z-index:35}
  .menu-btn{display:inline-flex!important}
  .main{padding:18px 14px 90px}
  footer{padding:24px 18px 40px}
}
@media (max-width:640px){
  body{font-size:14.5px}
  .main{padding:12px 10px 100px}
  .entry{padding:15px 14px 12px;border-radius:14px}
  .entry-fields{grid-template-columns:1fr}
  .concl-list{grid-template-columns:1fr}
  .entry-field{flex-direction:column;gap:5px}
  .hero-top{min-height:0;padding:16px 14px 12px;gap:12px}
  .hero-date{font-size:32px;letter-spacing:-1px}
  .hero-body{padding:14px 14px 0}
  .hero{padding-bottom:14px}
  .hero-stats{grid-template-columns:repeat(3,1fr)}
  .stat{padding:8px 9px}
  .stat b{font-size:16px}
  .topbar{gap:8px;margin-bottom:18px}
  .topbar h1{font-size:19px}
  .tools{gap:6px;margin-left:0;width:100%}
  .icon-btn{padding:0 10px;height:32px}
  .table-wrap{overflow:visible;border:0;background:none}
  table{display:block}
  thead{display:none}
  tbody{display:block}
  tbody tr{display:block;background:var(--card);border:1px solid var(--line);border-radius:13px;padding:12px 13px;margin-bottom:9px}
  tbody td{display:block;border:0;padding:0}
  .to-top{right:14px;bottom:70px}
}
`;

const ICONS = {
  share: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
  theme: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  search: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  menu: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  top: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>',
};

const BASE_JS = `
(function(){
  var doc = document.documentElement, body = document.body;
  try { var t = localStorage.getItem('interview-theme'); if (t) doc.setAttribute('data-theme', t); } catch(e){}
  function toggleTheme(){
    var cur = doc.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    doc.setAttribute('data-theme', cur);
    try { localStorage.setItem('interview-theme', cur); } catch(e){}
  }
  var topBtn = document.getElementById('toTop');
  function onScroll(){
    var h = doc.scrollHeight - window.innerHeight;
    doc.style.setProperty('--read', h > 0 ? Math.min(1, window.scrollY / h) : 0);
    if (topBtn) topBtn.classList.toggle('show', window.scrollY > 480);
  }
  window.addEventListener('scroll', onScroll, {passive:true});
  if (topBtn) topBtn.addEventListener('click', function(){ window.scrollTo({top:0, behavior:'smooth'}); });
  document.querySelectorAll('.theme-btn').forEach(function(b){ b.addEventListener('click', toggleTheme); });
  document.querySelectorAll('.share-btn').forEach(function(b){ b.addEventListener('click', function(){
    var url = location.href;
    if (navigator.share) { navigator.share({title: document.title, url: url}).catch(function(){}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function(){
      var sp = b.querySelector('.so-text'); if (sp) sp.textContent = '已复制';
      setTimeout(function(){ var s2 = b.querySelector('.so-text'); if (s2) s2.textContent = '分享'; }, 1200);
    });
  }); });
  var menuBtn = document.getElementById('menuBtn');
  if (menuBtn) menuBtn.addEventListener('click', function(){ body.classList.toggle('nav-open'); });
  document.querySelectorAll('.side-nav a').forEach(function(a){ a.addEventListener('click', function(){ body.classList.remove('nav-open'); }); });

  // 锚点高亮
  var links = Array.prototype.slice.call(document.querySelectorAll('.side-nav .nav-item'));
  if ('IntersectionObserver' in window && links.length) {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.isIntersecting) return;
        var id = en.target.id;
        links.forEach(function(a){ a.classList.toggle('active', a.getAttribute('href') === '#' + id); });
      });
    }, {rootMargin:'-15% 0px -70% 0px', threshold:0.01});
    document.querySelectorAll('section.domain, section.conclusions').forEach(function(s){ io.observe(s); });
  }

  // 显示答案 / 标记已掌握
  var MASTER_KEY = 'interview-mastered';
  var mastered = {};
  try { mastered = JSON.parse(localStorage.getItem(MASTER_KEY) || '{}') || {}; } catch(e){}
  function saveMastered(){ try { localStorage.setItem(MASTER_KEY, JSON.stringify(mastered)); } catch(e){} }
  function refreshMaster(){
    var total = 0, done = 0;
    document.querySelectorAll('article.entry-q').forEach(function(en){
      total++;
      var id = en.id;
      var btn = en.querySelector('.q-master');
      if (mastered[id]) { done++; en.classList.add('mastered'); if (btn) btn.textContent = '✓ 已掌握'; if (btn) btn.classList.add('mastered'); }
      else { en.classList.remove('mastered'); if (btn) btn.textContent = '○ 未掌握'; if (btn) btn.classList.remove('mastered'); }
    });
    var bar = document.getElementById('progressBar'), pct = document.getElementById('progressPct'), navDone = document.getElementById('navDone');
    var p = total ? Math.round(done / total * 100) : 0;
    if (bar) bar.style.width = p + '%';
    if (pct) pct.textContent = p + '%';
    if (navDone) navDone.textContent = done + '/' + total;
    document.querySelectorAll('section.domain').forEach(function(sec){
      var tot = sec.querySelectorAll('article.entry-q').length, d = sec.querySelectorAll('article.entry-q.mastered').length;
      var nav = document.querySelector('.side-nav a[href="#' + sec.id + '"] .ncount');
      if (nav && tot) { nav.textContent = d + '/' + tot; nav.classList.toggle('done', d === tot); }
    });
  }
  document.querySelectorAll('.q-toggle').forEach(function(btn){
    btn.addEventListener('click', function(){
      var ans = document.querySelector('.q-answer[data-qid="' + btn.getAttribute('data-qid') + '"]');
      if (!ans) return;
      var show = ans.hasAttribute('hidden');
      if (show) ans.removeAttribute('hidden'); else ans.setAttribute('hidden', '');
      btn.textContent = show ? '隐藏答案' : '显示答案';
    });
  });
  document.querySelectorAll('.q-master').forEach(function(btn){
    btn.addEventListener('click', function(){
      var id = btn.getAttribute('data-qid');
      mastered[id] = !mastered[id];
      saveMastered();
      refreshMaster();
    });
  });
  // 默认：全部显示答案（复习场景）；用户点了隐藏就记住本次状态
  refreshMaster();

  // 过滤：主题 / 难度 / 高频
  var chips = document.querySelectorAll('.filterbar .chip');
  var allQ = Array.prototype.slice.call(document.querySelectorAll('article.entry-q'));
  function applyFilter(){
    var stage = (document.querySelector('.filterbar .chip.on[data-domain]') || {}).getAttribute ? (document.querySelector('.filterbar .chip.on[data-domain]') || {}).getAttribute('data-domain') : '';
    var st = document.querySelector('.filterbar .chip.on[data-stage]');
    var lv = document.querySelector('.filterbar .chip.on[data-level]');
    var stageV = st ? st.getAttribute('data-stage') : 'all';
    var levelV = lv ? lv.getAttribute('data-level') : 'all';
    var domainV = document.querySelector('.filterbar .chip.on[data-domain]') ? document.querySelector('.filterbar .chip.on[data-domain]').getAttribute('data-domain') : 'all';
    var shown = 0;
    allQ.forEach(function(en){
      var ok = true;
      if (stageV !== 'all' && en.getAttribute('data-stage') !== stageV) ok = false;
      if (levelV !== 'all' && en.getAttribute('data-level') !== levelV) ok = false;
      if (domainV !== 'all' && en.getAttribute('data-domain') !== domainV) ok = false;
      en.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    var res = document.getElementById('filterResult');
    if (res) res.textContent = shown + ' / ' + allQ.length + ' 题';
  }
  chips.forEach(function(c){ c.addEventListener('click', function(){
    // 同组互斥
    var group = Object.keys(c.dataset)[0];
    document.querySelectorAll('.filterbar .chip[data-' + group + ']').forEach(function(x){ x.classList.remove('on'); });
    c.classList.add('on');
    applyFilter();
  }); });

  // ⌘K
  var cmdk = document.getElementById('cmdk');
  var pool = [];
  allQ.forEach(function(en){
    var a = en.querySelector('.q-title');
    if (a) pool.push({label: a.textContent, url: a.getAttribute('href'), el: en});
  });
  function openCmdk(){ if (!cmdk) return; cmdk.classList.add('open'); var inp = cmdk.querySelector('input'); inp.value=''; renderCmdk(''); inp.focus(); }
  function closeCmdk(){ if (cmdk) cmdk.classList.remove('open'); }
  function renderCmdk(q){
    var list = cmdk.querySelector('.cmdk-list'); q = (q || '').toLowerCase();
    var hits = pool.filter(function(x){ return !q || x.label.toLowerCase().indexOf(q) >= 0; }).slice(0, 12);
    if (!hits.length) { list.innerHTML = '<div class="cmdk-empty">没有匹配题目</div>'; return; }
    list.innerHTML = hits.map(function(x, i){
      return '<div class="cmdk-item' + (i === 0 ? ' on' : '') + '" data-i="' + pool.indexOf(x) + '"><span>' + x.label.replace(/</g,'&lt;') + '</span><span class="ci-kind">题目</span></div>';
    }).join('');
    list.querySelectorAll('.cmdk-item').forEach(function(el){
      el.addEventListener('click', function(){
        var it = pool[Number(el.getAttribute('data-i'))]; closeCmdk();
        var ans = it.el.querySelector('.q-answer'); if (ans) ans.removeAttribute('hidden');
        it.el.scrollIntoView({behavior:'smooth', block:'center'});
        it.el.classList.add('flash'); setTimeout(function(){ it.el.classList.remove('flash'); }, 1200);
      });
    });
  }
  document.querySelectorAll('.search-open').forEach(function(b){ b.addEventListener('click', openCmdk); });
  if (cmdk) {
    var inp = cmdk.querySelector('input');
    inp.addEventListener('input', function(){ renderCmdk(inp.value); });
    cmdk.addEventListener('click', function(e){ if (e.target === cmdk) closeCmdk(); });
    inp.addEventListener('keydown', function(e){ if (e.key === 'Enter') { var f = cmdk.querySelector('.cmdk-item'); if (f) f.click(); } });
  }
  window.addEventListener('keydown', function(e){
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); cmdk && cmdk.classList.contains('open') ? closeCmdk() : openCmdk(); }
    if (e.key === 'Escape') closeCmdk();
  });
  onScroll();
})();
`;

/** 解析一份日报 */
function parseReport(markdown, filename) {
  const { meta, body } = parseFrontmatter(markdown);
  const date = meta.date || (filename || '').replace(/\.md$/, '');
  const generated = meta.generated_at || '';

  const parts = body.split(/^## /m);
  const intro = parts.shift() || '';
  let h1 = '';
  const hm = intro.match(/^#\s+(.+)$/m);
  if (hm) h1 = hm[1].trim();
  const introQuotes = intro.split('\n').filter(l => l.startsWith('>')).map(l => l.replace(/^>\s*/, ''));

  const sections = parts.map(p => {
    const i = p.indexOf('\n');
    return { title: (i < 0 ? p : p.slice(0, i)).trim(), lines: (i < 0 ? '' : p.slice(i + 1)).split('\n') };
  });

  const idx = { n: 0 };
  let main = '', nQ = 0, nHot = 0;
  const nav = [];
  for (const s of sections) {
    if (/^本周结论/.test(s.title)) {
      const items = s.lines.map(l => (l.match(/^\s*(?:\d+\.|[-*])\s+(.+)$/) || [])[1]).filter(Boolean);
      main += renderConclusions(items);
      nav.push({ id: 'd-concl', label: '本周结论', num: '✦', count: '' });
    } else if (/^\d+\./.test(s.title)) {
      main += renderDomain(s.title, s.lines, idx);
      let core = s.title, cnt = '';
      const cm2 = s.title.match(/（\s*(\d+)\s*题）\s*$/);
      if (cm2) { cnt = cm2[1]; core = s.title.slice(0, cm2.index).trim(); }
      const nm2 = core.match(/^(\d+)\.\s*(.+)$/);
      nav.push({ id: 'd' + (nm2 ? nm2[1] : ''), label: (nm2 ? nm2[2] : core).trim(), num: nm2 ? nm2[1] : '', count: cnt });
      nQ += s.lines.filter(l => /^###\s+/.test(l)).length;
      nHot += s.lines.filter(l => /^###\s+.*高频/.test(l)).length;
    } else {
      main += renderMisc(s.title, s.lines);
    }
  }

  const conclRe = /<section class="conclusions"[\s\S]*?<\/section>/;
  const cm = main.match(conclRe);
  const conclHtml = cm ? cm[0] : '';
  const restHtml = cm ? main.replace(cm[0], '') : main;
  return { date, generated, h1, introQuotes, bodyHtml: main, bodyRest: restHtml, conclHtml, bodyFull: body, nav, nQ, nHot };
}

function render(markdown, filename) {
  const { date, generated, h1, introQuotes, bodyRest, conclHtml, bodyFull, nav, nQ, nHot } = parseReport(markdown, filename);
  const title = h1 || `Agent 面试雷达 · ${date}`;
  const gen = generated ? generated.replace('T', ' ').replace(/\+.*/, '') : '';
  const introHtml = introQuotes.map(q => `<div class="hero-text">${inline(q)}</div>`).join('');

  const navOrder = [...nav.filter(n => /结论/.test(n.label)), ...nav.filter(n => !/结论/.test(n.label))];
  const navHtml = navOrder.map(n => `<a class="nav-item" href="#${esc(n.id)}"><span class="nd">${esc(n.num || '')}</span><span>${esc(n.label)}</span>${n.count ? `<span class="ncount">${esc(n.count)}</span>` : ''}</a>`).join('');

  const domainChips = nav.filter(n => /^d\d+$/.test(n.id)).map(n => `<button class="chip" type="button" data-domain="${esc(n.label)}">${esc(n.label)}</button>`).join('');

  const heroHtml = `
    <div class="hero">
      <div class="hero-top">
        <div class="hero-date">${esc(date.slice(5))}<small>${esc(date.slice(0, 4))} · AGENT 面试雷达</small></div>
        <div class="hero-sum"><b>今日速览</b><br>全网抓取 Agent 工程师面试题 · 六主题 · 每题配参考答与出处文档</div>
      </div>
      <div class="hero-body">
        ${introHtml}
        <div class="hero-stats">
          <div class="stat"><b>${nQ}</b><span>道面试题</span></div>
          <div class="stat"><b>${nHot}</b><span>道高频</span></div>
          <div class="stat"><b>6</b><span>个主题</span></div>
        </div>
        <div class="hero-badges">
          <span class="hbadge">${esc(date)}</span>
          <span class="hbadge ok">每题含参考答案 + 追问 + 来源文档</span>
        </div>
      </div>
    </div>
    <div class="filterbar">
      <span class="fl">难度</span>
      <button class="chip on" type="button" data-level="all">全部</button>
      <button class="chip" type="button" data-level="L1">L1 基础</button>
      <button class="chip" type="button" data-level="L2">L2 进阶</button>
      <button class="chip" type="button" data-level="L3">L3 深入</button>
      <span class="result" id="filterResult"></span>
    </div>
    <div class="filterbar" style="margin-top:-12px">
      <span class="fl">主题</span>
      <button class="chip on" type="button" data-domain="all">全部</button>
      ${domainChips}
    </div>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#05060b">
<title>${esc(title)}</title>
<style>
${SHARED_CSS}
</style>
</head>
<body>
<div class="progress"><i></i></div>
<div class="app">
  <aside class="side">
    <div class="brand"><span class="brand-mark">AI</span><span class="brand-text"><b>Agent 面试雷达</b><small>全网 Agent 工程师面试题</small></span></div>
    <div class="side-date"><b>${esc(date.slice(5))}</b><span>${esc(date.slice(0, 4))} · ${nQ} 题</span></div>
    <nav class="side-nav">${navHtml}</nav>
    <div class="side-stats">
      <div>学习进度 <b id="progressPct">0%</b>　<span id="navDone">0/${nQ}</span></div>
      <div class="bar"><i id="progressBar"></i></div>
    </div>
    <div class="side-foot">
      <span>${esc(gen || '')}</span>
      <button class="icon-btn theme-btn" type="button">${ICONS.theme}<span>切换主题</span></button>
    </div>
  </aside>
  <main class="main">
    <div class="topbar">
      <button class="icon-btn menu-btn" id="menuBtn" type="button" style="display:none">${ICONS.menu}<span>目录</span></button>
      <div class="title"><h1>${esc(title)}</h1></div>
      <div class="tools">
        <button class="icon-btn search-open" type="button">${ICONS.search}<span class="so-text">搜题</span><kbd>⌘K</kbd></button>
        <button class="icon-btn share-btn" type="button">${ICONS.share}<span class="so-text">分享</span></button>
        <button class="icon-btn theme-btn" type="button">${ICONS.theme}<span>主题</span></button>
      </div>
    </div>
    ${heroHtml}
    ${conclHtml}
    ${bodyRest}
  </main>
</div>
<footer>
  agent-interview-radar · 题目与答案均来自公开源码/技术社区，已标注来源<br>
  本页为离线单文件，断网可读；点击题目或文档链接需要联网
</footer>
<button class="to-top" id="toTop" type="button" aria-label="回到顶部">${ICONS.top}</button>
<div class="cmdk" id="cmdk" role="dialog" aria-modal="true">
  <div class="cmdk-panel">
    <div class="cmdk-input"><span>${ICONS.search}</span><input placeholder="搜索题目…（Enter 跳转）" autocomplete="off"><kbd>Esc</kbd></div>
    <div class="cmdk-list"></div>
  </div>
</div>
<script>${BASE_JS}</script>
</body>
</html>
`;
}

/* ---------------- 索引页 ---------------- */
function renderIndex(reports) {
  const list = reports.filter(r => r.html);
  if (!list.length) {
    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent 面试雷达</title></head><body style="font-family:-apple-system,sans-serif;padding:40px 20px;color:#8b9ab8"><p>还没有日报内容。</p></body></html>`;
  }
  const latest = list[0];
  const nav = list.map((r, i) => `<a class="navlink${i === 0 ? ' latest' : ''}" href="#d-${esc(r.date)}">${esc(r.date.slice(5))}</a>`).join('');
  const sideList = list.map((r, i) => `<a class="nav-item issue-link" href="#d-${esc(r.date)}" data-custom="1" data-issue="${esc(r.date)}"><span class="nd">${i === 0 ? '✦' : '·'}</span><span>${esc(r.date.slice(5))}</span><span class="ncount">${i === 0 ? '最新' : ''}</span></a>`).join('');
  const issues = list.map((r, i) => `
<article class="issue${i === 0 ? ' is-latest' : ''}" id="d-${esc(r.date)}">
  <div class="issue-head">
    <span class="badge-date">${esc(r.date)}</span>
    ${i === 0 ? '<span class="badge-latest">最新</span>' : ''}
    ${r.generated ? `<span class="issue-meta">生成于 ${esc(r.generated.replace('T', ' ').replace(/\+.*/, ''))}</span>` : ''}
  </div>
  <div class="issue-body">${r.html}</div>
</article>`).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#05060b">
<title>Agent 面试雷达 · 全部期次（${esc(latest.date)} 更新）</title>
<style>
${SHARED_CSS}
.issue{padding-top:26px;margin-top:30px;border-top:1px solid var(--line);scroll-margin-top:72px}
.issue:first-of-type{border-top:0;padding-top:6px;margin-top:6px}
.issue-head{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}
.badge-date{font-size:18px;font-weight:750;letter-spacing:-.3px}
.badge-latest{font-size:10px;font-weight:700;color:#fff;padding:2px 8px;border-radius:6px;background:var(--grad)}
.issue-meta{font-size:11.5px;color:var(--muted);line-height:1.6}
.issue-body{margin-top:12px}
.issue-body h2{font-size:14px}
.issue-body section{margin-bottom:20px}
.issue + .issue .badge-date{color:var(--muted)}
.datebar{display:flex;flex-wrap:wrap;gap:6px}
.navlink{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:6px 12px;border-radius:9px;background:var(--card-2);color:var(--text-2);border:1px solid var(--line);text-decoration:none;font-variant-numeric:tabular-nums;transition:all .15s ease}
.navlink:hover{color:var(--text);border-color:var(--line-strong)}
.navlink.latest{background:var(--grad);border-color:transparent;color:#fff;font-weight:700}
</style>
</head>
<body>
<div class="progress"><i></i></div>
<div class="app">
  <aside class="side">
    <div class="brand"><span class="brand-mark">AI</span><span class="brand-text"><b>Agent 面试雷达</b><small>全部 ${list.length} 期 · 最新 ${esc(latest.date)}</small></span></div>
    <div class="side-date"><b>${esc(latest.date.slice(5))}</b><span>${esc(latest.date.slice(0, 4))} · 合并索引</span></div>
    <nav class="side-nav">
      ${sideList}
      <a class="nav-item" href="#" data-custom="1" id="navTopBtn"><span class="nd">↑</span><span>回到顶部</span></a>
    </nav>
    <div class="side-foot">
      <span>断网可读 · 单文件</span>
      <button class="icon-btn theme-btn" type="button">${ICONS.theme}<span>切换主题</span></button>
    </div>
  </aside>
  <main class="main">
    <div class="topbar">
      <button class="icon-btn menu-btn" id="menuBtn" type="button" style="display:none">${ICONS.menu}<span>期次</span></button>
      <div class="title"><h1>Agent 面试雷达 · 全部期次</h1></div>
      <div class="tools">
        <button class="icon-btn share-btn" type="button">${ICONS.share}<span class="so-text">分享</span></button>
        <button class="icon-btn theme-btn" type="button">${ICONS.theme}<span>主题</span></button>
      </div>
    </div>
    <div class="hero">
      <div class="hero-top">
        <div class="hero-date">${esc(latest.date.slice(5))}<small>${esc(latest.date.slice(0, 4))} · AGENT 面试雷达</small></div>
        <div class="hero-sum"><b>全部 ${list.length} 期</b><br>按日期倒序合并 · 左侧目录 / 顶部日期条 / ⌘K 都能跳</div>
      </div>
      <div class="hero-body"><div class="datebar">${nav}</div></div>
    </div>
    ${issues}
  </main>
</div>
<footer>
  agent-interview-radar · 题目与答案均来自公开源码/技术社区，已标注来源<br>
  本页为离线单文件；点击题目或文档链接需要联网
</footer>
<button class="to-top" id="toTop" type="button" aria-label="回到顶部">${ICONS.top}</button>
<script>${BASE_JS}
(function(){
  var issueLinks = Array.prototype.slice.call(document.querySelectorAll('.issue-link'));
  issueLinks.forEach(function(a){ a.addEventListener('click', function(){
    issueLinks.forEach(function(x){ x.classList.remove('active'); });
    a.classList.add('active');
  }); });
  if ('IntersectionObserver' in window && issueLinks.length) {
    var iio = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.isIntersecting) return;
        var id = en.target.id;
        issueLinks.forEach(function(a){ a.classList.toggle('active', a.getAttribute('data-issue') && ('d-' + a.getAttribute('data-issue')) === id); });
      });
    }, {rootMargin:'-10% 0px -75% 0px', threshold:0.01});
    document.querySelectorAll('article.issue').forEach(function(s){ iio.observe(s); });
  }
  var navTop = document.getElementById('navTopBtn');
  if (navTop) navTop.addEventListener('click', function(e){ e.preventDefault(); window.scrollTo({top:0,behavior:'smooth'}); });
})();
</script>
</body>
</html>
`;
}

/* ---------------- CLI ---------------- */

function buildOne(mdPath, outDir) {
  const md = fs.readFileSync(mdPath, 'utf8');
  const name = path.basename(mdPath);
  const html = render(md, name);
  const dir = outDir || path.dirname(mdPath);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, name.replace(/\.md$/, '.html'));
  fs.writeFileSync(out, html);
  return out;
}

function listReports() {
  return fs.readdirSync(RECORD)
    .filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort().reverse();
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--all') || args.includes('--index')) {
    const outDir = path.join(RECORD, 'html');
    fs.mkdirSync(outDir, { recursive: true });
    const files = listReports();
    const built = [];
    for (const f of files) {
      const md = fs.readFileSync(path.join(RECORD, f), 'utf8');
      const out = path.join(outDir, f.replace(/\.md$/, '.html'));
      fs.writeFileSync(out, render(md, f));
      const parsed = parseReport(md, f);
      built.push({ date: parsed.date, file: f.replace(/\.md$/, '.html'), html: parsed.bodyHtml, generated: parsed.generated });
      console.log('生成:', out);
    }
    if (args.includes('--index')) {
      fs.writeFileSync(path.join(outDir, 'index.html'), renderIndex(built));
      console.log('生成索引:', path.join(outDir, 'index.html'));
    }
    return;
  }
  const src = args.find(a => a.endsWith('.md'));
  if (!src) {
    console.error('用法: node build-html.js <report.md> [-o outdir] | --all [--index]');
    process.exit(1);
  }
  const oi = args.indexOf('-o');
  console.log(buildOne(path.resolve(src), oi >= 0 ? path.resolve(args[oi + 1]) : null));
}

if (require.main === module) main();
module.exports = { render, buildOne, listReports, parseReport, RECORD };

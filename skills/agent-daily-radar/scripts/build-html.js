#!/usr/bin/env node
/**
 * Agent 雷达 · 日报 → 单文件 HTML（v3「stunning」版）
 *
 * 设计目标：
 *  - 桌面端：App Shell 布局（左侧轨道导航 + 顶部工具条 + 主阅读列）
 *  - 手机端：底部 Tab 栏 + 全屏阅读，无横向卡片，全宽铺满（修复 v2 只在窄屏才占满、桌面端只占中部 760px 的问题）
 *  - 交互：阅读进度条、一键浅/深色、⌘K 快速跳转、条目过滤器、分享（复制链接）、回到顶部、逐条要点复制
 *  - 纯单文件：CSS/JS 内联，零外部请求，断网可读（字体走系统栈）
 *  - 向后兼容：保留 `.entry` / `domain` / `domain rising` 等类名，旧验证脚本与旧报告都能解析
 *
 * 用法:
 *   node build-html.js record/2026-12-13.md            → 同目录生成 .html
 *   node build-html.js record/2026-12-13.md -o out/    → 指定输出目录
 *   node build-html.js --all                           → 转换 record/ 下所有日报
 *   node build-html.js --all --index                   → 同时生成索引页
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const RECORD = path.join(ROOT, 'record');
let labsMod = null;
try { labsMod = require('./labs.js'); } catch {}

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

/** 行内元素：链接、粗体、斜体、代码、删除线 */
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

/** 星数格式化：396036 → 396k */
function fmtStars(raw) {
  const s = String(raw ?? '').replace(/[*\s]/g, '');
  if (/^\d+(\.\d+)?k$/i.test(s)) return s.toLowerCase();
  const n = Number(s.replace(/[^\d.]/g, ''));
  if (!n) return esc(raw);
  if (n >= 10000) return Math.round(n / 1000) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

/** 许可证徽章 */
function licBadge(lic) {
  const l = String(lic || '').replace(/\*\*/g, '').trim();
  const key = /mit/i.test(l) ? 'mit'
    : /apache/i.test(l) ? 'apache'
    : /(agpl|gpl)/i.test(l) ? 'gpl'
    : /未核实/.test(l) ? 'unknown' : '';
  return `<span class="badge ${key}">${esc(l || '未核实')}</span>`;
}

/** 解析表格 */
function parseTable(lines) {
  const rows = lines.filter(l => /^\s*\|/.test(l));
  if (rows.length < 2) return null;
  const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const header = cells(rows[0]);
  const body = rows.slice(1).filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(cells);
  return { header, body };
}

/* ---------------- 渲染 ---------------- */

/** 解析条目式项目块：### [repo](url) ★396k · MIT · +522★ · 12-13 */
function parseItem(heading, bodyLines) {
  const m = heading.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*(.*)$/);
  if (!m) return null;
  const [, repo, url, metaRaw] = m;
  const parts = metaRaw.split('·').map(x => x.trim()).filter(Boolean);
  const starsRaw = (parts.find(x => /^[★\d.kKmM]+$/.test(x)) || '').replace(/^★/, '');
  const licRaw = parts.find(x => /^(MIT|Apache|AGPL|GPL|BSD|MPL|ISC|Unlicense|未核实)/i.test(x)) || '';
  const rest = parts.filter(x => x !== parts[0] || !/^[★\d]/.test(x))
    .filter(x => x !== licRaw && x !== starsRaw);

  const fields = {};
  for (const line of bodyLines) {
    const fm = line.match(/^\*\*(是什么|解决什么问题|和别人差在哪|课堂怎么用|突起原因|新鲜在哪|潜力判断|要点|为什么值得看)\*\*[：:]\s*(.+)$/);
    if (fm) fields[fm[1]] = fm[2];
  }
  return { repo, url, stars: starsRaw, lic: licRaw, metaRest: rest.join(' · '), fields };
}

/** 抽取条目里的「环节」标签（六环节） */
const STAGES = ['课前备课', '课堂互动', '课后批改', '学情分析', '教研与迭代', '教研迭代', '家长沟通'];

function stageTags(text) {
  const out = [];
  for (const s of STAGES) {
    if (text.includes(s)) {
      const norm = s === '教研迭代' ? '教研与迭代' : s;
      if (!out.includes(norm)) out.push(norm);
    }
  }
  return out;
}

/** 段落里给六环节高亮 */
function highlightStages(html) {
  let s = html;
  for (const st of ['课前备课', '课堂互动', '课后批改', '学情分析', '教研与迭代', '家长沟通']) {
    s = s.split(st).join(`<span class="stage-tag">${st}</span>`);
  }
  return s;
}

function blockParse(lines) {
  const blocks = [];
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^###\s+(.+)$/);
    if (h) { cur = { heading: h[1], lines: [] }; blocks.push(cur); }
    else if (cur) cur.lines.push(line);
  }
  return blocks;
}

/** 渲染一个项目条目（常规域 / 新势力） */
function renderEntry(it, kind) {
  const rising = kind === 'rising';
  const order = rising ? ['突起原因', '新鲜在哪', '潜力判断', '课堂怎么用']
    : ['是什么', '解决什么问题', '和别人差在哪', '课堂怎么用'];
  const useText = it.fields['课堂怎么用'] || '';
  const stages = stageTags(useText);
  const signalText = it.metaRest;
  const hot = /HOT|\+\d{3,}★/.test(signalText) || rising;

  // ★ 信号行
  let signals = '';
  if (signalText) {
    const heat = hot ? ' hot' : '';
    signals = `<span class="m-signal${heat}${rising ? ' rising-signal' : ''}">${inline(signalText)}</span>`;
  }

  const head = `<a class="entry-repo" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.repo)}</a>`;
  const meta = `<div class="entry-meta">`
    + (it.stars ? `<span class="m-stars"><span class="star">★</span>${esc(fmtStars(it.stars))}</span>` : '')
    + (it.lic ? ' ' + licBadge(it.lic) : '')
    + signals
    + (stages.length ? `<span class="m-stages">${stages.map(s => `<span class="m-stage">${esc(s)}</span>`).join('')}</span>` : '')
    + `</div>`;

  let fields = '';
  for (const k of order) {
    const v = it.fields[k];
    if (!v) continue;
    let cls = 'entry-field';
    if (k === '课堂怎么用') cls += ' usecase';
    if (k === '潜力判断') cls += ' potential';
    const body = k === '课堂怎么用' ? highlightStages(inline(v)) : inline(v);
    fields += `<p class="${cls}"><span class="flabel">${esc(k)}</span><span class="ftext">${body}</span></p>\n`;
  }

  return '<article class="entry' + (rising ? ' entry-rising' : '') + '" data-kind="' + (rising ? 'rising' : 'regular') + '" data-stages="' + esc(stages.join(',')) + '">\n'
    + '<div class="entry-head">' + head + meta + '</div>\n'
    + '<div class="entry-fields">' + fields + '</div>\n'
    + '</article>\n';
}

function renderDomain(title, lines) {
  const m = title.match(/^(\d+)\.\s*([^（]+?)(?:（(\d+)\s*个）)?$/);
  const num = m ? m[1] : '';
  const name = m ? m[2].trim() : title;
  const count = m && m[3] ? m[3] : '';
  const slug = 'd' + (num || '');

  let html = `<section class="domain" id="${slug}" data-domain="${esc(name)}">\n`
    + `<header class="domain-head"><h2><span class="num">${esc(num)}</span><span class="dname">${esc(name)}</span>`
    + (count ? `<span class="count">${esc(count)} 个</span>` : '') + `</h2></header>\n`;

  const blocks = blockParse(lines);
  const items = blocks.map(b => parseItem(b.heading, b.lines)).filter(Boolean);

  if (items.length) {
    html += '<div class="entry-grid">';
    for (const it of items) html += renderEntry(it, 'regular');
    html += '</div>';
  } else {
    const tbl = parseTable(lines);
    if (tbl) {
      html += '<div class="table-wrap"><table>\n<thead><tr>';
      for (const h of tbl.header) html += `<th>${esc(h)}</th>`;
      html += '</tr></thead>\n<tbody>\n';
      for (const row of tbl.body) {
        const [proj, stars, lic, focus, signal] = row;
        const hot = /HOT|\+\d{3,}★/i.test(signal || '');
        html += '<tr>';
        html += `<td class="proj">${inline(proj)}</td>`;
        html += `<td class="stars">${fmtStars(stars)}</td>`;
        html += `<td class="lic">${licBadge(lic)}</td>`;
        html += `<td class="focus">${inline(focus)}</td>`;
        html += `<td class="signal">${hot ? '<span class="hot">' + inline(signal) + '</span>' : inline(signal)}</td>`;
        html += '</tr>\n';
      }
      html += '</tbody></table></div>\n';
    }
  }

  for (const line of lines) {
    if (line.startsWith('>')) {
      const t = line.replace(/^>\s*/, '');
      const mm = t.match(/^\*\*判断\*\*[：:]\s*(.+)$/);
      html += mm
        ? `<blockquote class="verdict"><span class="tag">判断</span><span>${inline(mm[1])}</span></blockquote>\n`
        : `<blockquote>${inline(t)}</blockquote>\n`;
    }
  }

  for (const line of lines) {
    if (/^\*\*存量必知\*\*/.test(line)) {
      html += `<p class="also"><span class="also-label">存量必知</span>${inline(line.replace(/^\*\*存量必知\*\*[：:]\s*/, ''))}</p>\n`;
    }
  }

  return html + '</section>\n';
}

/** 渲染「新势力」一节：字段与常规领域不同 */
function renderRising(title, lines) {
  const m = title.match(/(\d+)\s*个/);
  const count = m ? m[1] : '';

  let html = '<section class="domain rising" id="d-rising" data-domain="新势力">\n'
    + '<header class="domain-head"><h2><span class="num">🌱</span><span class="dname">新势力</span>'
    + (count ? `<span class="count">${esc(count)} 个</span>` : '') + '</h2></header>\n';

  const blocks = blockParse(lines);
  const items = blocks.map(b => parseItem(b.heading, b.lines)).filter(Boolean);

  if (!items.length) {
    for (const line of lines) {
      const t = line.trim();
      if (t && !t.startsWith('>') && !t.startsWith('#') && !t.startsWith('> ')) {
        html += `<p class="rising-empty">${inline(t)}</p>\n`;
      }
    }
    return html + '</section>\n';
  }

  html += '<div class="entry-grid">';
  for (const it of items) html += renderEntry(it, 'rising');
  html += '</div>';

  for (const line of lines) {
    if (line.startsWith('>')) {
      const t = line.replace(/^>\s*/, '');
      const mm = t.match(/^\*\*判断\*\*[：:]\s*(.+)$/);
      html += mm
        ? `<blockquote class="verdict"><span class="tag">判断</span><span>${inline(mm[1])}</span></blockquote>\n`
        : `<blockquote>${inline(t)}</blockquote>\n`;
    }
  }
  return html + '</section>\n';
}

function renderConclusions(lines) {
  const items = [];
  for (const l of lines) {
    const m = l.match(/^\s*(?:\d+\.|[-*])\s+(.+)$/);
    if (m) items.push(m[1]);
  }
  if (!items.length) return '';
  let html = '<section class="conclusions" id="d-concl" data-domain="结论">\n<header class="domain-head"><h2><span class="num">✦</span><span class="dname">本周结论</span><span class="count">' + items.length + ' 条</span></h2></header>\n<div class="concl-list">\n';
  items.forEach((it, i) => {
    let s = inline(it);
    s = s.replace(/^<strong>(.+?)<\/strong>/, '<span class="lead">$1</span>');
    html += `<div class="concl"><span class="concl-num">${String(i + 1).padStart(2, '0')}</span><p class="concl-text">${s}</p></div>\n`;
  });
  return html + '</div>\n</section>\n';
}

function renderMisc(title, lines) {
  const tbl = parseTable(lines);
  let html = `<section class="misc" data-domain="${esc(title)}">\n<header class="domain-head"><h2><span class="num">▦</span><span class="dname">${esc(title)}</span></h2></header>\n`;
  if (tbl) {
    html += '<div class="table-wrap"><table class="simple"><tbody>\n';
    for (const r of tbl.body) {
      html += `<tr><td>${inline(r[0])}</td><td>${inline(r[r.length - 1])}</td></tr>\n`;
    }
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

/* ---------------- 共享样式（单页与索引页共用） ---------------- */
const SHARED_CSS = `
*,*::before,*::after{box-sizing:border-box;-webkit-text-size-adjust:100%}
:root{
  --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --bg:#05060b; --bg-elev:#0b0e1a; --card:#0e1322; --card-2:#121a2e; --line: rgba(255,255,255,.075);
  --line-strong: rgba(255,255,255,.16);
  --text:#eef1fb; --text-2:#b9c2d9; --muted:#7e8aa6; --dim:#5a6581;
  --accent:#7c9bff; --accent-2:#b388ff; --accent-ink:#0b1020;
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
  --accent:#3b5bfd; --accent-2:#7b5cff; --accent-ink:#fff;
  --hot:#e0455f; --warn:#b7791f; --ok:#0f9d6e; --cyan:#0891b2;
  --ring: 0 0 0 1px rgba(16,24,48,.06), 0 18px 40px -22px rgba(16,24,48,.35);
  color-scheme: light;
}
html{scroll-behavior:smooth;scroll-padding-top:72px}
html,body{margin:0;padding:0}
body{
  background:var(--bg); color:var(--text); font-family:var(--font); line-height:1.66;
  -webkit-font-smoothing:antialiased; text-rendering:optimizeLegibility;
  min-height:100vh; overflow-x:hidden;
  font-size:15px;
}
body::before{
  content:""; position:fixed; inset:0; z-index:-1; pointer-events:none;
  background:
    radial-gradient(1100px 520px at 8% -8%, rgba(124,155,255,.18), transparent 60%),
    radial-gradient(900px 500px at 100% 0%, rgba(179,136,255,.13), transparent 55%),
    radial-gradient(700px 600px at 50% 110%, rgba(34,211,238,.08), transparent 60%);
}
html[data-theme="light"] body::before{opacity:.55}
a{color:var(--accent);text-decoration:none;border-bottom:1px solid rgba(124,155,255,.35)}
a:hover{border-bottom-color:var(--accent)}
code{background:var(--card-2);padding:1px 6px;border-radius:6px;font-size:.88em;font-family:var(--mono);border:1px solid var(--line)}

/* ---------- 阅读进度 ---------- */
.progress{position:fixed;top:0;left:0;right:0;height:2px;z-index:60;background:transparent;pointer-events:none}
.progress i{display:block;height:100%;width:calc(var(--read) * 100%);background:var(--grad);box-shadow:0 0 12px rgba(124,155,255,.7);transition:width .08s linear}

/* ---------- App Shell ---------- */
.app{display:grid;grid-template-columns:236px minmax(0,1fr);max-width:none;margin:0;min-height:100vh}

.side{
  position:sticky;top:0;height:100vh;padding:22px 16px 18px;display:flex;flex-direction:column;gap:18px;
  border-right:1px solid var(--line);background:linear-gradient(180deg,rgba(10,14,26,.7),rgba(10,14,26,.35));
  backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);z-index:40;
}
html[data-theme="light"] .side{background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,255,255,.6))}
.brand{display:flex;align-items:center;gap:10px;padding:2px 6px}
.brand-mark{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--grad);color:#fff;font-weight:800;font-size:13px;letter-spacing:-.5px;box-shadow:0 8px 24px -8px rgba(124,155,255,.8)}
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
.nav-item.rising .nd{background:rgba(52,211,153,.14);color:var(--ok)}
.nav-item.labs .nd{background:rgba(245,185,66,.14);color:var(--warn)}
.nav-item.active .nd{background:var(--grad);color:#fff}
.nav-item .ncount{margin-left:auto;font-size:10.5px;color:var(--dim);font-variant-numeric:tabular-nums}

.side-foot{margin-top:auto;padding:10px 6px 0;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:8px;font-size:11px;color:var(--dim)}
.side-foot .theme-btn{align-self:flex-start}

/* ---------- 主列 ---------- */
.main{min-width:0;padding:22px clamp(14px,2vw,28px) 90px}
.topbar{display:flex;align-items:center;gap:10px;margin-bottom:26px;flex-wrap:wrap}
.topbar .title{display:flex;align-items:center;gap:10px;min-width:0}
.topbar h1{margin:0;font-size:clamp(20px,2vw,26px);font-weight:750;letter-spacing:-.5px;white-space:nowrap}
.topbar h1 .dot{color:var(--accent)}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--text-2);background:var(--card);border:1px solid var(--line);padding:5px 10px;border-radius:99px}
.pill b{color:var(--text);font-weight:650}
.tools{margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.icon-btn{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--text-2);font-size:12px;font-family:inherit;cursor:pointer;transition:all .15s ease}
.icon-btn:hover{color:var(--text);border-color:var(--line-strong);background:var(--card-2)}
.icon-btn kbd{font-family:var(--mono);font-size:10px;border:1px solid var(--line);border-radius:5px;padding:1px 5px;color:var(--dim)}
.search-open{min-width:180px}
.share-done{color:var(--ok)!important}

/* ---------- Hero / 导语 ---------- */
.hero{margin-bottom:26px;position:relative;overflow:hidden}
.hero-badges{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.hero-badges + .hero-text, .hero-body > .hero-text{font-size:12px;color:var(--muted);margin:0 0 2px}
.hbadge{font-size:10.5px;padding:3px 8px;border-radius:6px;background:rgba(124,155,255,.12);color:var(--accent);border:1px solid rgba(124,155,255,.22)}
.hbadge.warn{background:rgba(245,185,66,.12);color:var(--warn);border-color:rgba(245,185,66,.25)}
.hbadge.ok{background:rgba(52,211,153,.12);color:var(--ok);border-color:rgba(52,211,153,.25)}
.hero-text{font-size:12.5px;color:var(--muted);line-height:1.7}
.hero-text b{color:var(--text-2)}
.hero-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:16px}
.stat{background:var(--card-2);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.stat b{display:block;font-size:19px;font-weight:750;letter-spacing:-.3px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;line-height:1.2}
.stat span{font-size:10.5px;color:var(--dim)}

/* ---------- 过滤器 ---------- */
.filterbar{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 22px;padding:10px 14px;background:var(--card);border:1px solid var(--line);border-radius:14px;align-items:center;color:var(--muted);font-size:12px}
.filterbar .fl{color:var(--dim)}
.filterbar .fl{font-size:10.5px;color:var(--dim);margin-right:2px}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;padding:5px 11px;border-radius:99px;border:1px solid var(--line);background:transparent;color:var(--text-2);cursor:pointer;font-family:inherit;transition:all .15s ease}
.chip:hover{color:var(--text);border-color:var(--line-strong)}
.chip.on{background:var(--grad);border-color:transparent;color:#fff;font-weight:600}
.filterbar .result{margin-left:auto;font-size:11px;color:var(--dim)}

/* ---------- 领域 / 条目 ---------- */
section{margin-bottom:34px;scroll-margin-top:78px}
.domain-head{display:flex;align-items:center;gap:10px;margin:0 0 14px}
.domain-head h2{display:flex;align-items:center;gap:10px;margin:0;font-size:16px;font-weight:750;letter-spacing:-.3px;padding:0 0 10px;border-bottom:1px solid var(--line);width:100%;flex-wrap:wrap}
.domain-head h2 .num{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:8px;background:var(--grad);color:#fff;font-size:11px;font-weight:750;flex:0 0 auto}
.domain-head h2 .dname{color:var(--text)}
.domain-head h2 .count{margin-left:auto;font-size:11px;font-weight:550;color:var(--muted);background:var(--card-2);border:1px solid var(--line);padding:2px 9px;border-radius:99px}

.entry{position:relative;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px 12px;margin-bottom:10px;box-shadow:var(--ring);transition:border-color .18s ease,transform .18s ease;overflow:hidden}
.domain{display:block}
.entry-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(560px,1fr));gap:12px;align-items:start}
.entry-grid > .entry{margin-bottom:0}
.entry::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--grad);opacity:0;transition:opacity .18s ease}
.entry:hover::before{opacity:1}
.entry:hover{border-color:var(--line-strong)}
.entry-head{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
.entry-repo{display:inline-block;font-size:15.5px;font-weight:700;letter-spacing:-.2px;line-height:1.4;color:var(--text);border-bottom:1px solid transparent;word-break:break-word;width:fit-content;max-width:100%}
.entry-repo:hover{color:var(--accent);border-bottom-color:rgba(124,155,255,.4)}
.entry-meta{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.m-stars{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:700;color:var(--warn);font-variant-numeric:tabular-nums}
.m-stars .star{font-size:11px;opacity:.9}
.m-signal{font-size:11.5px;color:var(--muted);background:var(--card-2);border:1px solid var(--line);padding:2px 8px;border-radius:7px;line-height:1.5}
.m-signal.hot{color:#fff;background:linear-gradient(135deg,#ff6b81,#f43f5e);border-color:transparent;font-weight:600}
.m-signal.rising-signal{color:var(--ok);border-color:rgba(52,211,153,.3);background:rgba(52,211,153,.08);font-weight:600}
.m-stages{display:inline-flex;gap:5px;flex-wrap:wrap;margin-left:2px}
.m-stage{font-size:10.5px;color:var(--cyan);background:rgba(34,211,238,.09);border:1px solid rgba(34,211,238,.22);padding:1px 7px;border-radius:6px}
.stage-tag{color:var(--cyan);font-weight:650;background:rgba(34,211,238,.1);border-radius:4px;padding:0 3px}

.badge{display:inline-block;font-size:10.5px;padding:2px 8px;border-radius:7px;border:1px solid var(--line);background:var(--card-2);color:var(--muted);font-weight:550}
.badge.mit{color:var(--ok);border-color:rgba(52,211,153,.32);background:rgba(52,211,153,.1)}
.badge.apache{color:var(--accent);border-color:rgba(124,155,255,.32);background:rgba(124,155,255,.1)}
.badge.gpl{color:var(--warn);border-color:rgba(245,185,66,.32);background:rgba(245,185,66,.1)}
.badge.unknown{color:var(--dim);border-style:dashed}

.entry-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 16px;align-items:start}
.entry-field{grid-column:span 1}
.entry-field.usecase,.entry-field.potential{grid-column:1/-1}
.entry-fields > .entry-field:only-child{grid-column:1/-1}
.entry-field{display:flex;gap:10px;margin:0;font-size:13px;line-height:1.72;color:var(--muted)}
.flabel{flex:0 0 auto;align-self:flex-start;font-size:10px;font-weight:700;color:var(--accent);background:rgba(124,155,255,.10);border:1px solid rgba(124,155,255,.22);padding:2px 7px;border-radius:6px;line-height:1.5;white-space:nowrap;margin-top:1px}
.ftext{min-width:0}
.entry-field.usecase{background:rgba(52,211,153,.055);border-left:3px solid rgba(52,211,153,.5);border-radius:0 10px 10px 0;padding:10px 12px;color:var(--text-2)}
.entry-field.usecase .flabel{color:var(--ok);background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.3)}
.entry-field.potential{background:rgba(245,185,66,.06);border-left:3px solid rgba(245,185,66,.55);border-radius:0 10px 10px 0;padding:10px 12px;color:var(--text-2)}
.entry-field.potential .flabel{color:var(--warn);background:rgba(245,185,66,.12);border-color:rgba(245,185,66,.3)}

blockquote{margin:14px 0 0;padding:12px 15px;font-size:12.5px;line-height:1.72;color:var(--text-2);background:linear-gradient(90deg,rgba(124,155,255,.10),rgba(124,155,255,.03));border-left:3px solid var(--accent);border-radius:0 12px 12px 0;display:flex;gap:9px;align-items:flex-start}
blockquote .tag{flex:0 0 auto;display:inline-block;font-size:10px;font-weight:700;color:#fff;background:var(--grad);padding:2px 7px;border-radius:6px;margin-top:2px}
.also{font-size:11.5px;color:var(--dim);margin:12px 0 0;line-height:1.7;padding:10px 12px;background:var(--card);border:1px dashed var(--line);border-radius:10px}
.also-label{font-size:10px;font-weight:700;color:var(--muted);background:var(--card-2);border:1px solid var(--line);padding:1px 6px;border-radius:5px;margin-right:8px}

/* 结论 */
.concl-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;align-items:stretch}
.concl{display:flex;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:15px 16px;box-shadow:var(--ring);height:100%}
.concl-num{flex:0 0 auto;font-family:var(--mono);font-size:11px;font-weight:700;color:var(--accent);background:rgba(124,155,255,.1);border:1px solid rgba(124,155,255,.22);border-radius:7px;padding:3px 7px;height:fit-content;margin-top:2px}
.concl-text{margin:0;font-size:13.5px;line-height:1.75;color:var(--text-2);min-width:0;overflow-wrap:anywhere}
.concl-text .lead{color:var(--text);font-weight:700}

/* 新势力 */
.domain.rising .num{background:var(--grad-2)!important}
.entry-rising{border-color:rgba(52,211,153,.28);background:linear-gradient(180deg,rgba(52,211,153,.06),transparent 55%),var(--card)}
.entry-rising::before{background:var(--grad-2)}
.rising-empty{font-size:12.5px;color:var(--dim);padding:16px;background:var(--card);border:1px dashed var(--line);border-radius:12px;margin:0}

/* 大模型实验室动态 */
.domain.labs .num{background:linear-gradient(135deg,#f5b942,#f97316)!important}
.hero{overflow:hidden;border-radius:18px;background:var(--card);border:1px solid var(--line);padding:0 0 18px;box-shadow:var(--ring)}
.hero-top{position:relative;display:flex;gap:18px;align-items:flex-end;padding:22px 22px 16px;min-height:132px;color:#fff;
  background:radial-gradient(120% 120% at 0% 0%,#7c9bff 0%,#6d5bd0 38%,#3b2f7a 72%,#1a1740 100%)}
.hero-top::after{content:"";position:absolute;right:-40px;top:-70px;width:240px;height:240px;border-radius:50%;
  background:radial-gradient(circle,rgba(255,107,157,.55),transparent 65%);filter:blur(10px)}
.hero-date{font-size:44px;font-weight:800;letter-spacing:-2px;line-height:.95;font-variant-numeric:tabular-nums;position:relative;z-index:1}
.hero-date small{display:block;font-size:11px;font-weight:600;letter-spacing:.5px;opacity:.75;margin-top:4px;text-transform:uppercase}
.hero-sum{position:relative;z-index:1;font-size:12px;line-height:1.6;max-width:560px;opacity:.92}
.hero-sum b{color:#fff}
.hero-body{padding:16px 22px 0}
.hero-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
@media (max-width:640px){
  .hero-top{min-height:0;padding:16px 14px 12px;gap:12px}
  .hero-date{font-size:32px;letter-spacing:-1px}
  .hero-body,.hero{padding-left:0;padding-right:0}
  .hero-body{padding:14px 14px 0;padding-top:14px}
  .hero{padding-bottom:14px}
  .hero-stats{grid-template-columns:repeat(3,1fr)}
  .stat{padding:8px 9px}
  .stat b{font-size:16px}
}
.entry-lab{border-color:rgba(245,185,66,.25);background:linear-gradient(180deg,rgba(245,185,66,.06),transparent 55%),var(--card)}
.entry-lab::before{background:linear-gradient(135deg,#f5b942,#f97316)}
.m-source{font-size:11px;font-weight:650;color:var(--warn);background:rgba(245,185,66,.1);border:1px solid rgba(245,185,66,.25);padding:2px 8px;border-radius:7px}
.m-orig{font-size:11px;font-weight:650;color:var(--accent);background:rgba(124,155,255,.1);border:1px solid rgba(124,155,255,.28);padding:2px 9px;border-radius:7px;border-bottom:1px solid rgba(124,155,255,.28)}
.m-orig:hover{background:rgba(124,155,255,.2)}
.lab-date{font-variant-numeric:tabular-nums}

/* 杂项 */
.misc h2{font-size:14px}
.table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--line);border-radius:14px;background:var(--card);box-shadow:var(--ring)}
table{width:100%;border-collapse:collapse;font-size:12.5px;min-width:100%}
thead th{position:sticky;top:0;background:var(--card-2);color:var(--muted);font-weight:600;font-size:11px;text-align:left;padding:9px 12px;white-space:nowrap;border-bottom:1px solid var(--line)}
tbody td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
tbody tr:last-child td{border-bottom:0}
td.proj{font-weight:650;word-break:break-word;min-width:120px}
td.proj a{border-bottom:0}
td.stars{text-align:right;color:var(--warn);font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
td.lic{white-space:nowrap}
td.focus{color:var(--muted);line-height:1.55;min-width:150px}
td.signal{color:var(--dim);white-space:nowrap;font-size:11.5px}
.hot{color:#fff;background:linear-gradient(135deg,#ff6b81,#f43f5e);padding:2px 8px;border-radius:6px;font-weight:600}
.grp{font-size:12px;font-weight:650;color:var(--accent);margin:16px 0 6px}
.logline{font-size:12px;color:var(--muted);margin:4px 0;padding-left:14px;position:relative;line-height:1.65}
.logline::before{content:"";position:absolute;left:3px;top:.62em;width:4px;height:4px;border-radius:50%;background:var(--accent)}
footer{max-width:1440px;margin:0 auto;padding:26px 36px 46px;font-size:11px;color:var(--dim);text-align:center;line-height:1.9}

/* 回到顶部 */
.to-top{position:fixed;right:22px;bottom:22px;width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--text-2);display:grid;place-items:center;cursor:pointer;box-shadow:var(--shadow);opacity:0;transform:translateY(10px);pointer-events:none;transition:all .2s ease;z-index:50;font-size:16px}
.to-top.show{opacity:1;transform:none;pointer-events:auto}
.to-top{box-shadow:0 8px 28px -8px rgba(0,0,0,.6)}
.to-top:hover{color:var(--text);border-color:var(--line-strong)}

/* 拷贝提示 */
.toast{position:fixed;left:50%;bottom:30px;transform:translate(-50%,10px);background:var(--text);color:var(--bg);font-size:12px;font-weight:600;padding:9px 16px;border-radius:99px;opacity:0;pointer-events:none;transition:all .2s ease;z-index:70}
.toast.show{opacity:1;transform:translate(-50%,0)}

/* ---------- ⌘K 命令面板 ---------- */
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

/* ---------- 响应式：< 1080 收起侧栏 ---------- */
@media (max-width:1080px){
  .app{grid-template-columns:1fr}
  .entry-grid{grid-template-columns:1fr}
  .side{
    position:fixed;left:0;top:0;bottom:0;width:264px;transform:translateX(-102%);transition:transform .22s ease;
    height:100vh;box-shadow:24px 0 60px -20px rgba(0,0,0,.6);
  }
  body.nav-open .side{transform:none}
  body.nav-open::after{content:"";position:fixed;inset:0;background:rgba(4,6,12,.55);z-index:35}
  .menu-btn{display:inline-flex!important}
  .main{padding:18px 18px 90px}
  footer{padding:24px 18px 40px}
  .search-open{min-width:0}
  .search-open .so-text{display:none}
}
@media (max-width:640px){
  body{font-size:14.5px}
  .main{padding:12px 10px 100px}
  .entry-grid{grid-template-columns:1fr}
  .entry{padding:15px 14px 12px;border-radius:14px}
  .entry-fields{grid-template-columns:1fr}
  .concl-list{grid-template-columns:1fr}
  .entry-field{flex-direction:column;gap:5px}
  .flabel{align-self:flex-start}
  .hero{padding:16px;border-radius:15px}
  .topbar{gap:8px;margin-bottom:18px}
  .topbar h1{font-size:19px}
  .tools{gap:6px;margin-left:0;width:100%}
  .icon-btn{padding:0 10px;height:32px}
  .table-wrap{overflow:visible;border:0;background:none;box-shadow:none}
  table{min-width:0;display:block}
  thead{display:none}
  tbody{display:block}
  tbody tr{display:block;background:var(--card);border:1px solid var(--line);border-radius:13px;padding:12px 13px;margin-bottom:9px;box-shadow:var(--ring)}
  tbody td{display:block;border:0;padding:0}
  td.proj{font-size:14px;line-height:1.4;margin-bottom:6px}
  td.focus{color:var(--muted);font-size:12.5px;line-height:1.55;margin-bottom:9px;min-width:0}
  td.stars,td.lic,td.signal{display:inline-block;vertical-align:middle;margin-right:8px}
  td.stars{text-align:left;font-size:12.5px}
  td.stars::before{content:"★ ";color:var(--warn);opacity:.8}
  .to-top{right:14px;bottom:70px}
}
`;

/** 小图标（内联 SVG，不依赖外部资源） */
const ICONS = {
  share: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
  theme: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  search: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  menu: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  top: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>',
};

/** 黏性脚本：进度条 / 主题 / 锚点高亮 / 过滤 / ⌘K / 分享 / 回顶 */
const BASE_JS = `
(function(){
  var doc = document.documentElement, body = document.body;
  // 主题
  try { var t = localStorage.getItem('radar-theme'); if (t) doc.setAttribute('data-theme', t); } catch(e){}
  function toggleTheme(){
    var cur = doc.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    doc.setAttribute('data-theme', cur);
    try { localStorage.setItem('radar-theme', cur); } catch(e){}
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', cur === 'light' ? '#f3f5fb' : '#05060b');
  }
  // 进度 & 回顶
  var topBtn = document.getElementById('toTop');
  function onScroll(){
    var h = doc.scrollHeight - window.innerHeight;
    doc.style.setProperty('--read', h > 0 ? Math.min(1, window.scrollY / h) : 0);
    if (topBtn) topBtn.classList.toggle('show', window.scrollY > 480);
  }
  window.addEventListener('scroll', onScroll, {passive:true});
  if (topBtn) topBtn.addEventListener('click', function(){ window.scrollTo({top:0, behavior:'smooth'}); });
  // 锚点高亮（排除 build-html 注入的自定义导航块）
  var links = Array.prototype.slice.call(document.querySelectorAll('.side-nav .nav-item')).filter(function(a){ return a.getAttribute('data-custom') !== '1'; });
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
  // 索引页：日期条 / issue 块高亮
  var issueLinks = Array.prototype.slice.call(document.querySelectorAll('.issue-link'));
  if (issueLinks.length) {
    issueLinks.forEach(function(a){ a.addEventListener('click', function(){
      issueLinks.forEach(function(x){ x.classList.remove('active'); });
      a.classList.add('active');
    }); });
    if ('IntersectionObserver' in window) {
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
  }
  // 菜单（窄屏）
  var menuBtn = document.getElementById('menuBtn');
  if (menuBtn) menuBtn.addEventListener('click', function(){ body.classList.toggle('nav-open'); });
  document.querySelectorAll('.side-nav a').forEach(function(a){ a.addEventListener('click', function(){ body.classList.remove('nav-open'); }); });
  // 主题按钮
  document.querySelectorAll('.theme-btn').forEach(function(b){ b.addEventListener('click', toggleTheme); });
  // 分享
  document.querySelectorAll('.share-btn').forEach(function(b){ b.addEventListener('click', function(){
    var url = location.href;
    if (navigator.share) { navigator.share({title: document.title, url: url}).catch(function(){}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function(){
      b.querySelector('.so-text, span:last-child') && (b.querySelector('.so-text, span:last-child').textContent = '已复制');
      b.classList.add('share-done');
      setTimeout(function(){ location.reload(); }, 1200);
    });
  }); });
  // 六环节过滤
  var chips = document.querySelectorAll('.filterbar .chip');
  var resultEl = document.getElementById('filterResult');
  function applyFilter(stage){
    var all = document.querySelectorAll('article.entry');
    var shown = 0;
    all.forEach(function(en){
      var ok = !stage || stage === 'all' || (en.getAttribute('data-stages') || '').split(',').indexOf(stage) >= 0;
      en.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    if (resultEl) resultEl.textContent = shown + ' / ' + all.length + ' 条';
  }
  chips.forEach(function(c){ c.addEventListener('click', function(){
    chips.forEach(function(x){ x.classList.remove('on'); });
    c.classList.add('on');
    applyFilter(c.getAttribute('data-stage'));
  }); });
  // Hero 注入（放在 main 最前，让首屏就是日期 + 结论）
  (function(){
    var mainEl = document.querySelector('main.main');
    var anchorSec = document.querySelector('section.labs') || document.querySelector('section.conclusions');
    if (!anchorSec || !mainEl || document.querySelector('.hero')) return;
    var dateEl = document.querySelector('.side-date b');
    var ds = dateEl ? dateEl.textContent : '';
    var ym = ds.match(/^(\d{2})-(\d{2})$/);
    var nEntries = document.querySelectorAll('article.entry').length;
    var nNav = document.querySelectorAll('.side-nav .nav-item').length;
    var genEl = document.querySelector('.hero-gen');
    var gen = genEl ? genEl.textContent.slice(0, 10) : '';
    var allEntries = Array.prototype.slice.call(document.querySelectorAll('article.entry'));
    var risingN = allEntries.filter(function(e){ return e.classList.contains('entry-rising'); }).length;
    var labsN = allEntries.filter(function(e){ return e.classList.contains('entry-lab'); }).length;
    var hover = document.createElement('div');
    hover.className = 'hero';
    hover.innerHTML = '<div class="hero-top"><div class="hero-date">' + (ym ? ym[1] + '-' + ym[2] : ds) + '<small>' + (ym ? '2026 · ' : '') + 'AGENT 雷达</small></div>'
      + '<div class="hero-sum"><b>今日速览</b><br>五领域 + 新势力 + 实验室动态 · 全部回源核实</div></div>'
      + '<div class="hero-body"><div class="hero-text">' + (gen ? '数据快照 ' + gen : '每日 18:30 更新') + ' · 点击左侧目录或 ⌘K 搜索条目</div>'
      + '<div class="hero-stats"><div class="stat"><b>' + nEntries + '</b><span>个深度条目</span></div><div class="stat"><b>' + nNav + '</b><span>个板块</span></div><div class="stat"><b>' + (gen || ds) + '</b><span>数据快照日</span></div></div>'
      + '<div class="hero-badges" style="margin-top:12px;margin-bottom:0"><span class="hbadge">' + (ym ? ym[1] + '-' + ym[2] : '') + '</span><span class="hbadge ok">' + nEntries + ' 个条目' + (risingN ? ' · ' + risingN + ' 个新势力' : '') + (labsN ? ' · ' + labsN + ' 条实验室动态' : '') + '</span><span class="hbadge">数据均回源核实</span></div></div>';
    mainEl.insertBefore(hover, mainEl.firstChild);
    // 过滤器（放在实验室动态 / 结论之后、首个领域之前）
    var bar = document.createElement('div');
    bar.className = 'filterbar';
    bar.innerHTML = '<span class="fl">六环节</span>'
      + ['all','课前备课','课堂互动','课后批改','学情分析','教研与迭代','家长沟通'].map(function(s){
          return '<button class="chip' + (s === 'all' ? ' on' : '') + '" type="button" data-stage="' + s + '">' + (s === 'all' ? '全部' : s) + '</button>';
        }).join('') + '<span class="result" id="filterResult"></span>';
    var secAfter = document.querySelector('section.domain');
    if (secAfter) mainEl.insertBefore(bar, secAfter);
    var fchips = bar.querySelectorAll('.chip'), res = bar.querySelector('.result');
    function apply(stage){
      var shown = 0;
      allEntries.forEach(function(en){
        var ok = !stage || stage === 'all' || (en.getAttribute('data-stages') || '').split(',').indexOf(stage) >= 0;
        en.style.display = ok ? '' : 'none';
        if (ok) shown++;
      });
      if (res) res.textContent = shown + ' / ' + allEntries.length + ' 条';
    }
    fchips.forEach(function(c){ c.addEventListener('click', function(){
      fchips.forEach(function(x){ x.classList.remove('on'); });
      c.classList.add('on');
      apply(c.getAttribute('data-stage'));
    }); });
  })();
  // 键盘 ⌘K
  var cmdk = document.getElementById('cmdk');
  var pool = [];
  document.querySelectorAll('article.entry').forEach(function(en){
    var a = en.querySelector('.entry-repo');
    if (a) pool.push({label: a.textContent, href: a.getAttribute('href'), el: en, kind: '项目'});
  });
  document.querySelectorAll('blockquote.verdict').forEach(function(q){
    var t = q.textContent.replace(/^判断[：:]\\s*/, '').slice(0, 60);
    if (t) pool.push({label: t, href: '', el: q, kind: '判断'});
  });
  function openCmdk(){ if (!cmdk) return; cmdk.classList.add('open'); var inp = cmdk.querySelector('input'); inp.value=''; renderCmdk(''); inp.focus(); }
  function closeCmdk(){ if (cmdk) cmdk.classList.remove('open'); }
  function renderCmdk(q){
    var list = cmdk.querySelector('.cmdk-list');
    q = (q || '').toLowerCase();
    var hits = pool.filter(function(x){ return !q || x.label.toLowerCase().indexOf(q) >= 0; }).slice(0, 12);
    if (!hits.length) { list.innerHTML = '<div class="cmdk-empty">没有匹配项</div>'; return; }
    list.innerHTML = hits.map(function(x, i){
      return '<div class="cmdk-item' + (i === 0 ? ' on' : '') + '" data-i="' + pool.indexOf(x) + '"><span>' + x.label.replace(/</g,'&lt;') + '</span><span class="ci-kind">' + x.kind + '</span></div>';
    }).join('');
    list.querySelectorAll('.cmdk-item').forEach(function(el){
      el.addEventListener('click', function(){
        var it = pool[Number(el.getAttribute('data-i'))];
        closeCmdk();
        if (it.href) window.open(it.href, '_blank', 'noopener');
        else if (it.el) it.el.scrollIntoView({behavior:'smooth', block:'center'});
      });
    });
  }
  var openers = document.querySelectorAll('.search-open');
  openers.forEach(function(b){ b.addEventListener('click', openCmdk); });
  if (cmdk) {
    var inp = cmdk.querySelector('input');
    inp.addEventListener('input', function(){ renderCmdk(inp.value); });
    cmdk.addEventListener('click', function(e){ if (e.target === cmdk) closeCmdk(); });
    inp.addEventListener('keydown', function(e){
      if (e.key === 'Enter') { var first = cmdk.querySelector('.cmdk-item'); if (first) first.click(); }
    });
  }
  window.addEventListener('keydown', function(e){
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); cmdk && cmdk.classList.contains('open') ? closeCmdk() : openCmdk(); }
    if (e.key === 'Escape') closeCmdk();
  });
  onScroll();
})();
`;

/** 解析一份日报，返回 { date, generated, introQuotes, bodyHtml, bodyFull } */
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

  let main = '';
  let labsHtml = '';
  const nav = [];
  for (const s of sections) {
    if (/^本周结论/.test(s.title)) {
      main += renderConclusions(s.lines);
      nav.push({ id: 'd-concl', label: '本周结论', num: '✦', cls: '', count: '' });
    } else if (/新势力/.test(s.title)) {
      main += renderRising(s.title, s.lines);
      nav.push({ id: 'd-rising', label: '新势力', num: '🌱', cls: 'rising', count: (s.title.match(/(\d+)\s*个/) || [])[1] || '' });
    } else if (/大模型实验室动态|Labs/.test(s.title)) {
      if (labsMod && labsMod.renderLabs) labsHtml += labsMod.renderLabs(s.title, s.lines);
      else labsHtml += renderMisc(s.title, s.lines).replace('class="misc"', 'class="misc labs" id="d-labs"');
      nav.push({ id: 'd-labs', label: '实验室动态', num: '🧪', cls: 'labs', count: (s.title.match(/(\d+)\s*条/) || [])[1] || '' });
    } else if (/^\d+\./.test(s.title)) {
      main += renderDomain(s.title, s.lines);
      const mm = s.title.match(/^(\d+)\.\s*([^（]+?)(?:（(\d+)\s*个）)?$/);
      nav.push({ id: 'd' + (mm ? mm[1] : ''), label: (mm ? mm[2] : s.title).trim(), num: mm ? mm[1] : '', cls: '', count: mm && mm[3] ? mm[3] : '' });
    } else {
      main += renderMisc(s.title, s.lines);
    }
  }

  // 版面：hero → 🧪 实验室动态 → 本周结论 → 五领域 → 新势力
  let conclHtml = '', restHtml = main;
  const ci = main.indexOf('<section class="conclusions"');
  if (ci >= 0) {
    const ce = main.indexOf('</section>', ci) + '</section>'.length;
    conclHtml = main.slice(ci, ce);
    restHtml = main.slice(0, ci) + main.slice(ce);
  }
  const pageHtml = labsHtml + conclHtml + restHtml;
  return { date, generated, h1, introQuotes, bodyHtml: pageHtml, bodyRest: restHtml, conclHtml, labsHtml, bodyFull: body, nav, dir: path.dirname(filename) };
}

/** 单页 render */
function render(markdown, filename, opts = {}) {
  const { date, generated, h1, introQuotes, bodyHtml: main, bodyRest, conclHtml, labsHtml, bodyFull, nav, dir } = parseReport(markdown, filename);
  const title = h1 || `Agent 雷达 · ${date}`;
  const totalEntries = (main.match(/<article class="entry/g) || []).length;
  const risingCount = (main.match(/<article class="entry entry-rising/g) || []).length;
  const gen = generated ? generated.replace('T', ' ').replace(/\+.*/, '') : '';
  const introHtml = introQuotes.map(q => `<div class="hero-text">${inline(q)}</div>`).join('');
  // 导航顺序：结论 → 实验室 → 五领域 → 新势力
  const isConcl = n => /结论/.test(n.label);
  const isLabs = n => n.cls === 'labs';
  const navOrder = [...nav.filter(isConcl), ...nav.filter(isLabs), ...nav.filter(n => !isConcl(n) && !isLabs(n))];
  const navHtml = navOrder.map(n => `<a class="nav-item ${n.cls || ''}" href="#${esc(n.id)}"><span class="nd">${esc(n.num || '')}</span><span>${esc(n.label)}</span>${n.count ? `<span class="ncount">${esc(n.count)}</span>` : ''}</a>`).join('');
  const heroHtml = `
    <div class="hero">
      <div class="hero-top">
        <div class="hero-date">${esc(date.slice(5))}<small>${esc(date.slice(0, 4))} · AGENT 雷达</small></div>
        <div class="hero-sum"><b>今日速览</b><br>${'五领域 + 新势力 + 实验室动态 · 全部回源核实'}</div>
      </div>
      <div class="hero-body">
        ${introHtml}
        <div class="hero-stats">
          <div class="stat"><b>${totalEntries}</b><span>个深度条目</span></div>
          <div class="stat"><b>${nav.length}</b><span>个板块</span></div>
          <div class="stat"><b>${esc(gen.slice(0, 10) || date)}</b><span>数据快照日</span></div>
        </div>
        <div class="hero-badges" style="margin-top:12px;margin-bottom:0">
          <span class="hbadge">${esc(date)}</span>
          <span class="hbadge ok">${totalEntries} 个条目${risingCount ? ' · ' + risingCount + ' 个新势力' : ''}</span>
          <span class="hbadge">数据均回源核实</span>
        </div>
      </div>
    </div>
    <div class="filterbar">
      <span class="fl">六环节</span>
      <button class="chip on" type="button" data-stage="all">全部</button>
      <button class="chip" type="button" data-stage="课前备课">课前备课</button>
      <button class="chip" type="button" data-stage="课堂互动">课堂互动</button>
      <button class="chip" type="button" data-stage="课后批改">课后批改</button>
      <button class="chip" type="button" data-stage="学情分析">学情分析</button>
      <button class="chip" type="button" data-stage="教研与迭代">教研与迭代</button>
      <button class="chip" type="button" data-stage="家长沟通">家长沟通</button>
      <span class="result" id="filterResult"></span>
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
    <div class="brand"><span class="brand-mark">AR</span><span class="brand-text"><b>Agent 雷达</b><small>开源 AI Agent 每日观察</small></span></div>
    <div class="side-date"><b>${esc(date.slice(5))}</b><span>${esc(date.slice(0, 4))} · 第 ${esc((bodyFull.match(/^## /gm) || []).length)} 节</span></div>
    <nav class="side-nav">${navHtml}</nav>
    ${dir === 'html' ? '' : `<div class="side-recent"><a class="nav-item" href="index.html#d-${esc(date)}"><span class="nd">☰</span><span>往期目录</span><span class="ncount">${esc(date.slice(5))}</span></a></div>`}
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
        <button class="icon-btn search-open" type="button">${ICONS.search}<span class="so-text">搜索条目</span><kbd>⌘K</kbd></button>
        <button class="icon-btn share-btn" type="button">${ICONS.share}<span class="so-text">分享</span></button>
        <button class="icon-btn theme-btn" type="button">${ICONS.theme}<span>主题</span></button>
      </div>
    </div>
    ${heroHtml}
    ${labsHtml}
    ${conclHtml}
    ${bodyRest}
  </main>
</div>
<footer>
  agent-daily-radar · 数据均回源核实，未核实项已标注<br>
  本页为离线单文件，断网可读；点击项目名需要联网跳转 GitHub
</footer>
<button class="to-top" id="toTop" type="button" aria-label="回到顶部">${ICONS.top}</button>
<div class="cmdk" id="cmdk" role="dialog" aria-modal="true">
  <div class="cmdk-panel">
    <div class="cmdk-input"><span>${ICONS.search}</span><input placeholder="搜索项目名 / 结论…（Enter 打开）" autocomplete="off"><kbd>Esc</kbd></div>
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
    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent 雷达</title></head><body style="font-family:-apple-system,sans-serif;padding:40px 20px;color:#8b9ab8"><p>还没有日报内容。</p></body></html>`;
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
  ${(r.introQuotes || []).map(q => `<div class="issue-meta">${inline(q)}</div>`).join('')}
  <div class="issue-body">${r.html}</div>
</article>`).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#05060b">
<title>Agent 雷达 · 全部期次（${esc(latest.date)} 更新）</title>
<style>
${SHARED_CSS}
/* ---- 索引页专属 ---- */
.issue{padding-top:26px;margin-top:30px;border-top:1px solid var(--line)}
.issue:first-of-type{border-top:0;padding-top:6px;margin-top:6px}
.issue-head{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}
.badge-date{font-size:18px;font-weight:750;letter-spacing:-.3px}
.badge-latest{font-size:10px;font-weight:700;color:#fff;padding:2px 8px;border-radius:6px;background:var(--grad)}
.issue-meta{font-size:11.5px;color:var(--muted);line-height:1.6;margin-bottom:2px}
.issue-meta:first-of-type{display:none}
.issue-body{margin-top:12px}
.issue-body h2{font-size:14px}
.issue-body section{margin-bottom:20px}
.issue + .issue .badge-date{color:var(--muted)}
.datebar{display:flex;flex-wrap:wrap;gap:6px}
.navlink{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:6px 12px;border-radius:9px;background:var(--card-2);color:var(--text-2);border:1px solid var(--line);text-decoration:none;font-variant-numeric:tabular-nums;transition:all .15s ease}
.navlink:hover{color:var(--text);border-color:var(--line-strong)}
.navlink.latest{background:var(--grad);border-color:transparent;color:#fff;font-weight:700}
.issue{scroll-margin-top:72px}
.side-recent{display:flex;flex-direction:column;gap:2px;padding-top:8px;margin-top:4px;border-top:1px solid var(--line)}
</style>
</head>
<body>
<div class="progress"><i></i></div>
<div class="app">
  <aside class="side">
    <div class="brand"><span class="brand-mark">AR</span><span class="brand-text"><b>Agent 雷达</b><small>全部 ${list.length} 期 · 最新 ${esc(latest.date)}</small></span></div>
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
      <div class="title"><h1>Agent 雷达 · 全部期次</h1></div>
      <div class="tools">
        <button class="icon-btn share-btn" type="button">${ICONS.share}<span class="so-text">分享</span></button>
        <button class="icon-btn theme-btn" type="button">${ICONS.theme}<span>主题</span></button>
      </div>
    </div>
    <div class="hero">
      <div class="hero-top">
        <div class="hero-date">${esc(latest.date.slice(5))}<small>${esc(latest.date.slice(0, 4))} · AGENT 雷达</small></div>
        <div class="hero-sum"><b>全部 ${list.length} 期</b><br>按日期倒序合并 · 顶部日期条 / 左侧目录 / ⌘K 都能跳</div>
      </div>
      <div class="hero-body">
        <div class="datebar">${nav}</div>
      </div>
    </div>
    ${issues}
  </main>
</div>
<footer>
  agent-daily-radar · 数据均回源核实，未核实项已标注<br>
  本页为离线单文件；点击项目名需要联网跳转 GitHub
</footer>
<button class="to-top" id="toTop" type="button" aria-label="回到顶部">${ICONS.top}</button>
<script>${BASE_JS}</script>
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

function summaryOf(md) {
  const m = md.match(/^1\.\s+\*\*(.+?)\*\*/m) || md.match(/^\d+\.\s+(.+)$/m);
  const s = m ? m[1].replace(/\*\*/g, '') : '';
  return s.length > 70 ? s.slice(0, 70) + '…' : s;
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
      built.push({
        date: parsed.date,
        file: f.replace(/\.md$/, '.html'),
        summary: summaryOf(md),
        html: parsed.bodyHtml,
        generated: parsed.generated,
        introQuotes: parsed.introQuotes
      });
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
  const out = buildOne(path.resolve(src), oi >= 0 ? path.resolve(args[oi + 1]) : null);
  console.log(out);
}

if (require.main === module) main();

module.exports = { render, buildOne, listReports, parseReport, RECORD };

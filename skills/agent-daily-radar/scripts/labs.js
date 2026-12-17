#!/usr/bin/env node
/**
 * 大模型实验室动态（Labs Radar）
 *
 * 职责：
 *   1. 抓取各家模型厂商官网的最新一手动态（RSS / 官网列表页），抽取标题、日期、链接、摘要
 *   2. 用搜索通道补「中文实验室 + 新闻」这个 RSS 覆盖不到的口子（智谱、MiniMax、DeepSeek、月之暗面……）
 *   3. 只把「官方/一手」作为事实；媒体与搜索只作线索。每条都必须带 URL
 *   4. 把人工润色后的条目（record/YYYY-MM-DD.md 的 `## 🧪 大模型实验室动态` 节）转成 HTML 段落
 *   5. 把已经确认的条目写入 assets/labs.json，供下期判断「首次出现 / 连续在榜 / 回归」
 *
 * 用法:
 *   node scripts/labs.js --fetch [--days 7] [--json]   # 抓官网 + 搜索线索（输出给人看/写稿）
 *   node scripts/labs.js --commit record/2026-12-17.md  # 把成稿里的 labs 条目登记进 assets/labs.json
 *   node scripts/labs.js --stats                        # 打印最近 7 天统计与连续性标记
 */

const fs = require('node:fs');
const path = require('node:path');
const { searchMulti } = require('./search.js');

const ROOT = path.resolve(__dirname, '..');
const RECORD = path.join(ROOT, 'record');
const LABS_FILE = path.join(ROOT, 'assets', 'labs.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
/** 同一天来自多个源（如 google 与 google2）的同一 URL 去重 */
function dedupe(rows) {
  const seen = new Set();
  return rows.filter(r => { if (r.error) return true; const k = r.url; if (seen.has(k)) return false; seen.add(k); return true; });
}

/* ---------------- 来源清单 ---------------- */
/**
 * kind: rss   —— RSS/Atom → 直接解析
 *       html  —— 官网列表页 → 每个 source 配正则
 *       search—— RSS 不可得，仅用搜索通道做线索（必须标注「未回源」）
 * 注意：只列官方一手源；搜索通道只作交叉验证与中文实验室发现。
 */
const SOURCES = [
  { id: 'openai', name: 'OpenAI', kind: 'rss', url: 'https://openai.com/news/rss.xml', official: true },
  {
    id: 'anthropic', name: 'Anthropic', kind: 'html', url: 'https://www.anthropic.com/news', official: true,
    parse: html => anthropicParse(html)
  },
  { id: 'google', name: 'Google DeepMind', kind: 'rss', url: 'https://blog.google/innovation-and-ai/models-and-research/rss/', official: true },
  { id: 'google2', name: 'Google (AI)', kind: 'rss', url: 'https://blog.google/technology/ai/rss/', official: true, fallback: true },
  { id: 'microsoft', name: 'Microsoft Research', kind: 'search', query: 'Microsoft Research AI agent news December 2026', official: false },
  { id: 'zhipu', name: '智谱', kind: 'search', query: '智谱 Zhipu 发布 2026年12月 GLM 模型', official: false },
  { id: 'minimax', name: 'MiniMax', kind: 'search', query: 'MiniMax 发布 2026年12月 M4 模型', official: false },
  { id: 'deepseek', name: 'DeepSeek', kind: 'search', query: 'DeepSeek 发布 2026年12月 模型 开源', official: false },
  { id: 'moonshot', name: '月之暗面', kind: 'search', query: '月之暗面 Kimi 发布 2026年12月', official: false },
  { id: 'qwen', name: '通义千问', kind: 'search', query: '阿里 通义千问 Qwen 发布 2026年12月', official: false },
  { id: 'meta', name: 'Meta AI', kind: 'search', query: 'Meta AI Llama blog announcement December 2026', official: false },
  { id: 'xai', name: 'xAI', kind: 'search', query: 'xAI Grok news December 2026', official: false },
];

/* ---------------- 抓取工具 ---------------- */

async function httpText(url, timeoutMs = 20000) {
  // 官方源偶发超时：重试一次
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
        signal: ctl.signal,
        redirect: 'follow'
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

const strip = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function parseRss(xml) {
  const out = [];
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  for (const it of items) {
    const pick = tag => {
      const m = it.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
      return m ? strip(m[1]) : '';
    };
    const link = (it.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || pick('link') || '';
    // pubDate 在 <item> 之外（RSS 2.0 的 <dc:date> / <pubDate> 是 item 内），先取 item 内，标记为未更新时间
    const dateRaw = pick('pubDate') || pick('published') || pick('updated') || pick('dc:date');
    const dt = dateRaw ? new Date(dateRaw) : null;
    const date = dt && !Number.isNaN(dt.getTime()) ? dt.toISOString().slice(0, 10) : '';
    out.push({ title: pick('title'), url: link.trim(), date, summary: (pick('description') || pick('summary') || pick('content')).slice(0, 400) });
  }
  return out.filter(x => x.title && x.url);
}

/** Anthropic /news：列表行是 <li data-listing-row>，标题 <h3>、链接 /news/<slug>、日期 <time>Dec 16, 2026</time> */
function anthropicParse(html) {
  const clean = String(html || '')
    .replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
  const rows = clean.match(/<li[^>]*data-listing-row[^>]*>[\s\S]*?<\/li>/g) || [];
  const out = [];
  for (const r of rows) {
    const href = (r.match(/href="(\/news\/[^"#?]+)"/) || [])[1];
    if (!href || href === '/news/announcements') continue;
    const title = strip((r.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || '');
    const dm = r.match(/<time[^>]*>([^<]+)<\/time>/);
    const date = dm ? isoFromEnDate(dm[1]) : '';
    const p = strip((r.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
    if (title && date) out.push({ title, url: 'https://www.anthropic.com' + href, date, summary: p.slice(0, 260) });
  }
  const seen = new Set();
  return out.filter(x => { const k = x.url + '|' + x.date; if (seen.has(k)) return false; seen.add(k); return true; });
}

function isoFromEnDate(s) {
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const full = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  const m = String(s || '').match(/([A-Za-z]+)\.?\s+(\d{1,2}),\s+(\d{4})/);
  if (!m) return '';
  const w = m[1].toLowerCase();
  let mo = full.indexOf(w);
  if (mo < 0) mo = months.indexOf(w.slice(0, 3));
  if (mo < 0) return '';
  return `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

function daysAgo(n) {
  const d = new Date(Date.now() - n * 86400000);
  return d.toISOString().slice(0, 10);
}

/* ---------------- 抓取主流程 ---------------- */

async function fetchAll({ days = 7 } = {}) {
  const cutoff = daysAgo(days);
  const results = [];

  const rssSources = SOURCES.filter(s => s.kind === 'rss' || s.kind === 'html');
  const searchSources = SOURCES.filter(s => s.kind === 'search');

  // —— 官方源：并行抓取，失败不传染 ——
  const official = await Promise.allSettled(rssSources.map(async s => {
    const body = await httpText(s.url);
    let items = s.kind === 'rss' ? parseRss(body) : s.parse(body);
    // OpenAI 的 RSS 摘要只带部分 pubDate；对返回条目做一次限长
    return items.filter(it => !it.date || it.date >= cutoff).slice(0, 6)
      .map(it => ({ source: s.name, sourceId: s.id, official: s.official, ...it }));
  }));
  official.forEach((r, i) => {
    const s = rssSources[i];
    if (r.status === 'fulfilled') results.push(...r.value);
    else results.push({ source: s.name, sourceId: s.id, error: String(r.reason && r.reason.message || r.reason), dayCutoff: cutoff });
  });

  // —— 搜索通道：只做线索（中文实验室、HN/媒体交叉验证）——
  const settled = await Promise.allSettled(searchSources.map(async s => {
    const r = await searchMulti([s.query], {});
    const items = (r && r[0] && r[0].results) || [];
    return items.slice(0, 3).map(it => ({
      source: s.name, sourceId: s.id, official: false, hint: true,
      title: it.title, url: it.url, date: (it.date || '').slice(0, 10),
      summary: (it.text || '').slice(0, 240)
    }));
  }));
  settled.forEach((r, i) => {
    const s = searchSources[i];
    if (r.status === 'fulfilled') results.push(...r.value);
    else results.push({ source: s.name, sourceId: s.id, error: String(r.reason && r.reason.message || r.reason) });
  });

  return results;
}

/* ---------------- 成稿解析 / commit ---------------- */

function parseFrontmatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  const body = m ? src.slice(m[0].length) : src;
  const date = m && (m[1].match(/^date:\s*(.+)$/m) || [])[1];
  return { date: date ? date.trim() : '', body };
}

/** 解析 `## 🧪 大模型实验室动态` 节里的 ### 条目 */
function parseLabsSection(md) {
  const { date, body } = parseFrontmatter(md);
  const sec = body.split(/^## /m).find(s => /大模型实验室动态|Labs/.test(s.split('\n')[0] || ''));
  if (!sec) return { date, items: [] };
  const blocks = [];
  let cur = null;
  for (const line of sec.split('\n')) {
    const h = line.match(/^###\s+(.+)$/);
    if (h) { cur = { heading: h[1], lines: [] }; blocks.push(cur); }
    else if (cur) cur.lines.push(line);
  }
  const items = blocks.map(b => {
    const m = b.heading.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*(.*)$/);
    if (!m) return null;
    // 原文链接：[原文](url) 出现在标题行（master 链接 = 官方原文），否则回退为标题链接
    const om = b.heading.match(/\[原文\]\((https?:\/\/[^)]+)\)/);
    const metaClean = b.heading.slice(m[0].indexOf(m[3])).replace(/\[原文\]\([^)]+\)/, '').trim();
    const item = { title: m[1], url: m[2], originalUrl: om ? om[1] : m[2], meta: metaClean, fields: {} };
    for (const line of b.lines) {
      const fm = line.match(/^\*\*(来源|要点|为什么值得看)\*\*[：:]\s*(.+)$/);
      if (fm) item.fields[fm[1]] = fm[2];
    }
    return item;
  }).filter(Boolean);
  return { date, items };
}

function commitLabs(mdPath) {
  const md = fs.readFileSync(mdPath, 'utf8');
  const { date, items } = parseLabsSection(md);
  if (!items.length) { console.log('无 labs 条目可登记:', mdPath); return 0; }
  let data = { meta: { schema_version: 1, updated_at: date, note: '大模型实验室动态归档：首次出现(first_seen) / 最近一次(last_seen) / 出现次数(times)' }, items: [] };
  try { data = JSON.parse(fs.readFileSync(LABS_FILE, 'utf8')); } catch {}
  const map = new Map(data.items.map(x => [x.url, x]));
  for (const it of items) {
    const src = (it.fields['来源'] || '').replace(/^\s+|\s+$/g, '');
    if (map.has(it.url)) {
      const e = map.get(it.url);
      e.last_seen = date;
      e.times = (e.times || 1) + 1;
      e.title = it.title;
      if (it.originalUrl) e.original_url = it.originalUrl;
    } else {
      map.set(it.url, { title: it.title, url: it.url, original_url: it.originalUrl || it.url, source: src.split('·')[0].trim(), date: (it.meta.match(/\d{2}-\d{2}/) || [''])[0], first_seen: date, last_seen: date, times: 1 });
    }
  }
  data.items = [...map.values()].sort((a, b) => (b.last_seen || '').localeCompare(a.last_seen || ''));
  data.meta.updated_at = date;
  fs.mkdirSync(path.dirname(LABS_FILE), { recursive: true });
  fs.writeFileSync(LABS_FILE, JSON.stringify(data, null, 2) + '\n');
  console.log(`已登记 ${items.length} 条，labs.json 现有 ${data.items.length} 条`);
  return items.length;
}

/** 解析成稿里 labs 节 → 渲染为 HTML（build-html.js 也可以直接调） */
function renderLabs(title, lines) {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = text => {
    let s = esc(text)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return s;
  };
  const count = (title.match(/(\d+)\s*条/) || [])[1] || '';
  let html = `<section class="domain labs">\n<h2><span class="num">🧪</span>大模型实验室动态`
    + (count ? `<span class="count">${esc(count)} 条</span>` : '') + `</h2>\n`;

  const blocks = [];
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^###\s+(.+)$/);
    if (h) { cur = { heading: h[1], lines: [] }; blocks.push(cur); }
    else if (cur) cur.lines.push(line);
  }
  const items = blocks.map(b => {
    const m = b.heading.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*(.*)$/);
    if (!m) return null;
    // meta 形如「OpenAI · 12-11 · [原文](url)」：第一个字段是厂商，第二个是日期，第三个是原文链接
    const om = b.heading.match(/\[原文\]\((https?:\/\/[^)]+)\)/);
    const metaClean = b.heading.slice(m[0].indexOf(m[3])).replace(/\[原文\]\([^)]+\)/, '').trim();
    const seg = metaClean.split('·').map(x => x.trim()).filter(Boolean);
    const it = { title: m[1], url: m[2], originalUrl: om ? om[1] : m[2], meta: metaClean, src: seg[0] || '', date: seg[1] || '', fields: {} };
    for (const l of b.lines) {
      const fm = l.match(/^\*\*(来源|要点|为什么值得看)\*\*[：:]\s*(.+)$/);
      if (fm) it.fields[fm[1]] = fm[2];
    }
    return it;
  }).filter(Boolean);

  html += '<div class="entry-grid">';
  for (const it of items) {
    const stageList = ['课前备课', '课堂互动', '课后批改', '学情分析', '教研与迭代', '家长沟通'].filter(s => (it.fields['为什么值得看'] || '').includes(s));
    html += '<article class="entry entry-lab" data-kind="lab" data-stages="' + esc(stageList.join(',')) + '">\n';
    html += '<div class="entry-head"><a class="entry-repo" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + '</a><div class="entry-meta">';
    if (stageList.length) html += `<span class="m-stages">${stageList.map(s => `<span class="m-stage">${esc(s)}</span>`).join('')}</span>`;
    if (it.src) html += `<span class="m-source">${esc(it.src)}</span> `;
    if (it.date) html += `<span class="m-signal lab-date">${inline(it.date)}</span>`;
    html += `<a class="m-orig" href="${esc(it.originalUrl)}" target="_blank" rel="noopener noreferrer">原文 ↗</a>`;
    html += '</div></div>\n';
    if (it.fields['要点']) html += `<p class="entry-field"><span class="flabel">要点</span>${inline(it.fields['要点'])}</p>\n`;
    if (it.fields['为什么值得看']) html += `<p class="entry-field usecase"><span class="flabel">为什么值得看</span>${inline(it.fields['为什么值得看'])}</p>\n`;
    html += '</article>\n';
  }
  if (items.length) html += '</div>\n';
  for (const line of lines) {
    if (line.startsWith('>')) {
      const t = line.replace(/^>\s*/, '');
      const mm = t.match(/^\*\*判断\*\*[：:]\s*(.+)$/);
      html += mm
        ? `<blockquote class="verdict"><span class="tag">判断</span>${inline(mm[1])}</blockquote>\n`
        : `<blockquote>${inline(t)}</blockquote>\n`;
    }
  }
  return html + '</section>\n';
}

/* ---------------- CLI ---------------- */

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');

  if (args.includes('--fetch')) {
    const di = args.indexOf('--days');
    const days = di >= 0 ? Number(args[di + 1]) : 7;
    let rows = await fetchAll({ days });
    rows = dedupe(rows);
    if (json) return console.log(JSON.stringify({ days, cutoff: daysAgo(days), rows }, null, 2));
    const groups = new Map();
    for (const r of rows) {
      const k = (r.error ? '⚠ ' : r.official ? '● ' : '○ ') + r.source;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    for (const [k, list] of groups) {
      console.log(`\n${k}  (${list.length})`);
      for (const r of list) {
        if (r.error) { console.log('  抓取失败:', r.error); continue; }
        console.log(`  - ${r.date || '??'}  ${r.title}`);
        console.log(`    ${r.url}`);
        if (r.summary) console.log('    ' + r.summary.replace(/\s+/g, ' ').slice(0, 150) + '…');
      }
    }
    console.log('\n图例：● 官方源（RSS/官网）  ○ 搜索线索（未回源，写稿前必须核验）  ⚠ 抓取失败');
    return;
  }

  if (args.includes('--commit')) {
    const f = args[args.indexOf('--commit') + 1];
    if (!f) throw new Error('用法: --commit record/YYYY-MM-DD.md');
    return commitLabs(path.resolve(f));
  }

  if (args.includes('--stats')) {
    let data;
    try { data = JSON.parse(fs.readFileSync(LABS_FILE, 'utf8')); } catch { return console.log('还没有 labs.json'); }
    console.log(`更新于 ${data.meta.updated_at} · 共 ${data.items.length} 条`);
    for (const x of data.items.slice(0, 20)) {
      console.log(`${x.date || x.first_seen}  [${x.times}x]  ${x.title}  ·  ${x.source}`);
    }
    return;
  }

  console.log(`用法:
  node scripts/labs.js --fetch [--days 7] [--json]   # 抓官网 + 搜索线索
  node scripts/labs.js --commit record/2026-12-17.md  # 登记成稿里的 labs 条目
  node scripts/labs.js --stats                        # 查看归档`);
}

if (require.main === module) main().catch(e => { console.error('错误:', e.message); process.exit(1); });

module.exports = { fetchAll, parseLabsSection, parseRss, anthropicParse, renderLabs, commitLabs, SOURCES, dedupe };

#!/usr/bin/env node
/**
 * DeepSeek 搜索通道
 *
 * 替代 DSH 内置的 web_search —— 后者的 key 存在 ~/.dsh/.credentials.yaml，
 * 那个 key 已失效（401）。本脚本直接使用 skill 自带的 .cos.env 凭据访问
 * DeepSeek 搜索端点，不依赖任何外部配置。
 *
 * 用法:
 *   node search.js "open source agent runtime"            # 单次查询
 *   node search.js --multi "harness" "memory" "ai tutor"  # 多组并行
 *   node search.js --json "query"                         # 输出原始 JSON
 *   node search.js --ping                                # 只测连通性
 *
 * 端点: POST https://api.deepseek.com/v1/tools/search
 * 请求: {"query": "..."}
 * 响应: {results: [{title, url, summary, snippet, date, site_name, authority}]}
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

/* ---------------- 配置 ---------------- */
function parseEnv(file) {
  const out = {};
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {}
  return out;
}

function loadConfig() {
  const cfg = { ...parseEnv(path.join(ROOT, '.cos.env')), ...process.env };
  const base = cfg.DEEPSEEK_SEARCH_BASE || 'https://api.deepseek.com/v1/tools';
  const key = cfg.DEEPSEEK_SEARCH_KEY || cfg.DEEPSEEK_API_KEY || '';
  if (!key) throw new Error('缺少搜索凭据：请在 .cos.env 中设置 DEEPSEEK_SEARCH_KEY');
  return { url: base.replace(/\/$/, '') + '/search', key };
}

/* ---------------- 搜索 ---------------- */
async function search(query, { limit = 10, timeoutMs = 30000 } = {}) {
  const { url, key } = loadConfig();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ query }),
      signal: ctl.signal
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let detail = text.slice(0, 200);
      try { detail = JSON.parse(text).error?.message || detail; } catch {}
      throw new Error(`HTTP ${res.status}: ${detail}`);
    }
    const data = await res.json();
    return (data.results || []).slice(0, limit).map(r => ({
      title: r.title || '',
      url: r.url || '',
      // summary 通常远长于 snippet，优先用长的
      text: (r.summary && r.summary.length > (r.snippet || '').length) ? r.summary : (r.snippet || ''),
      date: (r.date || '').slice(0, 10),
      site: r.site_name || '',
      authority: r.authority ?? null
    }));
  } finally {
    clearTimeout(timer);
  }
}

/** 多组查询并行 */
async function searchMulti(queries, opts = {}) {
  const settled = await Promise.allSettled(queries.map(q => search(q, opts)));
  return queries.map((q, i) => ({
    query: q,
    ok: settled[i].status === 'fulfilled',
    results: settled[i].status === 'fulfilled' ? settled[i].value : [],
    error: settled[i].status === 'rejected' ? String(settled[i].reason.message || settled[i].reason) : null
  }));
}

/* ---------------- CLI ---------------- */
async function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const ping = args.includes('--ping');
  const multi = args.includes('--multi');
  const queries = args.filter(a => !a.startsWith('--'));

  if (ping) {
    try {
      const r = await search('test', { limit: 1 });
      console.log('搜索通道: 正常');
      console.log('  返回条数:', r.length);
      if (r[0]) console.log('  样例:', r[0].title.slice(0, 60));
    } catch (e) {
      console.error('搜索通道: 不可用 —', e.message);
      process.exit(1);
    }
    return;
  }

  if (!queries.length) {
    console.error('用法: node search.js [--multi] [--json] "query" ...');
    process.exit(1);
  }

  if (multi) {
    const out = await searchMulti(queries);
    if (json) return console.log(JSON.stringify(out, null, 2));
    let fail = 0;
    for (const r of out) {
      if (!r.ok) { console.error(`✗ ${r.query}: ${r.error}`); fail++; continue; }
      console.log(`\n## ${r.query}  (${r.results.length} 条)`);
      for (const x of r.results) {
        console.log(`  - ${x.title}`);
        console.log(`    ${x.url}  ${x.date ? '· ' + x.date : ''}`);
        if (x.text) console.log(`    ${x.text.replace(/\s+/g, ' ').slice(0, 160)}…`);
      }
    }
    if (fail) process.exit(1);
    return;
  }

  const q = queries.join(' ');
  const results = await search(q);
  if (json) return console.log(JSON.stringify(results, null, 2));
  console.log(`## ${q}  (${results.length} 条)\n`);
  for (const x of results) {
    console.log(`- ${x.title}`);
    console.log(`  ${x.url}  ${x.date ? '· ' + x.date : ''}`);
    if (x.text) console.log(`  ${x.text.replace(/\s+/g, ' ').slice(0, 200)}…`);
    console.log('');
  }
}

if (require.main === module) {
  main().catch(e => { console.error('错误:', e.message); process.exit(1); });
}

module.exports = { search, searchMulti, loadConfig };

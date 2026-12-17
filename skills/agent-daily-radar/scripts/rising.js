#!/usr/bin/env node
/**
 * 新势力候选筛选
 *
 * 按 references/rising.md 的三条硬标准，对候选仓库做机械判定：
 *   1. 时间新：created 在 90 天内，或近 7 天增幅 > 总星数 15%
 *   2. 体量小：star < 5k，或 star < 15k 且近 7 天增幅 > 30%
 *   3. 有差异点：脚本无法判断，需人工/模型补
 *
 * 数据来源：先 ungh（不限额），失败退 api.github.com。
 * 星数历史来自 assets/entities.json 的 stars_history（同一数据源原则）。
 *
 * 用法:
 *   node rising.js owner/repo [owner/repo ...]     # 判定指定仓库
 *   node rising.js --stdin                          # 从 stdin 读 owner/repo 列表
 *   node rising.js --json owner/repo                # 结构化输出
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ENTITIES = path.join(ROOT, 'assets', 'entities.json');

const NOW = Date.now();
const DAY = 86400000;

const STARS_SMALL = 5000;        // 绝对小
const STARS_MEDIUM = 15000;      // 中型上限
const CREATED_DAYS = 90;         // 创建于 90 天内算新
const GROWTH_VS_TOTAL = 0.15;    // 近 7 天增幅 > 总星数 15%
const GROWTH_FAST = 0.30;        // 中型项目近 7 天增幅 > 30%

function loadHistory() {
  try {
    const d = JSON.parse(fs.readFileSync(ENTITIES, 'utf8'));
    const map = {};
    for (const e of d.entities || []) {
      if (Array.isArray(e.stars_history) && e.stars_history.length) {
        map[e.full_name] = e.stars_history;
      }
    }
    return map;
  } catch { return {}; }
}

/** 从 stars_history 算近 7 天增量；不足两条快照返回 null */
function growth7d(history) {
  if (!history || history.length < 2) return null;
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const latestTs = Date.parse(latest.date);
  if (!Number.isFinite(latestTs)) return null;
  // 找最接近 latest - 7d 的那条
  let before = null;
  for (const h of sorted.slice(0, -1)) {
    const ts = Date.parse(h.date);
    if (Number.isFinite(ts) && latestTs - ts >= 6 * DAY) before = h;
  }
  if (!before) before = sorted[sorted.length - 2];
  const days = (latestTs - Date.parse(before.date)) / DAY;
  if (!(days > 0)) return null;
  return {
    current: latest.stars,
    previous: before.stars,
    delta: latest.stars - before.stars,
    days: Math.round(days),
    from: before.date,
    to: latest.date
  };
}

async function ungh(name) {
  try {
    const res = await fetch('https://ungh.cc/repos/' + name, {
      headers: { 'User-Agent': 'agent-radar' },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return null;
    const j = await res.json();
    const r = j.repo;
    if (!r) return null;
    return {
      full_name: r.repo,
      stars: r.stars,
      forks: r.forks,
      created: (r.createdAt || '').slice(0, 10),
      pushed: (r.pushedAt || '').slice(0, 10),
      description: (r.description || '').slice(0, 200),
      source: 'ungh'
    };
  } catch { return null; }
}

async function api(name) {
  try {
    const res = await fetch('https://api.github.com/repos/' + name, {
      headers: { 'User-Agent': 'agent-radar', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return null;
    const r = await res.json();
    return {
      full_name: r.full_name,
      stars: r.stargazers_count,
      forks: r.forks_count,
      created: (r.created_at || '').slice(0, 10),
      pushed: (r.pushed_at || '').slice(0, 10),
      description: (r.description || '').slice(0, 200),
      license: r.license?.spdx_id || null,
      open_issues: r.open_issues_count,
      source: 'api'
    };
  } catch { return null; }
}

async function fetchRepo(name) {
  return (await ungh(name)) || (await api(name));
}

/** 按三条标准判定 */
function judge(repo, history) {
  const reasons = [];
  const blockers = [];

  const createdTs = Date.parse(repo.created);
  const ageDays = Number.isFinite(createdTs) ? Math.floor((NOW - createdTs) / DAY) : null;
  const g = growth7d(history);

  // --- 标准 1：时间新 ---
  const isNewByDate = ageDays !== null && ageDays <= CREATED_DAYS;
  const isNewByGrowth = g && repo.stars > 0 && g.delta / Math.max(g.previous, 1) >= GROWTH_VS_TOTAL;
  const timeOK = isNewByDate || isNewByGrowth;
  if (!timeOK) {
    blockers.push(`创建 ${ageDays} 天，且近 7 天无显著增幅`);
  } else if (isNewByDate) {
    reasons.push(`创建 ${ageDays} 天内`);
  } else {
    reasons.push(`近 ${g.days} 天涨 ${g.delta}★（Δ${g.previous}→${g.current}）`);
  }

  // --- 标准 2：体量小 ---
  const growthRatio = g && g.previous > 0 ? g.delta / g.previous : null;
  const smallOK =
    repo.stars < STARS_SMALL ||
    (repo.stars < STARS_MEDIUM && growthRatio !== null && growthRatio >= GROWTH_FAST);
  if (!smallOK) {
    blockers.push(`★${repo.stars} 已超过小体量上限（或增速不足 ${GROWTH_FAST * 100}%）`);
  } else {
    reasons.push(`★${repo.stars}`);
  }

  // --- 标准 3：差异点（脚本不判，标记待补） ---
  const needsDiff = true;

  return {
    ...repo,
    ageDays,
    growth: g,
    qualified: timeOK && smallOK,
    timeOK,
    smallOK,
    needsDiff,
    reasons,
    blockers,
    // 产出时的元信息行
    meta: [
      `★${repo.stars}`,
      ageDays !== null ? `创建 ${ageDays} 天` : null,
      g ? `${g.delta >= 0 ? '+' : ''}${g.delta}★ 近 ${g.days} 天` : null
    ].filter(Boolean).join(' · ')
  };
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const useStdin = args.includes('--stdin');
  let names = args.filter(a => !a.startsWith('--'));

  if (useStdin) {
    const buf = fs.readFileSync(0, 'utf8');
    names = names.concat(buf.split('\n').map(s => s.trim()).filter(Boolean));
  }
  // 去重、过滤合法 owner/repo 形态
  names = [...new Set(names.filter(n => /^[\w.-]+\/[\w.-]+$/.test(n)))];

  if (!names.length) {
    console.error('用法: node rising.js [--json] [--stdin] owner/repo ...');
    process.exit(1);
  }

  const history = loadHistory();
  const results = [];
  for (const n of names) {
    const repo = await fetchRepo(n);
    if (!repo) { results.push({ full_name: n, qualified: false, error: '拉取失败', blockers: ['仓库不存在或网络失败'] }); continue; }
    results.push(judge(repo, history[n]));
    await new Promise(r => setTimeout(r, 150));
  }

  if (json) return console.log(JSON.stringify(results, null, 2));

  const pass = results.filter(r => r.qualified);
  const fail = results.filter(r => !r.qualified);

  if (pass.length) {
    console.log(`\n✓ 符合新势力标准（${pass.length} 个，还需人工确认「差异点」）\n`);
    for (const r of pass) {
      console.log(`  ${r.full_name}  ${r.meta}`);
      if (r.description) console.log(`    ${r.description.slice(0, 110)}`);
      console.log(`    理由: ${r.reasons.join('；')}`);
      console.log('');
    }
  }
  if (fail.length) {
    console.log(`✗ 不符合（${fail.length} 个）\n`);
    for (const r of fail) {
      console.log(`  ${r.full_name}: ${(r.blockers || [r.error]).join('；')}`);
    }
  }
  if (!pass.length) {
    console.log('\n本周无符合标准的新势力（不要降标准凑数）。');
  }
}

if (require.main === module) {
  main().catch(e => { console.error('错误:', e.message); process.exit(1); });
}

module.exports = { fetchRepo, judge, growth7d };

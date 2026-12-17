#!/usr/bin/env node
/**
 * 面试题召回（全网）
 *
 * 用 `scripts/search.js` 的 DeepSeek 通道，按「Agent 工程师」面试的真实考纲
 * 跑 6 个主题组 × 多组 query，产出候选题目清单，交给写稿与核实。
 *
 * 用法:
 *   node scripts/recall.js                # 全量召回（6 主题 × ~12 query）
 *   node scripts/recall.js --topic rag    # 只跑一个主题
 *   node scripts/recall.js --json         # 结构化输出（写稿/入库用）
 *   node scripts/recall.js --days 30      # 只看近 N 天（默认 30）
 */

const { search } = require('./search.js');

/* 考纲：6 个主题。每个主题给出「中文 + 英文 + 探针词」三类 query。 */
const TOPICS = {
  rag: {
    name: 'RAG 与检索',
    queries: [
      'AI 应用开发 面试 RAG 八股文 2026 面经',
      '大模型应用开发 面试题 RAG 分块 召回 重排 答案',
      'agent 工程师 面试 RAG evaluation rerank 面试题',
      'RAG 面试题 向量检索 BM25 混合检索 分块策略 2026',
      'RAG interview questions LLM engineer 2026 retrieval chunking rerank',
      '大模型 RAG 面经 知识库 检索增强生成 面试准备 2026',
      'advanced RAG techniques interview graphrag query rewriting hyde',
      'RAG 评估 RAGAS 忠实度 召回率 面试 怎么答'
    ]
  },
  memory: {
    name: '记忆与上下文工程',
    queries: [
      'AI agent 面试 记忆 上下文工程 八股文 2026',
      '大模型 agent 面试题 长期记忆 压缩 上下文窗口',
      'context engineering interview questions agent memory compaction',
      'agent memory interview questions long-term memory 2026',
      '上下文工程 面试 上下文管理 记忆分层 2026 面经',
      'agent 记忆 面试题 遗忘 冲突消解 2026',
      'prompt caching context window interview question LLM engineer',
      'agent 工程师 面经 记忆模块 怎么设计 2026'
    ]
  },
  harness: {
    name: 'Agent 运行时 / 循环与工具',
    queries: [
      'AI Agent 开发 面试题 工具调用 function calling 八股文 2026',
      'agent 面试 harness 运行时 ReAct 规划 工具调用 面经',
      '大模型面试 agent loop tool calling interview questions 2026',
      'LLM agent interview questions ReAct planning tool use 2026',
      'agent 工程师 面试 多智能体 编排 面试题 2026',
      'AI agent 面试 沙箱 权限 人机协作 human-in-the-loop 2026',
      '什么是 agent harness 面试 怎么回答 2026',
      'agent 面试题 MCP 协议 tool use 多轮 规划 2026'
    ]
  },
  context: {
    name: 'Prompt / 上下文窗口 / 微调',
    queries: [
      '大模型面试 prompt engineering 面试题 2026 面经',
      'LLM 面试 微调 LoRA SFT 面试题 2026',
      '大模型微调 面试题 RLHF DPO 面经 2026',
      'LLM interview questions prompt engineering few-shot chain of thought',
      'RAG vs fine-tuning interview question 2026',
      '上下文窗口 长上下文 面试题 LLM 2026 位置编码',
      'prompt 注入 提示注入 面试题 安全 2026 大模型',
      'agent 面试 prompt 缓存 KV cache 面试题 2026'
    ]
  },
  eval: {
    name: 'Agent 评测与可观测',
    queries: [
      'AI agent 评测 面试题 evaluation 2026 面经',
      'LLM evaluation interview questions benchmark 2026',
      'agent 测试 怎么评测 面试题 多轮任务 2026',
      '大模型 评估 面试 幻觉 对齐 eval 2026',
      'SWE-bench agent 面试 怎么测 2026',
      'agent observability tracing 面试题 2026',
      'LLM-as-judge 面试题 评估 面经 2026',
      '大模型应用 线上质量 评测集 面试 2026'
    ]
  },
  sysdesign: {
    name: '系统设计',
    queries: [
      'AI agent 系统设计 面试题 2026 面经',
      '大模型应用 系统设计 面试 智能客服 2026',
      'system design interview LLM agent 2026',
      'RAG 系统设计 面试题 架构 2026 面经',
      'agent 架构设计 面试 记忆 工具 权限 2026',
      '大模型应用开发 系统设计 面试 高并发 2026',
      'design a coding agent interview question 2026',
      'AI 应用架构师 面试 系统设计 2026 面经'
    ]
  }
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

function daysAgo(n) {
  const d = new Date(Date.now() - n * 86400000);
  return d.toISOString().slice(0, 10);
}

async function run({ topic = null, days = 30, limit = 8 } = {}) {
  const cutoff = daysAgo(days);
  const names = topic ? [topic] : Object.keys(TOPICS);
  const out = [];

  for (const key of names) {
    const t = TOPICS[key];
    if (!t) { console.error('未知主题:', key); continue; }
    const rows = [];
    for (const q of t.queries) {
      try {
        const rs = await search(q, { limit: 10, timeoutMs: 40000 });
        for (const r of rs) {
          const date = (r.date || '').slice(0, 10);
          if (date && date < cutoff) continue;
          rows.push({ topic: key, topicName: t.name, query: q, title: clean(r.title), url: r.url, date, site: r.site || '', text: clean(r.text).slice(0, 400) });
        }
        await sleep(250);
      } catch (e) {
        console.error(`✗ [${key}] ${q.slice(0, 30)}…: ${e.message}`);
      }
    }
    // 按 URL 去重，同主题内按 date 降序 + 命中 query 次数排序
    const map = new Map();
    for (const r of rows) {
      if (!r.url) continue;
      const k = r.url.replace(/#.*$/, '');
      if (!map.has(k)) map.set(k, { ...r, hits: 0, queries: [] });
      const e = map.get(k);
      e.hits++;
      if (!e.queries.includes(r.query)) e.queries.push(r.query);
      if (r.text.length > e.text.length) e.text = r.text;
    }
    const list = [...map.values()].sort((a, b) => (b.hits - a.hits) || String(b.date).localeCompare(String(a.date))).slice(0, limit);
    out.push({ topic: key, topicName: t.name, count: list.length, items: list });
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const ti = args.indexOf('--topic');
  const topic = ti >= 0 ? args[ti + 1] : null;
  const di = args.indexOf('--days');
  const days = di >= 0 ? Number(args[di + 1]) : 30;

  const res = await run({ topic, days });
  if (json) return console.log(JSON.stringify({ days, cutoff: daysAgo(days), topics: res }, null, 2));

  for (const t of res) {
    console.log(`\n## ${t.topicName}（${t.topic}）  ${t.count} 条候选`);
    for (const it of t.items) {
      console.log(`  - [${it.hits}x] ${it.date || '??'}  ${it.title}`);
      console.log(`    ${it.url}`);
      if (it.text) console.log('    ' + it.text.slice(0, 140) + '…');
    }
  }
  console.log('\n提示：候选 = 线索；成稿前必须打开原文核对，并标注来源。');
}

if (require.main === module) main().catch(e => { console.error('错误:', e.message); process.exit(1); });

module.exports = { run, TOPICS };

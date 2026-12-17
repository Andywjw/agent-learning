#!/usr/bin/env node
/**
 * 把生成的日报 HTML 上传到腾讯云 COS，供手机离线访问。
 *
 * 配置来源（按优先级）：
 *   1. 本 skill 目录下的 .cos.env
 *   2. 环境变量 OSS_SECRET_ID / OSS_SECRET_KEY / OSS_REGION / OSS_BUCKET / OSS_CDN_DOMAIN
 *   3. 参考项目 competency-path-ai/agent/.env 里的同名配置
 *
 * 用法:
 *   node upload-cos.js                 上传 record/html/ 下全部 HTML
 *   node upload-cos.js <file.html>     只传指定文件
 *   node upload-cos.js --latest        只传最新一期 + 索引
 *   node upload-cos.js --dry-run       只打印将要执行的操作
 *
 * 上传后的访问地址：{CDN_DOMAIN}/{prefix}/{key}
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const HTML_DIR = path.join(ROOT, 'record', 'html');
const APP_ROOT = path.resolve(ROOT, '../../..');

/* ---------------- 配置 ---------------- */

function parseEnvFile(file) {
  const out = {};
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {}
  return out;
}

/** 在若干候选位置查找 cos 配置 */
function resolveConfig() {
  const sources = [
    path.join(ROOT, '.cos.env'),
    path.join(ROOT, '.env'),
  ];
  // 参考项目
  const refCandidates = [
    path.resolve(APP_ROOT, 'code/competency-path-ai/agent/.env'),
    path.resolve(APP_ROOT, '../code/competency-path-ai/agent/.env'),
  ];
  sources.push(...refCandidates);

  let fileCfg = {};
  let from = '';
  for (const f of sources) {
    const c = parseEnvFile(f);
    if (c.OSS_SECRET_ID && c.OSS_SECRET_KEY) { fileCfg = c; from = f; break; }
  }

  const env = process.env;
  return {
    secretId: env.OSS_SECRET_ID || fileCfg.OSS_SECRET_ID || '',
    secretKey: env.OSS_SECRET_KEY || fileCfg.OSS_SECRET_KEY || '',
    region: env.OSS_REGION || fileCfg.OSS_REGION || '',
    bucket: env.OSS_BUCKET || fileCfg.OSS_BUCKET || '',
    cdn: (env.OSS_CDN_DOMAIN || fileCfg.OSS_CDN_DOMAIN || '').replace(/\/$/, ''),
    prefix: (env.OSS_KEY_PREFIX || fileCfg.OSS_KEY_PREFIX || 'agent-interview-radar').replace(/^\/|\/$/g, ''),
    from: from ? path.basename(path.dirname(from)) + '/' + path.basename(from) : '(env)'
  };
}

function loadCOS() {
  const candidates = [
    path.resolve(APP_ROOT, 'code/competency-path-ai/agent-runtime/pi-runtime/node_modules/cos-nodejs-sdk-v5'),
    path.resolve(APP_ROOT, '../code/competency-path-ai/agent-runtime/pi-runtime/node_modules/cos-nodejs-sdk-v5'),
    path.resolve(__dirname, '../node_modules/cos-nodejs-sdk-v5'),
    'cos-nodejs-sdk-v5'
  ];
  for (const c of candidates) {
    try { return require(c); } catch {}
  }
  throw new Error('找不到 cos-nodejs-sdk-v5');
}

/* ---------------- 上传 ---------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function putObject(cos, cfg, key, body, contentType) {
  return new Promise((resolve, reject) => {
    const del = cb => {
      // 先删后传：同名对象被覆盖时，部分 CDN 会继续返回旧缓存。
      // 删除后 CDN 立即回源，确保手机每天看到的是今天的内容。
      cos.deleteObject({ Bucket: cfg.bucket, Region: cfg.region, Key: key }, () => cb());
    };
    del(() => {
      cos.putObject({
        Bucket: cfg.bucket,
        Region: cfg.region,
        Key: key,
        Body: body,
        ContentType: contentType,
        // 固定 URL 每天更新，禁止 CDN 长期缓存
        CacheControl: 'no-cache, max-age=0, must-revalidate',
        Expires: 'Thu, 01 Jan 1970 00:00:00 GMT'
      }, (err, data) => err ? reject(err) : resolve(data));
    });
  });
}

/**
 * 上传「固定地址」的实时页 live.html。
 *
 * CDN 对普通覆盖写会长期沿用旧缓存（实测 index.html 更新后仍返回旧内容数小时），
 * 但对「删除后再创建」的对象会正确失效。因此固定入口走这条路：
 *   1. 删除 old → 等待 → 上传新对象
 *   2. 用带时间戳的注释确保内容哈希变化
 * 这样 https://.../agent-interview-radar/live.html 永远是当天最新内容。
 */
function putLive(cos, cfg, key, body, contentType) {
  return new Promise((resolve, reject) => {
    cos.deleteObject({ Bucket: cfg.bucket, Region: cfg.region, Key: key }, () => {
      // 删除后稍等，让 CDN 的删除动作先落到边缘节点
      setTimeout(() => {
        cos.putObject({
          Bucket: cfg.bucket,
          Region: cfg.region,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: 'no-cache, max-age=0, must-revalidate',
          Expires: 'Thu, 01 Jan 1970 00:00:00 GMT'
        }, (err, data) => err ? reject(err) : resolve(data));
      }, 1200);
    });
  });
}

async function upload(files, cfg, dryRun) {
  const COS = loadCOS();
  const cos = new COS({ SecretId: cfg.secretId, SecretKey: cfg.secretKey });
  const results = [];

  for (const f of files) {
    const base = path.basename(f);
    const key = `${cfg.prefix}/${base}`;
    const body = fs.readFileSync(f);
    const type = MIME[path.extname(f)] || 'application/octet-stream';
    const url = cfg.cdn ? `${cfg.cdn}/${key}` : `https://${cfg.bucket}.cos.${cfg.region}.myqcloud.com/${key}`;

    if (dryRun) {
      console.log(`[dry-run] ${base} → ${key} (${body.length} bytes)`);
      results.push({ file: base, key, url, ok: true, dryRun: true });
      continue;
    }
    try {
      await putObject(cos, cfg, key, body, type);
      console.log(`✓ ${base}  ${(body.length / 1024).toFixed(1)}KB`);
      results.push({ file: base, key, url, ok: true });
    } catch (e) {
      console.error(`✗ ${base}: ${e.message || e.code}`);
      results.push({ file: base, key, url, ok: false, error: e.message });
    }
  }
  return results;
}

/* ---------------- 主流程 ---------------- */

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');

  const cfg = resolveConfig();
  const missing = ['secretId', 'secretKey', 'region', 'bucket'].filter(k => !cfg[k]);
  if (missing.length) {
    console.error('COS 配置缺失: ' + missing.join(', '));
    console.error('请在 skills/agent-daily-radar/.cos.env 中配置，或设置对应环境变量。');
    process.exit(1);
  }

  const explicit = args.find(a => a.endsWith('.html'));
  let files;
  if (explicit) {
    files = [path.resolve(explicit)];
  } else {
    if (!fs.existsSync(HTML_DIR)) {
      console.error('还没有生成 HTML，先运行: node scripts/build-html.js --all --index');
      process.exit(1);
    }
    files = fs.readdirSync(HTML_DIR)
      .filter(f => f.endsWith('.html'))
      .sort()
      .map(f => path.join(HTML_DIR, f));

    if (args.includes('--latest')) {
      // 只传最新的日报 + 索引
      const dates = files.filter(f => /\d{4}-\d{2}-\d{2}\.html$/.test(f));
      const idx = files.find(f => f.endsWith('index.html'));
      files = [dates.sort().pop(), idx].filter(Boolean);
    }
  }

	if (!files.length) {
		console.error('没有可上传的文件');
		process.exit(1);
	}

  // ---- 日期化索引：绕开 CDN 对同名文件的缓存 ----
  // CDN 对 index.html 会沿用旧的 max-age 缓存，导致手机看到昨日内容。
  // 因此每次额外产出一份带日期的索引副本（URL 每天不同，必然回源）。
  const date = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); // Asia/Shanghai
  const indexPath = path.join(HTML_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    const datedIndex = path.join(HTML_DIR, `index-${date}.html`);
    fs.copyFileSync(indexPath, datedIndex);
    files.push(datedIndex);
    console.log(`日期化索引: index-${date}.html`);
  }

  console.log(`COS: ${cfg.bucket} @ ${cfg.region}  前缀: ${cfg.prefix}`);
  console.log(`配置来源: ${cfg.from}`);
  console.log(`上传 ${files.length} 个文件${dryRun ? '（dry-run）' : ''}...\n`);

  const results = await upload(files, cfg, dryRun);
  const ok = results.filter(r => r.ok).length;

  // ---- 固定入口 live.html：手机每天打开这一个链接即可 ----
  const liveIndexSrc = path.join(HTML_DIR, "index.html");
  let liveUrl = null;
  if (fs.existsSync(liveIndexSrc) && !dryRun) {
    const COS = loadCOS();
    const cos = new COS({ SecretId: cfg.secretId, SecretKey: cfg.secretKey });
    const html = fs.readFileSync(liveIndexSrc, 'utf8');
    const stamped = html.replace('</head>', `<!-- live:${new Date().toISOString()} -->\n</head>`);
    try {
      await putLive(cos, cfg, `${cfg.prefix}/live.html`, stamped, MIME['.html']);
      liveUrl = cfg.cdn
        ? `${cfg.cdn}/${cfg.prefix}/live.html`
        : `https://${cfg.bucket}.cos.${cfg.region}.myqcloud.com/${cfg.prefix}/live.html`;
      console.log(`✓ live.html（固定入口，已强制刷新）`);
    } catch (e) {
      console.error(`✗ live.html: ${e.message || e.code}`);
    }
  }

  console.log(`\n完成: ${ok}/${results.length}`);
  if (cfg.cdn) {
    console.log('\n========================================');
    console.log('  📱 手机固定入口（收藏这个，每天打开）');
    console.log('========================================\n');
    if (liveUrl) {
      console.log('  ' + liveUrl + '\n');
      console.log('  ↑ 这个地址永远指向最新一期，内容每天更新，不用换链接。\n');
    }
    const dated = results.filter(r => /index-\d{4}-\d{2}-\d{2}\.html$/.test(r.file)).sort().pop();
    const latest = results.filter(r => /\d{4}-\d{2}-\d{2}\.html$/.test(r.file)).sort().pop();
    console.log('  备用链接：');
    if (dated) console.log('    📚 今日快照: ' + dated.url);
    if (latest) console.log('    📄 当日日报: ' + latest.url);
  }

  if (ok !== results.length) process.exit(1);
}

async function run() {
  // 导出给外部调用（定时任务里可 require 使用）
  if (require.main === module) {
    main().catch(e => { console.error('上传失败:', e.message); process.exit(1); });
  }
}

run();

module.exports = { resolveConfig, upload, loadCOS, HTML_DIR };

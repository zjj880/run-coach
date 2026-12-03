import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { mergeStates } from '../src/sync.ts';

/** 局域网同步：电脑端生成 6 位配对码，手机在同一 Wi-Fi 下提交本机数据，服务端合并后双方各存一份。 */

const pairingTtlMs = 5 * 60 * 1000;
const bodyLimit = 12 * 1024 * 1024;

export function createSyncStore() {
  let pairing = null;
  let attempts = 0;

  const cleanup = () => {
    if (pairing && pairing.expiresAt < Date.now()) pairing = null;
  };

  return {
    host(state, port) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      pairing = { code, hostState: state, port, expiresAt: Date.now() + pairingTtlMs, summary: null, joined: false };
      attempts = 0;
      return { code, port, expiresAt: new Date(pairing.expiresAt).toISOString(), urls: lanUrls(port) };
    },
    pairing() {
      cleanup();
      return pairing ? { code: pairing.code, expiresAt: new Date(pairing.expiresAt).toISOString(), joined: pairing.joined } : null;
    },
    join(code, phoneState) {
      cleanup();
      if (!pairing) throw Object.assign(new Error('配对码已过期，请在电脑上重新生成。'), { status: 410 });
      if (pairing.code !== String(code ?? '').trim()) {
        attempts += 1;
        if (attempts > 20) { pairing = null; throw Object.assign(new Error('配对码错误次数过多，已失效，请重新生成。'), { status: 429 }); }
        throw Object.assign(new Error('配对码不正确，请核对电脑上显示的 6 位数字。'), { status: 403 });
      }
      const merged = mergeStates(pairing.hostState, phoneState);
      pairing.hostState = merged.state;
      pairing.summary = merged.summary;
      pairing.joined = true;
      return { summary: merged.summary, state: merged.state };
    },
    fetch() {
      cleanup();
      if (!pairing) throw Object.assign(new Error('没有进行中的配对，请重新生成配对码。'), { status: 410 });
      if (!pairing.joined) throw Object.assign(new Error('手机还没有连上来，请先在手机上完成同步。'), { status: 409 });
      const result = { summary: pairing.summary, state: pairing.hostState };
      pairing = null;
      return result;
    },
    cancel() {
      pairing = null;
      return { ok: true };
    },
  };
}

export function lanUrls(port) {
  const urls = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const entry of list ?? []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address)) continue;
      urls.push('http://' + entry.address + ':' + port);
    }
  }
  return urls;
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > bodyLimit) throw Object.assign(new Error('数据过大，请先精简后再同步。'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('请求内容不是有效 JSON。'), { status: 400 });
  }
}

/** 手机侧访问的局域网服务：只提供配对与合并，必须带正确的配对码。 */
export function createSyncLanServer(store, { port = 8093 } = {}) {
  const server = createServer(async (request, response) => {
    const send = (status, data) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(data));
    };
    if (request.method === 'OPTIONS') {
      response.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
      return response.end();
    }
    const route = request.method + ' ' + (request.url ?? '').split('?')[0];
    try {
      if (route === 'GET /sync/ping') return send(200, { ok: true, app: 'jiaowopao' });
      if (route === 'GET /sync/pair') {
        const url = new URL(request.url ?? '/', 'http://localhost');
        const code = (url.searchParams.get('code') ?? '').trim().slice(0, 6);
        const lanList = lanUrls(port);
        const html = pairPage(code, lanList);
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return response.end(html);
      }
      if (route === 'POST /sync/join') {
        const data = await readJson(request);
        if (!data?.code || !data?.state || typeof data.state !== 'object') throw Object.assign(new Error('缺少配对码或本机数据。'), { status: 400 });
        const result = store.join(data.code, data.state);
        return send(200, result);
      }
      send(404, { error: '找不到这个接口。' });
    } catch (error) {
      send(error.status ?? 500, { error: error.message ?? '同步失败，请重试。' });
    }
  });
  return { server, port, listen: () => new Promise((ready, failed) => {
    server.once('error', failed);
    server.listen(port, '0.0.0.0', () => ready(server.address().port));
  }) };
}

function pairPage(code, urls) {
  const safe = String(code ?? '').replace(/[^0-9]/g, '');
  const list = urls.map((item) => '<li><code>' + item.replace('http://', '') + '</code></li>').join('');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>交我跑 · 设备配对</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    background: #F7F1E8; color: #243747; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
  .card { width: min(92vw, 380px); background: #fff; border: 1px solid #DED3C5; border-radius: 18px; padding: 22px;
    box-shadow: 0 14px 40px rgba(36, 55, 71, 0.12); }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .muted { color: #6b7b82; font-size: 13px; line-height: 20px; margin: 0 0 14px; }
  .label { font-size: 12px; color: #8a938f; letter-spacing: 2px; margin: 14px 0 4px; }
  .code { font-size: 44px; font-weight: 800; letter-spacing: 10px; color: #A83B2D; margin: 0; }
  .addr { font-size: 14px; font-weight: 700; word-break: break-all; }
  ul { padding-left: 18px; margin: 6px 0; }
  code { background: #F3ECE3; border-radius: 6px; padding: 2px 6px; }
  button { width: 100%; margin-top: 14px; padding: 12px; border: 0; border-radius: 12px; background: #A83B2D;
    color: #fff; font-size: 15px; font-weight: 700; }
  .steps { font-size: 13px; line-height: 22px; color: #3c4b52; margin-top: 12px; }
</style></head>
<body><div class="card">
  <h1>交我跑 · 设备配对</h1>
  <p class="muted">在手机的「我的 → 设备同步 → 手机端」填入下面的地址和配对码，即可合并训练数据。</p>
  <div class="label">配对码</div>
  <p class="code" id="code">${safe || '------'}</p>
  <div class="label">电脑地址</div>
  <ul>${list || '<li>没有找到局域网地址，请确认电脑已连 Wi-Fi</li>'}</ul>
  <button onclick="copyCode()">复制配对码</button>
  <p class="steps">1. 点上面的按钮复制配对码<br/>2. 打开交我跑 → 我的 → 设备同步 → 手机端<br/>3. 填地址 + 粘贴配对码 → 连接并合并<br/>4. 手机和电脑需要在同一个 Wi-Fi</p>
</div>
<script>
function copyCode() {
  const text = document.getElementById('code').textContent.trim();
  if (navigator.clipboard) { navigator.clipboard.writeText(text).then(() => alert('已复制：' + text)); }
  else { prompt('手动复制配对码', text); }
}
</script></body></html>`;
}

/**
 * 参赛版（v0.11.7）守护检查：只读，不修改任何远程内容。
 * 任何 FAIL 都表示评委可能看到非提交版，需要人工介入（不要自行重新部署）。
 *
 * 用法：node scripts/check-submission.mjs
 */
const REPO = 'zjj880/run-coach';
const TAG = 'v0.11.7';
const FROZEN_BUNDLE = 'index-3376b3577abc78cb7e7cb46f0a55a72b.js';
const SITES = 'https://jiaowopao-demo-k4wmmap5w8q.qoder.zone/';
const PAGES = 'https://zjj880.github.io/run-coach/';
const POST = 'https://tianchi.aliyun.com/forum/post/1118920';
const ASSETS = [
  'Jiaowopao-Android-0.11.7.apk',
  'Jiaowopao-Windows-0.11.7-x64.zip',
  'Jiaowopao-Linux-0.11.7-x64.tar.gz',
  'jiaowopao-web-demo-0.11.7.zip',
  'jiaowopao-demo-video-0.11.7.mp4',
];

const results = [];
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

async function head(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(30000) });
    return { status: res.status, length: Number(res.headers.get('content-length') || 0) };
  } catch (error) {
    return { status: 0, error: error.message };
  }
}

async function bundleOf(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const html = await res.text();
    const found = [...new Set([...html.matchAll(/index-[a-z0-9]+\.js/g)].map((m) => m[0]))];
    return { status: res.status, bundles: found };
  } catch (error) {
    return { status: 0, error: error.message };
  }
}

async function main() {
  console.log(`参赛版守护检查  ${new Date().toISOString()}\n`);

  // 1) Qoder Sites
  const sites = await bundleOf(SITES);
  record('Qoder Sites 可访问', sites.status === 200, `HTTP ${sites.status}`);
  record('Qoder Sites 为 v0.11.7 构建', sites.bundles.includes(FROZEN_BUNDLE), sites.bundles.join(', ') || '未找到 bundle');
  const sitesDemo = await head(SITES + '?demo=1');
  record('Qoder Sites ?demo=1 可访问', sitesDemo.status === 200, `HTTP ${sitesDemo.status}`);

  // 2) GitHub Pages 备份站
  const pages = await bundleOf(PAGES);
  record('GitHub Pages 可访问', pages.status === 200, `HTTP ${pages.status}`);
  record('GitHub Pages 为 v0.11.7 构建', pages.bundles.includes(FROZEN_BUNDLE), pages.bundles.join(', ') || '未找到 bundle');

  // 3) Release 资产
  const release = await head(`https://github.com/${REPO}/releases/tag/${TAG}`);
  record(`Release ${TAG} 可访问`, release.status === 200, `HTTP ${release.status}`);
  for (const asset of ASSETS) {
    const info = await head(`https://github.com/${REPO}/releases/download/${TAG}/${asset}`);
    record(`资产可下载 ${asset}`, info.status === 200, `HTTP ${info.status}${info.length ? '  ' + (info.length / 1048576).toFixed(1) + ' MB' : ''}`);
  }

  // 4) 参赛帖
  const post = await head(POST);
  const postOk = post.status === 200 || post.status === 302; // 天池未登录会 302 到登录页
  record('参赛帖链接可达', postOk, `HTTP ${post.status}${post.status === 302 ? '（未登录跳转，属正常）' : ''}`);

  const failed = results.filter((item) => !item.ok);
  console.log(`\n汇总：${results.length - failed.length}/${results.length} 通过`);
  if (failed.length) {
    console.log('\n失败项（先记录，不要自行重新部署；由用户联系赛事官方确认）：');
    for (const item of failed) console.log(`  - ${item.name}: ${item.detail}`);
    process.exitCode = 1;
  } else {
    console.log('参赛版完好：评委打开的就是提交时的 v0.11.7。');
  }
}

main().catch((error) => {
  console.error('检查脚本异常：', error.message);
  process.exitCode = 1;
});

#!/usr/bin/env node
/**
 * Obsidian Prism Desktop — 确定性 Keynote 电影宣传片与封面图渲染器（零 npm 外部依赖）
 *
 * 工作流：
 * 1. 启动本地只读静态 HTTP 服务指向仓库根目录（解决 ES/Vendor 模块与相对路径加载）；
 * 2. 使用独立临时用户目录拉起 Edge Headless (--headless=new, WebGL2, 1920x1080)；
 * 3. 通过 Node v22 原生 WebSocket 与 Edge DevTools Protocol (CDP) 精确控制时间点并截图：
 *    - 截取 cover.html 输出 1920x1080 PNG 封面图与压缩版 docs/media/cover-keynote.jpg；
 *    - 逐帧驱动 stage.html 的 window.renderAt(t) (30fps × 52.3s = 1569 帧)，
 *      无损通过管道直喂 FFmpeg 与 keynote-bgm.wav 合成 1920x1080@30fps 成片 MP4。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(REPO_ROOT, 'promo', 'output');
const MEDIA_DIR = path.join(REPO_ROOT, 'docs', 'media');
const COVER_4X3_ONLY = process.argv.includes('--cover-4x3');

const EDGE_PATH = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p));

if (!EDGE_PATH) {
  throw new Error('未找到 Microsoft Edge (msedge.exe)');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

/**
 * 启动本地静态文件服务器供 Headless Edge 加载舞台与 vendor 引擎
 */
function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(REPO_ROOT, safeRel);
      if (!fullPath.startsWith(REPO_ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.statusCode = 404;
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

/**
 * 极简 CDP 客户端封装（基于 Node v22 原生 WebSocket）
 */
class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.eventListeners = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.eventListeners.has(msg.method)) {
        // 分发 CDP 事件（如 Runtime.exceptionThrown）
        for (const fn of this.eventListeners.get(msg.method)) {
          try { fn(msg.params); } catch {}
        }
      }
    });
  }

  on(method, fn) {
    if (!this.eventListeners.has(method)) this.eventListeners.set(method, []);
    this.eventListeners.get(method).push(fn);
  }

  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.ws.close(); } catch {}
  }
}

async function waitForPageTarget(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      // 优先选择初始化的 about:blank 标签页，避免命中意外弹出的页面
      const blankPage = list.find((t) => t.type === 'page' && t.url === 'about:blank' && t.webSocketDebuggerUrl);
      if (blankPage) return blankPage.webSocketDebuggerUrl;
      const anyPage = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (anyPage) return anyPage.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('等待 Headless Edge CDP 端口就绪超时');
}

async function evalUntilTrue(cdp, expr, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const res = await cdp.send('Runtime.evaluate', { expression: `Boolean(${expr})`, returnByValue: true });
    if (res?.result?.value === true) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`等待页面条件超时: ${expr}`);
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });

  const bgmPath = path.join(OUT_DIR, 'keynote-bgm.wav');
  if (!COVER_4X3_ONLY && !fs.existsSync(bgmPath)) {
    throw new Error(`缺少配乐文件，请先运行 make-keynote-bgm.py: ${bgmPath}`);
  }

  const { server, port: httpPort } = await startStaticServer();
  const cdpPort = 9422;
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cinema-edge-'));

  // 禁用扩展、同步弹窗与后台节流，确保无头舞台页始终处于前台激活状态且 rAF 不被挂起
  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--disable-extensions',
    '--disable-component-extensions-with-background-pages',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-features=EdgeSync,msEdgeAccountConsistency',
    '--window-size=1920,1080',
    '--force-device-scale-factor=1',
    '--hide-scrollbars',
    '--mute-audio',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${tmpProfile}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    const wsUrl = await waitForPageTarget(cdpPort);
    cdp = new CdpClient(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || JSON.stringify(params);
      console.error('[页面运行时异常]', desc);
    });
    await cdp.send('Page.bringToFront');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // 1. 渲染 4:3 (1600x1200) B站/社区封面图（支持 --cover-4x3 极速单渲）
    console.log('[1] 正在渲染 4:3 (1600x1200) Keynote 封面图...');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1600,
      height: 1200,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/promo/cinema/cover-4x3.html` });
    await cdp.send('Page.bringToFront');
    await evalUntilTrue(cdp, 'window.__coverReady');
    const cover4x3Shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const cover4x3PngPath = path.join(OUT_DIR, 'cover-keynote-4x3.png');
    fs.writeFileSync(cover4x3PngPath, Buffer.from(cover4x3Shot.data, 'base64'));
    console.log(`COVER_4X3_PNG_OK: ${cover4x3PngPath}`);

    const cover4x3JpgPath = path.join(MEDIA_DIR, 'cover-keynote-4x3.jpg');
    await new Promise((res, rej) => {
      const fp = spawn('ffmpeg', ['-y', '-i', cover4x3PngPath, '-q:v', '3', cover4x3JpgPath], { stdio: 'ignore' });
      fp.on('exit', (code) => (code === 0 ? res() : rej(new Error(`FFmpeg 4:3 封面转换失败 ${code}`))));
    });
    console.log(`COVER_4X3_JPG_OK: ${cover4x3JpgPath}`);

    if (COVER_4X3_ONLY) {
      return;
    }

    // 切回 1920x1080 渲染 16:9 封面与成片
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // 2. 渲染高点击率 16:9 发布会封面图 (1920x1080 PNG + JPEG)
    console.log('[1/2] 正在渲染 16:9 (1920x1080) 发布会封面图...');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/promo/cinema/cover.html` });
    await cdp.send('Page.bringToFront');
    await evalUntilTrue(cdp, 'window.__coverReady');
    const coverShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const coverPngPath = path.join(OUT_DIR, 'cover-keynote-1080p.png');
    fs.writeFileSync(coverPngPath, Buffer.from(coverShot.data, 'base64'));
    console.log(`COVER_PNG_OK: ${coverPngPath}`);

    const coverJpgPath = path.join(MEDIA_DIR, 'cover-keynote.jpg');
    await new Promise((res, rej) => {
      const fp = spawn('ffmpeg', ['-y', '-i', coverPngPath, '-q:v', '3', coverJpgPath], { stdio: 'ignore' });
      fp.on('exit', (code) => (code === 0 ? res() : rej(new Error(`FFmpeg 封面转换失败 ${code}`))));
    });
    console.log(`COVER_JPG_OK: ${coverJpgPath}`);

    // 2. 逐帧渲染 52.30s @ 30fps (1569 帧) 并以高质量 MJPEG 管道喂给 FFmpeg 合成 MP4
    console.log('[2/2] 正在逐帧渲染 1080p Keynote 宣传片 (共 1569 帧)...');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/promo/cinema/stage.html` });
    await cdp.send('Page.bringToFront');
    await evalUntilTrue(cdp, 'window.__cinemaReady');

    const outMp4Path = path.join(OUT_DIR, 'obsidian-prism-keynote-1080p.mp4');
    const ff = spawn('ffmpeg', [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', '30',
      '-i', '-',
      '-i', bgmPath,
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '17',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-shortest',
      outMp4Path,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffStderr = '';
    ff.stderr.on('data', (d) => { ffStderr = String(d); });

    const totalFrames = Math.round(52.30 * 30); // 1569 帧
    const tStart = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const fStart = Date.now();
      const tSec = f / 30;
      await cdp.send('Runtime.evaluate', {
        expression: `window.renderAt(${tSec.toFixed(5)})`,
        awaitPromise: true,
      });
      // 使用 quality=94 JPEG 截帧兼顾高画质与 4-5 倍管道传输编码速度
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
      const buf = Buffer.from(shot.data, 'base64');
      if (!ff.stdin.write(buf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if (f === 0) {
        console.log(`  第 0 帧渲染耗时: ${Date.now() - fStart}ms (${buf.length} bytes)`);
      } else if ((f + 1) % 60 === 0 || f === totalFrames - 1) {
        const elapsed = (Date.now() - tStart) / 1000;
        const fps = (f + 1) / Math.max(elapsed, 0.001);
        console.log(`  进度: ${f + 1}/${totalFrames} 帧 (${elapsed.toFixed(1)}s, 平均 ${fps.toFixed(1)} fps)`);
      }
    }

    ff.stdin.end();
    const exitCode = await new Promise((res) => ff.on('close', res));
    if (exitCode !== 0) {
      throw new Error(`FFmpeg 合成失败 exit=${exitCode}: ${ffStderr}`);
    }
    console.log(`KEYNOTE_MP4_OK: ${outMp4Path}`);
  } finally {
    if (cdp) cdp.close();
    try { edgeProc.kill(); } catch {}
    server.close();
    setTimeout(() => {
      try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
    }, 800);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

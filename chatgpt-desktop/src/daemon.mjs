/**
 * Obsidian Prism for ChatGPT Desktop — 轻量 CDP 注入守护进程
 *
 * 职责说明：
 * 1. 仅使用 Node 22 内置 http 与 WebSocket 连接本机 127.0.0.1:9341 调试端口。
 * 2. 将 vendor/ripple-core.js、vendor/prism-rim-canvas.js、vendor/motion-engine.js、
 *    vendor/animated-icons.js、vendor/vial-core.js、vendor/dual-mascot-rig.js、
 *    vendor/smooth-caret.js、vendor/crystal-prism-core.js 与 src/prism-chatgpt-client.js 按依赖顺序注入 ChatGPT 主页面。
 * 3. 通过 Page.addScriptToEvaluateOnNewDocument 保证刷新/重加载自动生效。
 * 4. 当 ChatGPT 桌面端完全关闭且 30 秒内未恢复时，自动干净退出，不留僵尸后台进程。
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const STATE_DIR = path.join(ROOT_DIR, 'state');
const PID_FILE = path.join(STATE_DIR, '.daemon.pid');
const LOG_FILE = path.join(STATE_DIR, 'daemon.log');

const CDP_PORT = Number(process.env.OP_CDP_PORT || 9341);
const POLL_MS = 2000;
const ORPHAN_EXIT_MS = 30000;

fs.mkdirSync(STATE_DIR, { recursive: true });

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    // 日志超过 512KB 时自动截断保留后半段，防止无限膨胀
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 524288) {
      const old = fs.readFileSync(LOG_FILE, 'utf8');
      fs.writeFileSync(LOG_FILE, old.slice(-131072), 'utf8');
    }
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch {
    // 忽略日志写入异常
  }
}

/**
 * 校验并写入单实例 PID 锁，避免同时运行多个重复守护进程
 */
function acquireSingletonLock() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const oldPid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
      if (Number.isInteger(oldPid) && oldPid > 0 && oldPid !== process.pid) {
        try {
          process.kill(oldPid, 0);
          log(`发现已运行的守护进程 PID=${oldPid}，当前进程退出`);
          process.exit(0);
        } catch {
          // 旧 PID 已失效，覆盖接管
        }
      }
    }
    fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');
  } catch (err) {
    log(`写入 PID 锁失败: ${err.message}`);
  }
}

function releaseLock() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const cur = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
      if (cur === process.pid) fs.unlinkSync(PID_FILE);
    }
  } catch {
    // 忽略释放锁错误
  }
}

process.on('exit', releaseLock);
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

/**
 * 拼装完整注入脚本文本（按依赖顺序加载独立视觉模块）
 */
function buildBundleScript() {
  // 按模块依赖顺序拼装：底层波场 -> 300Hz棱镜光边 -> 弹簧引擎 -> 矢量动效图标 -> 物理液位瓶 -> 交互宠物舞台 -> 平滑光标 -> 水晶棱镜滑块核心 -> 客户端宿主适配
  const files = [
    path.join(ROOT_DIR, 'vendor', 'ripple-core.js'),
    path.join(ROOT_DIR, 'vendor', 'prism-rim-canvas.js'),
    path.join(ROOT_DIR, 'vendor', 'motion-engine.js'),
    path.join(ROOT_DIR, 'vendor', 'animated-icons.js'),
    path.join(ROOT_DIR, 'vendor', 'vial-core.js'),
    path.join(ROOT_DIR, 'vendor', 'dual-mascot-rig.js'),
    path.join(ROOT_DIR, 'vendor', 'smooth-caret.js'),
    path.join(ROOT_DIR, 'vendor', 'crystal-prism-core.js'),
    path.join(ROOT_DIR, 'src', 'prism-chatgpt-client.js'),
  ];
  const parts = files.map((fp) => {
    const code = fs.readFileSync(fp, 'utf8');
    return `;\n// --- ${path.basename(fp)} ---\n${code}`;
  });
  return parts.join('\n');
}

/**
 * 通过本地 HTTP 查询 CDP 目标列表
 */
function fetchTargets(port) {
  return new Promise((resolve) => {
    const req = http.get(
      { host: '127.0.0.1', port, path: '/json/list', timeout: 2500 },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            const list = JSON.parse(body);
            resolve(Array.isArray(list) ? list : []);
          } catch {
            resolve([]);
          }
        });
      }
    );
    req.on('error', () => resolve([]));
    req.on('timeout', () => {
      req.destroy();
      resolve([]);
    });
  });
}

/**
 * 探测是否仍有带 --remote-debugging-port=9341 启动的 ChatGPT 进程
 */
function hasDebugChatGptProcess() {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `@(Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'" -EA SilentlyContinue | Where-Object { $_.CommandLine -match '--remote-debugging-port=${CDP_PORT}' }).Count`,
      ],
      { timeout: 4000, windowsHide: true },
      (err, stdout) => {
        if (err) return resolve(false);
        resolve(Number(String(stdout).trim()) > 0);
      }
    );
  });
}

/**
 * 建立单个 CDP WebSocket 会话并执行注入与断线重连管理
 */
const activeTargets = new Map();

function connectAndInject(target, bundleCode) {
  const wsUrl = target.webSocketDebuggerUrl;
  if (!wsUrl || activeTargets.has(target.id)) return;

  const ws = new WebSocket(wsUrl);
  let seq = 1;
  const pending = new Map();
  let closed = false;

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (closed || ws.readyState !== WebSocket.OPEN) {
        return reject(new Error('WebSocket not open'));
      }
      const id = seq++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 10000);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params }));
    });

  activeTargets.set(target.id, { ws, url: target.url });

  ws.addEventListener('message', (ev) => {
    try {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || 'CDP error'));
        else entry.resolve(msg.result);
      }
    } catch {
      // 忽略无法解析的 CDP 事件
    }
  });

  ws.addEventListener('open', async () => {
    try {
      await send('Page.enable');
      await send('Runtime.enable');
      // 注册页面刷新/导航后自动执行
      await send('Page.addScriptToEvaluateOnNewDocument', { source: bundleCode });
      // 立即注入当前已加载页面
      const evalRes = await send('Runtime.evaluate', {
        expression: bundleCode,
        returnByValue: true,
      });
      if (evalRes?.exceptionDetails) {
        log(`注入异常 (${target.id}): ${JSON.stringify(evalRes.exceptionDetails.text || evalRes.exceptionDetails)}`);
      } else {
        log(`已成功注入 ChatGPT 主页面 (${target.id} / ${target.url})`);
      }
    } catch (err) {
      log(`CDP 注入失败 (${target.id}): ${err.message}`);
    }
  });

  const cleanup = () => {
    if (closed) return;
    closed = true;
    for (const [, p] of pending) {
      clearTimeout(p.timer);
      p.reject(new Error('WebSocket closed'));
    }
    pending.clear();
    activeTargets.delete(target.id);
  };

  ws.addEventListener('close', cleanup);
  ws.addEventListener('error', cleanup);
}

async function main() {
  acquireSingletonLock();
  log(`守护进程启动 PID=${process.pid}，监听 CDP 端口 ${CDP_PORT}`);

  const bundleCode = buildBundleScript();
  let lastSeenAliveAt = Date.now();

  const tick = async () => {
    const targets = await fetchTargets(CDP_PORT);
    // 仅注入 ChatGPT 桌面端主页面（跳过第三方 iframe、worker 与登录弹窗）
    const mainPages = targets.filter(
      (t) =>
        t.type === 'page' &&
        typeof t.url === 'string' &&
        (t.url.startsWith('app://-/') || t.url.startsWith('https://chatgpt.com/')) &&
        t.webSocketDebuggerUrl
    );

    if (targets.length > 0) {
      lastSeenAliveAt = Date.now();
      for (const t of mainPages) {
        if (!activeTargets.has(t.id)) {
          connectAndInject(t, bundleCode);
        }
      }
      // 清理已消失目标的连接
      const liveIds = new Set(mainPages.map((t) => t.id));
      for (const [id, info] of activeTargets.entries()) {
        if (!liveIds.has(id)) {
          try { info.ws.close(); } catch {}
          activeTargets.delete(id);
        }
      }
    } else if (Date.now() - lastSeenAliveAt > ORPHAN_EXIT_MS) {
      const procAlive = await hasDebugChatGptProcess();
      if (!procAlive) {
        log('连续 30 秒未检测到带调试端口的 ChatGPT 进程，守护进程自动退出');
        process.exit(0);
      }
      lastSeenAliveAt = Date.now();
    }
  };

  await tick();
  setInterval(tick, POLL_MS);
}

main().catch((err) => {
  log(`主循环异常退出: ${err.stack || err.message}`);
  process.exit(1);
});

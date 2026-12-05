/**
 * Obsidian Prism Global — 桌面图标下层（Desktop-Under-Icons）专用渲染引擎
 *
 * 设计目的：
 * 1. 嵌入 Win11 24H2 Progman 树中的 SHELLDLL_DefView（桌面文件与图标层）严格下方、WorkerW 上方；
 * 2. 专门渲染桌面区域的光带显影、水波揭幕隐藏壁纸、2D 液态水波光环、WebGL2 字符流体波场与边缘极光；
 * 3. 不挂载任何可交互控件（宠物、液位瓶、浮标、抽屉与窗口边框均由顶层透明窗体负责）；
 * 4. 空闲及禁用时自动休眠清屏，确保零多余 GPU 占用。
 */
(function (root) {
  'use strict';

  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G || typeof document === 'undefined') return;

  const STORAGE_KEY = 'op-global-prism:v1';

  const IDS = {
    style: 'op-bd-style',
    auraCanvas: 'op-bd-aura-canvas',
    rippleCanvas: 'op-bd-ripple-canvas',
    revealCanvas: 'op-bd-reveal-canvas',
    waterCanvas: 'op-bd-water-canvas',
  };

  /**
   * 配色方案表（与 global-client.js 保持严格同步）
   */
  const PALETTES = {
    obsidian: {
      spectrum: 'neon',
      accent: '#7c5cff',
      accent2: '#22d3ee',
      accent3: '#f472b6',
      inkRgb: [138, 146, 168],
      waveRgb: [198, 218, 255],
      rippleColors: [[124, 92, 255], [34, 211, 238], [244, 114, 182], [96, 165, 250]],
    },
    aurora: {
      spectrum: 'iris',
      accent: '#38bdf8',
      accent2: '#a855f7',
      accent3: '#34d399',
      inkRgb: [132, 148, 172],
      waveRgb: [167, 139, 250],
      rippleColors: [[56, 189, 248], [168, 85, 247], [52, 211, 153], [251, 191, 36]],
    },
    cobalt: {
      spectrum: 'cobalt',
      accent: '#3b82f6',
      accent2: '#67e8f9',
      accent3: '#818cf8',
      inkRgb: [128, 146, 178],
      waveRgb: [124, 226, 255],
      rippleColors: [[59, 130, 246], [103, 232, 249], [129, 140, 248]],
    },
    amber: {
      spectrum: 'amber',
      accent: '#e07a5f',
      accent2: '#f59e0b',
      accent3: '#fb7185',
      inkRgb: [164, 144, 128],
      waveRgb: [251, 191, 36],
      rippleColors: [[224, 122, 95], [245, 158, 11], [251, 113, 133]],
    },
    emerald: {
      spectrum: 'neon',
      accent: '#10b981',
      accent2: '#2dd4bf',
      accent3: '#38bdf8',
      inkRgb: [124, 158, 148],
      waveRgb: [110, 231, 183],
      rippleColors: [[16, 185, 129], [45, 212, 191], [56, 189, 248]],
    },
  };

  /**
   * 默认配置项（首帧从 localStorage 读取，随后持续接收宿主转发的 syncConfig）
   */
  const DEFAULT_CONFIG = {
    enabled: true,
    palette: 'obsidian',
    accentTone: 'follow',
    auraOpacity: 24,
    rippleEnabled: true,
    waterRingEnabled: true,
    revealEnabled: true,
    revealShape: 'disc',
    revealScope: 'all',
    revealOpacity: 86,
    revealRadius: 360,
    revealDuration: 1500,
    revealTrailEnabled: true,
    revealTrailRadius: 110,
    revealTrailDuration: 750,
    typingRippleEnabled: true,
    typingRevealEnabled: true,
    typingRippleRadius: 125,
    imeClickRippleEnabled: false,
  };

  function loadInitialConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  let cfg = loadInitialConfig();

  // 宿主同步状态
  let hostState = {
    paused: false,
    suspendedFullscreen: false,
    desktopUnderIcons: true,
    desktopRule: 'full',
    maximizedCover: false,
    revealWallpaperUrl: '',
  };

  let auraHandle = null;
  let waveField = null;
  let glyphField = null;

  // 2D 液态水波与鼠标光晕状态
  const waterRings = [];
  let lastWaterMoveTs = 0;
  let prevMoveX = null;
  let prevMoveY = null;
  let lastMoveMs = 0;
  let lastMoveTs = 0;
  let lastPointerCss = { x: -9999, y: -9999 };
  const ptrAura = { x: 0, y: 0, radius: 245, strength: 0, active: false };

  // 隐藏壁纸点击揭幕与鼠标滑过光带队列与离屏缓存
  const revealRipples = [];
  const revealTrailPts = [];
  let lastTrailX = null;
  let lastTrailY = null;
  let revealBufCanvas = null;
  let revealCustomImg = null;
  let revealLoadedUrl = '';
  let revealBufDirty = true;
  let revealLastHadContent = false;
  let rippleLastHadContent = false;
  let waterLastHadContent = false;
  let lastWaveActivityTs = performance.now();
  let lastAuraDrawAt = 0;
  let lastIdleGlyphDrawAt = 0;

  function getActivePalette() {
    return PALETTES[cfg.palette] || PALETTES.obsidian;
  }

  /**
   * 判断桌面图标下层引擎当前是否允许绘制
   */
  function isBackdropEnabled() {
    if (!cfg.enabled) return false;
    if (hostState.paused || hostState.suspendedFullscreen) return false;
    if (!hostState.desktopUnderIcons) return false;
    if (hostState.desktopRule === 'skip') return false;
    // 最大化窗口完全挡住桌面时停绘，实现 0% GPU 占用
    if (hostState.maximizedCover) return false;
    return true;
  }

  /**
   * 同步动态样式（控制固定定位、禁用时强制清隐以及边缘极光透明度）
   */
  function ensureStyle() {
    let styleEl = document.getElementById(IDS.style);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = IDS.style;
      document.head.appendChild(styleEl);
    }

    const effOn = isBackdropEnabled();
    const auraA = Math.min(0.85, Math.max(0, (Number(cfg.auraOpacity) || 24) / 100));

    if (!effOn) {
      styleEl.textContent = `
        #${IDS.auraCanvas},
        #${IDS.rippleCanvas},
        #${IDS.revealCanvas},
        #${IDS.waterCanvas} {
          position: fixed !important;
          inset: 0 !important;
          width: 100vw !important;
          height: 100vh !important;
          pointer-events: none !important;
          display: none !important;
          visibility: hidden !important;
        }
      `;
      return;
    }

    styleEl.textContent = `
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.revealCanvas},
      #${IDS.waterCanvas} {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        pointer-events: none !important;
        display: block !important;
        visibility: visible !important;
      }
      #${IDS.auraCanvas} {
        z-index: 1;
        opacity: ${auraA};
        -webkit-mask-image: radial-gradient(88% 84% at 50% 45%, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.28) 68%, rgba(0,0,0,1) 100%);
        mask-image: radial-gradient(88% 84% at 50% 45%, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.28) 68%, rgba(0,0,0,1) 100%);
      }
      #${IDS.rippleCanvas} { z-index: 2; opacity: 0.92; }
      #${IDS.revealCanvas} { z-index: 2; }
      #${IDS.waterCanvas}  { z-index: 3; }
    `;
  }

  /**
   * 立刻清空所有活跃水波、光带节点与画布内容
   */
  function clearAllEffects() {
    revealRipples.length = 0;
    revealTrailPts.length = 0;
    waterRings.length = 0;
    resetPointerTrail();

    const clearCanvas = (id) => {
      const cv = document.getElementById(id);
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
    };
    clearCanvas(IDS.revealCanvas);
    clearCanvas(IDS.waterCanvas);
    revealLastHadContent = false;
    waterLastHadContent = false;
  }

  /**
   * 光标离开桌面区时复位插值起点与悬停光晕，防止跨窗口再返回桌面时出现跳跃连线
   */
  function resetPointerTrail() {
    lastTrailX = null;
    lastTrailY = null;
    prevMoveX = null;
    prevMoveY = null;
    ptrAura.active = false;
    ptrAura.strength = 0;
  }

  /**
   * 按 cover 比例把自定义隐藏壁纸（或内置程序化星云棱镜秘境底图）预渲染进离屏缓存
   */
  function rebuildRevealBuffer(vw, vh, rDpr) {
    const bw = Math.max(1, Math.round(vw * rDpr));
    const bh = Math.max(1, Math.round(vh * rDpr));
    if (!revealBufCanvas) revealBufCanvas = document.createElement('canvas');
    revealBufCanvas.width = bw;
    revealBufCanvas.height = bh;
    const ctx = revealBufCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, bw, bh);

    if (revealCustomImg && revealCustomImg.complete && revealCustomImg.naturalWidth > 0) {
      const iw = revealCustomImg.naturalWidth;
      const ih = revealCustomImg.naturalHeight;
      const scale = Math.max(bw / iw, bh / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(revealCustomImg, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
      revealBufDirty = false;
      return;
    }

    const pal = getActivePalette();
    const bg = ctx.createLinearGradient(0, 0, bw, bh);
    bg.addColorStop(0, '#070914');
    bg.addColorStop(0.5, '#130f2a');
    bg.addColorStop(1, '#071422');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, bw, bh);

    const g1 = ctx.createRadialGradient(bw * 0.28, bh * 0.34, 0, bw * 0.28, bh * 0.34, Math.max(bw, bh) * 0.56);
    g1.addColorStop(0, `${pal.accent}cc`);
    g1.addColorStop(0.42, `${pal.accent2}44`);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, bw, bh);

    const g2 = ctx.createRadialGradient(bw * 0.74, bh * 0.68, 0, bw * 0.74, bh * 0.68, Math.max(bw, bh) * 0.52);
    g2.addColorStop(0, `${pal.accent3}bb`);
    g2.addColorStop(0.45, `${pal.accent}38`);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, bw, bh);

    ctx.save();
    ctx.translate(bw * 0.5, bh * 0.5);
    ctx.rotate(-0.42);
    for (let i = -3; i <= 3; i++) {
      const yOff = i * bh * 0.11;
      const ray = ctx.createLinearGradient(-bw * 0.7, yOff, bw * 0.7, yOff + 80);
      ray.addColorStop(0, 'rgba(255,255,255,0)');
      ray.addColorStop(0.5, i % 2 === 0 ? 'rgba(124,92,255,0.22)' : 'rgba(34,211,238,0.20)');
      ray.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = ray;
      ctx.fillRect(-bw, yOff - 28, bw * 2, 56);
    }
    ctx.restore();
    revealBufDirty = false;
  }

  /**
   * 同步宿主下发的隐藏壁纸 URL，更新图片并重建离屏缓存
   */
  function syncRevealSourceFromHost() {
    const url = String(hostState.revealWallpaperUrl || '');
    if (url === revealLoadedUrl) return;
    revealLoadedUrl = url;
    if (!url) {
      revealCustomImg = null;
      revealBufDirty = true;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (revealLoadedUrl === url) {
        revealCustomImg = img;
        revealBufDirty = true;
      }
    };
    img.onerror = () => {
      if (revealLoadedUrl === url) {
        revealCustomImg = null;
        revealBufDirty = true;
      }
    };
    img.src = url;
  }

  function emitWaterRings(x, y, mode = 'move') {
    if (!isBackdropEnabled() || !cfg.waterRingEnabled) return;
    const pal = getActivePalette();
    if (mode === 'click') {
      for (let i = 0; i < 3; i++) {
        waterRings.push({
          x, y, r: 6 + i * 6, maxR: 215 - i * 26, speed: 0.105 - i * 0.014,
          alpha: 0.56 - i * 0.12, lineWidth: 2.2 - i * 0.35, color: pal.rippleColors[i % pal.rippleColors.length],
        });
      }
      return;
    }
    if (mode === 'rclick') {
      for (let i = 0; i < 2; i++) {
        waterRings.push({
          x, y, r: 8 + i * 10, maxR: 150 - i * 28, speed: 0.095,
          alpha: 0.44 - i * 0.12, lineWidth: 1.9, color: pal.rippleColors[(i + 1) % pal.rippleColors.length],
        });
      }
      return;
    }
    if (waterRings.length < 36) {
      waterRings.push({
        x, y, r: 4, maxR: 72, speed: 0.085, alpha: 0.24, lineWidth: 1.5,
        color: pal.rippleColors[waterRings.length % pal.rippleColors.length],
      });
    }
  }

  function spawnRevealRipple(x, y, opts = null) {
    if (!isBackdropEnabled() || !cfg.revealEnabled) return;
    const o = opts || {};
    const maxR = Math.max(80, Math.min(800, Number(o.maxR ?? cfg.revealRadius) || 360));
    const duration = Math.max(300, Math.min(4000, Number(o.duration ?? cfg.revealDuration) || 1500));
    if (revealRipples.length >= 12) revealRipples.shift();
    revealRipples.push({
      x,
      y,
      born: performance.now(),
      maxR,
      duration,
      alphaScale: Number.isFinite(o.alphaScale) ? o.alphaScale : 1,
      shape: o.shape || (cfg.revealShape === 'ring' ? 'ring' : 'disc'),
    });

    if (cfg.waterRingEnabled && !o.skipRing) {
      const pal = getActivePalette();
      waterRings.push({
        x, y,
        r: 12,
        maxR: maxR * 1.02,
        speed: 0.082,
        alpha: 0.52,
        lineWidth: 2.3,
        color: pal.rippleColors[0],
      });
    }
  }

  function spawnRevealTrailPoint(x, y) {
    if (!cfg.revealTrailEnabled || !isBackdropEnabled() || !cfg.revealEnabled) {
      lastTrailX = x;
      lastTrailY = y;
      return;
    }
    const radius = Math.max(40, Math.min(240, Number(cfg.revealTrailRadius) || 110));
    const duration = Math.max(250, Math.min(2000, Number(cfg.revealTrailDuration) || 750));
    const now = performance.now();

    if (lastTrailX === null || lastTrailY === null) {
      lastTrailX = x;
      lastTrailY = y;
      revealTrailPts.push({ x, y, born: now, radius, duration });
      return;
    }

    const dx = x - lastTrailX;
    const dy = y - lastTrailY;
    const dist = Math.hypot(dx, dy);
    if (dist < 6) return;

    const step = Math.max(12, radius * 0.28);
    const steps = Math.min(6, Math.max(1, Math.ceil(dist / step)));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      if (revealTrailPts.length >= 40) revealTrailPts.shift();
      revealTrailPts.push({
        x: lastTrailX + dx * k,
        y: lastTrailY + dy * k,
        born: now - (steps - i) * 6,
        radius,
        duration,
      });
    }
    lastTrailX = x;
    lastTrailY = y;
  }

  function handleTypingPulse(x, y) {
    if (!isBackdropEnabled()) return;
    lastWaveActivityTs = performance.now();
    const pal = getActivePalette();

    if (cfg.typingRippleEnabled) {
      const rMax = Math.max(50, Math.min(260, Number(cfg.typingRippleRadius) || 125));
      if (cfg.waterRingEnabled) {
        const c1 = pal.rippleColors[waterRings.length % pal.rippleColors.length];
        const c2 = pal.rippleColors[(waterRings.length + 1) % pal.rippleColors.length];
        waterRings.push({
          x, y, r: 5, maxR: rMax, speed: 0.115, alpha: 0.44, lineWidth: 1.85, color: c1,
        });
        waterRings.push({
          x, y, r: 2, maxR: Math.round(rMax * 0.62), speed: 0.125, alpha: 0.34, lineWidth: 1.35, color: c2,
        });
      }
      if (cfg.rippleEnabled && waveField && typeof waveField.disturb === 'function') {
        try {
          const CW = G.__agCsRippleCore?.RIPPLE?.cellWidth || 7;
          const CH = G.__agCsRippleCore?.RIPPLE?.cellHeight || 15;
          waveField.disturb(Math.floor(x / CW), Math.floor(y / CH), { amplitudeScale: 0.65, radiusScale: 0.72 });
          glyphField?.invalidate?.();
        } catch {}
      }
    }

    if (cfg.typingRevealEnabled && cfg.revealEnabled) {
      const rMax = Math.max(50, Math.min(260, Number(cfg.typingRippleRadius) || 125));
      spawnRevealRipple(x, y, {
        maxR: Math.round(rMax * 1.1),
        duration: 760,
        alphaScale: 0.68,
        shape: 'disc',
        skipRing: true,
      });
    }
  }

  function handlePointerFeed(x, y, isClick, isRightClick = false, onIme = false) {
    if (!isBackdropEnabled()) return;
    const now = performance.now();
    lastPointerCss = { x, y };
    ptrAura.x = x;
    ptrAura.y = y;
    ptrAura.active = true;
    lastMoveTs = now;
    lastWaveActivityTs = now;

    const CW = G.__agCsRippleCore?.RIPPLE?.cellWidth || 7;
    const CH = G.__agCsRippleCore?.RIPPLE?.cellHeight || 15;

    if (isClick || isRightClick) {
      if (onIme && !cfg.imeClickRippleEnabled) {
        return;
      }
      if (cfg.rippleEnabled && waveField && typeof waveField.disturb === 'function') {
        try {
          waveField.disturb(Math.floor(x / CW), Math.floor(y / CH), {
            amplitudeScale: isClick ? 1.25 : 0.9,
            radiusScale: isClick ? 1.2 : 1.0,
          });
          glyphField?.invalidate?.();
        } catch {}
      }
      emitWaterRings(x, y, isClick ? 'click' : 'rclick');
      if (isClick) spawnRevealRipple(x, y);
    } else {
      if (cfg.rippleEnabled && waveField && prevMoveX !== null && prevMoveY !== null) {
        const dist = Math.hypot(x - prevMoveX, y - prevMoveY);
        const dtSec = Math.max(0.008, (now - lastMoveMs) / 1000);
        const speed = dist / dtSec;
        if (speed >= 85 && dist >= 5 && typeof waveField.skimmer === 'function') {
          try {
            const power = Math.min(1, Math.max(0.18, (speed - 85) / 1400));
            waveField.skimmer(Math.floor(x / CW), Math.floor(y / CH), power);
          } catch {}
        }
      }
      prevMoveX = x;
      prevMoveY = y;
      lastMoveMs = now;
      if (!(onIme && !cfg.imeClickRippleEnabled)) {
        spawnRevealTrailPoint(x, y);
      }
      if (now - lastWaterMoveTs >= 28) {
        lastWaterMoveTs = now;
        emitWaterRings(x, y, 'move');
      }
    }
  }

  function mountAllCanvasesAndLoop() {
    let auraCv = document.getElementById(IDS.auraCanvas);
    if (!auraCv) {
      auraCv = document.createElement('canvas');
      auraCv.id = IDS.auraCanvas;
      document.body.prepend(auraCv);
    }

    let rippleCv = document.getElementById(IDS.rippleCanvas);
    if (!rippleCv) {
      rippleCv = document.createElement('canvas');
      rippleCv.id = IDS.rippleCanvas;
      auraCv.after(rippleCv);
    }

    let revealCv = document.getElementById(IDS.revealCanvas);
    if (!revealCv) {
      revealCv = document.createElement('canvas');
      revealCv.id = IDS.revealCanvas;
      rippleCv.after(revealCv);
    }

    let waterCv = document.getElementById(IDS.waterCanvas);
    if (!waterCv) {
      waterCv = document.createElement('canvas');
      waterCv.id = IDS.waterCanvas;
      revealCv.after(waterCv);
    }

    const rc = G.__agCsRippleCore;
    if (rc && typeof rc.mountBrandHorizonGlow === 'function') {
      try {
        auraHandle = rc.mountBrandHorizonGlow(auraCv, { dark: true });
      } catch {
        try { auraHandle = rc.mountBrandHorizonGlow(auraCv, { dark: true, prefer2D: true }); }
        catch { auraHandle = null; }
      }
    }

    const CW = rc?.RIPPLE?.cellWidth || 7;
    const CH = rc?.RIPPLE?.cellHeight || 15;
    let useNativeCore = false;
    let auraDpr = Math.min(1, G.devicePixelRatio || 1);
    let dpr = Math.min(1.5, G.devicePixelRatio || 1);
    let revealDpr = Math.min(1.25, G.devicePixelRatio || 1);
    let lastFrameTs = performance.now();

    const rebuildAll = () => {
      auraDpr = Math.min(1, G.devicePixelRatio || 1);
      dpr = Math.min(1.5, G.devicePixelRatio || 1);
      revealDpr = Math.min(1.25, G.devicePixelRatio || 1);
      const w = Math.max(1, G.innerWidth || 1280);
      const h = Math.max(1, G.innerHeight || 800);

      auraCv.width = Math.round(w * auraDpr);
      auraCv.height = Math.round(h * auraDpr);
      try { auraHandle?.resize?.(w, h, auraDpr); } catch {}

      rippleCv.width = Math.round(w * dpr);
      rippleCv.height = Math.round(h * dpr);
      revealCv.width = Math.round(w * revealDpr);
      revealCv.height = Math.round(h * revealDpr);
      waterCv.width = Math.round(w * dpr);
      waterCv.height = Math.round(h * dpr);
      revealBufDirty = true;

      const cols = Math.max(8, Math.ceil(w / CW));
      const rows = Math.max(8, Math.ceil(h / CH));
      if (rc && typeof rc.createWaveField === 'function' && typeof rc.createGlyphField === 'function') {
        try {
          waveField = rc.createWaveField(cols, rows);
          if (glyphField && typeof glyphField.resize === 'function') glyphField.resize(cols, rows, waveField, dpr);
          else glyphField = rc.createGlyphField(rippleCv, cols, rows, waveField, { prefer2D: false });
          useNativeCore = !!(glyphField && glyphField.mode !== 'none');
        } catch {
          useNativeCore = false;
        }
      }
    };

    rebuildAll();
    G.addEventListener('resize', rebuildAll);

    const loop = (now) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
      lastFrameTs = now;
      const effOn = isBackdropEnabled();

      // 未激活或被禁用时仅清屏一次并彻底停绘，保持零 GPU 消耗
      if (!effOn || document.hidden) {
        if (revealLastHadContent || waterLastHadContent || rippleLastHadContent) {
          clearAllEffects();
          if (!useNativeCore) rippleCv.getContext('2d')?.clearRect(0, 0, rippleCv.width, rippleCv.height);
          else {
            const gl = rippleCv.getContext('webgl2') || rippleCv.getContext('webgl');
            if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
          }
          rippleLastHadContent = false;
        }
        requestAnimationFrame(loop);
        return;
      }

      const pal = getActivePalette();

      // 1. 桌面边缘极光光晕（限频至 ~26 FPS，兼顾流畅与省 GPU）
      if (auraHandle && typeof auraHandle.draw === 'function' && (Number(cfg.auraOpacity) || 0) > 0) {
        if (now - lastAuraDrawAt >= 38) {
          lastAuraDrawAt = now;
          try {
            auraHandle.draw(now, {
              dark: true,
              strength: 0.90,
              reach: 0.66,
              prism: 0.94,
              surge: 0.16,
              speed: 1.0,
              continuous: true,
              spectrum: pal.spectrum,
              ambientIntensity: 0.9,
            });
          } catch {}
        }
      }

      // 2. WebGL2 流体波场
      if (!cfg.rippleEnabled) {
        if (rippleLastHadContent && !useNativeCore) {
          rippleCv.getContext('2d')?.clearRect(0, 0, rippleCv.width, rippleCv.height);
          rippleLastHadContent = false;
        }
      } else {
        if (ptrAura.active) {
          const age = now - lastMoveTs;
          if (age > 1200) {
            ptrAura.active = false;
            ptrAura.strength = 0;
          } else {
            ptrAura.strength = age <= 750 ? 1 : (1200 - age) / 450;
          }
        }
        const waveIdle = !ptrAura.active && (now - lastWaveActivityTs > 2600);
        if (!waveIdle && waveField && typeof waveField.advance === 'function') {
          try { waveField.advance(dtSec, 12); } catch {}
        }
        if (useNativeCore && glyphField && typeof glyphField.draw === 'function' && (!waveIdle || now - lastIdleGlyphDrawAt >= 90)) {
          if (waveIdle) lastIdleGlyphDrawAt = now;
          try {
            glyphField.draw(now, {
              ink: pal.inkRgb,
              wave: pal.waveRgb,
              dark: true,
              conv: false,
              alphaScale: 0.56,
              nebulaLiftScale: 0.65,
              auraLiftScale: 0.80,
              prismStrength: 0.95,
              ambientIntensity: 0.9,
              spectrum: cfg.accentTone !== 'follow' ? cfg.accentTone : pal.spectrum,
              aura: ptrAura,
              auraPhase: now * 0.0006,
            }, false);
            rippleLastHadContent = true;
          } catch {
            useNativeCore = false;
          }
        }
      }

      // 3. 隐藏壁纸光带与水波并集揭幕渲染
      const revCtx = revealCv.getContext('2d');
      if (revCtx) {
        if (!cfg.revealEnabled) {
          revealRipples.length = 0;
          revealTrailPts.length = 0;
          if (revealLastHadContent) {
            revCtx.clearRect(0, 0, revealCv.width, revealCv.height);
            revealLastHadContent = false;
          }
        } else {
          for (let i = revealRipples.length - 1; i >= 0; i--) {
            if (now - revealRipples[i].born >= revealRipples[i].duration) {
              revealRipples.splice(i, 1);
            }
          }
          for (let i = revealTrailPts.length - 1; i >= 0; i--) {
            if (now - revealTrailPts[i].born >= revealTrailPts[i].duration) {
              revealTrailPts.splice(i, 1);
            }
          }
          if (revealRipples.length === 0 && revealTrailPts.length === 0) {
            if (revealLastHadContent) {
              revCtx.clearRect(0, 0, revealCv.width, revealCv.height);
              revealLastHadContent = false;
            }
          } else {
            const vw = Math.max(1, G.innerWidth || 1280);
            const vh = Math.max(1, G.innerHeight || 800);
            if (revealBufDirty || !revealBufCanvas) {
              rebuildRevealBuffer(vw, vh, revealDpr);
            }
            const maxAlpha = Math.min(1, Math.max(0.15, (Number(cfg.revealOpacity) || 86) / 100));
            revCtx.clearRect(0, 0, revealCv.width, revealCv.height);
            revCtx.save();
            revCtx.scale(revealDpr, revealDpr);
            revCtx.globalCompositeOperation = 'source-over';

            for (let i = 0; i < revealTrailPts.length; i++) {
              const tp = revealTrailPts[i];
              const tt = Math.min(1, Math.max(0, (now - tp.born) / tp.duration));
              const tr = Math.max(12, tp.radius * (0.74 + 0.34 * tt));
              const ta = Math.max(0, Math.min(1, maxAlpha * 0.88 * Math.pow(1 - tt, 1.55)));
              if (ta <= 0.006) continue;
              const tg = revCtx.createRadialGradient(tp.x, tp.y, 0, tp.x, tp.y, tr);
              tg.addColorStop(0, `rgba(255,255,255,${ta.toFixed(3)})`);
              tg.addColorStop(0.50, `rgba(255,255,255,${(ta * 0.64).toFixed(3)})`);
              tg.addColorStop(1, 'rgba(255,255,255,0)');
              revCtx.fillStyle = tg;
              revCtx.beginPath();
              revCtx.arc(tp.x, tp.y, tr, 0, Math.PI * 2);
              revCtx.fill();
            }

            for (let i = 0; i < revealRipples.length; i++) {
              const rp = revealRipples[i];
              const t = Math.min(1, Math.max(0, (now - rp.born) / rp.duration));
              const r = Math.max(8, rp.maxR * (1 - Math.pow(1 - t, 2.4)));
              const env = t < 0.14 ? (t / 0.14) : Math.pow(1 - (t - 0.14) / 0.86, 1.35);
              const a = Math.max(0, Math.min(1, maxAlpha * (rp.alphaScale ?? 1) * env));
              if (a <= 0.005) continue;

              const g = revCtx.createRadialGradient(rp.x, rp.y, 0, rp.x, rp.y, r);
              if (rp.shape === 'ring') {
                const inner = Math.max(0, Math.min(0.62, t * 0.65));
                g.addColorStop(0, 'rgba(255,255,255,0)');
                g.addColorStop(inner, `rgba(255,255,255,${(a * 0.12).toFixed(3)})`);
                g.addColorStop(Math.min(0.84, inner + 0.22), `rgba(255,255,255,${a.toFixed(3)})`);
                g.addColorStop(1, 'rgba(255,255,255,0)');
              } else {
                g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
                g.addColorStop(0.68, `rgba(255,255,255,${(a * 0.92).toFixed(3)})`);
                g.addColorStop(0.90, `rgba(255,255,255,${(a * 0.34).toFixed(3)})`);
                g.addColorStop(1, 'rgba(255,255,255,0)');
              }
              revCtx.fillStyle = g;
              revCtx.beginPath();
              revCtx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
              revCtx.fill();
            }
            revCtx.restore();

            revCtx.save();
            revCtx.globalCompositeOperation = 'source-in';
            const isGif = Boolean(revealCustomImg && /\.gif($|\?)/i.test(revealLoadedUrl));
            if (isGif && revealCustomImg.complete && revealCustomImg.naturalWidth > 0) {
              const iw = revealCustomImg.naturalWidth;
              const ih = revealCustomImg.naturalHeight;
              const sc = Math.max(revealCv.width / iw, revealCv.height / ih);
              const dw = iw * sc;
              const dh = ih * sc;
              revCtx.drawImage(revealCustomImg, (revealCv.width - dw) / 2, (revealCv.height - dh) / 2, dw, dh);
            } else if (revealBufCanvas) {
              revCtx.drawImage(revealBufCanvas, 0, 0, revealCv.width, revealCv.height);
            }
            revCtx.restore();
            revealLastHadContent = true;
          }
        }
      }

      // 4. 2D 液态水波光环
      const wCtx = waterCv.getContext('2d');
      if (wCtx) {
        const hasAnyWater = cfg.waterRingEnabled && ((ptrAura.active && ptrAura.strength > 0.02 && lastPointerCss.x >= 0) || waterRings.length > 0);
        if (!hasAnyWater) {
          if (waterLastHadContent) {
            wCtx.clearRect(0, 0, waterCv.width, waterCv.height);
            waterLastHadContent = false;
          }
        } else {
          wCtx.clearRect(0, 0, waterCv.width, waterCv.height);
          wCtx.save();
          wCtx.scale(dpr, dpr);

          if (ptrAura.active && ptrAura.strength > 0.02 && lastPointerCss.x >= 0) {
            const g = wCtx.createRadialGradient(lastPointerCss.x, lastPointerCss.y, 0, lastPointerCss.x, lastPointerCss.y, 58);
            g.addColorStop(0, `rgba(${pal.rippleColors[0].join(',')}, ${(0.12 * ptrAura.strength).toFixed(3)})`);
            g.addColorStop(0.55, `rgba(${pal.rippleColors[1].join(',')}, ${(0.045 * ptrAura.strength).toFixed(3)})`);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            wCtx.fillStyle = g;
            wCtx.beginPath();
            wCtx.arc(lastPointerCss.x, lastPointerCss.y, 58, 0, Math.PI * 2);
            wCtx.fill();
          }

          for (let i = waterRings.length - 1; i >= 0; i--) {
            const rp = waterRings[i];
            rp.r += (rp.maxR - rp.r) * rp.speed + 0.9;
            rp.alpha *= 0.945;
            if (rp.alpha < 0.012 || rp.r >= rp.maxR) {
              waterRings.splice(i, 1);
              continue;
            }
            const [r, g, b] = rp.color;
            wCtx.beginPath();
            wCtx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
            wCtx.strokeStyle = `rgba(${r},${g},${b},${rp.alpha.toFixed(3)})`;
            wCtx.lineWidth = rp.lineWidth;
            wCtx.stroke();

            if (rp.r > 18) {
              wCtx.beginPath();
              wCtx.arc(rp.x, rp.y, rp.r * 0.86, 0, Math.PI * 2);
              wCtx.strokeStyle = `rgba(255,255,255,${(rp.alpha * 0.42).toFixed(3)})`;
              wCtx.lineWidth = Math.max(0.8, rp.lineWidth * 0.45);
              wCtx.stroke();
            }
          }
          wCtx.restore();
          waterLastHadContent = true;
        }
      }

      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /**
   * 监听 C# 宿主路由转发的指针、打字脉搏、配置同步与系统状态消息
   */
  function bindHostBridge() {
    if (!G.chrome || !G.chrome.webview) return;
    G.chrome.webview.addEventListener('message', (ev) => {
      try {
        const msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        if (!msg || !msg.type) return;

        if (msg.type === 'ptr') {
          const dpr = G.devicePixelRatio || 1;
          handlePointerFeed(Number(msg.x) / dpr, Number(msg.y) / dpr, Boolean(msg.click), Boolean(msg.rclick), Boolean(msg.onIme));
        } else if (msg.type === 'ptrLeave') {
          resetPointerTrail();
        } else if (msg.type === 'typing') {
          const dpr = G.devicePixelRatio || 1;
          handleTypingPulse(Number(msg.x) / dpr, Number(msg.y) / dpr);
        } else if (msg.type === 'syncConfig' && msg.config && typeof msg.config === 'object') {
          const prevPal = cfg.palette;
          cfg = { ...DEFAULT_CONFIG, ...msg.config };
          if (cfg.palette !== prevPal) revealBufDirty = true;
          ensureStyle();
        } else if (msg.type === 'hostState') {
          hostState = {
            ...hostState,
            paused: Boolean(msg.paused),
            suspendedFullscreen: Boolean(msg.suspendedFullscreen),
            desktopUnderIcons: msg.desktopUnderIcons !== undefined ? Boolean(msg.desktopUnderIcons) : hostState.desktopUnderIcons,
            desktopRule: msg.desktopRule || hostState.desktopRule,
            maximizedCover: msg.maximizedCover !== undefined ? Boolean(msg.maximizedCover) : hostState.maximizedCover,
            revealWallpaperUrl: msg.revealWallpaperUrl !== undefined ? String(msg.revealWallpaperUrl || '') : hostState.revealWallpaperUrl,
          };
          syncRevealSourceFromHost();
          ensureStyle();
        } else if (msg.type === 'clearEffects') {
          clearAllEffects();
        }
      } catch {}
    });
  }

  function boot() {
    ensureStyle();
    mountAllCanvasesAndLoop();
    bindHostBridge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

/**
 * Obsidian Prism Web Universal v1.0.0 — 全站真毛玻璃与底层光学套件（Edge / Chrome MV3）
 *
 * 核心能力：
 * 1. 真·底层壁纸 + WebGL2 霓虹极光 + 流体字符波场 + DOM 级 backdrop-filter 毛玻璃：
 *    把壁纸、极光和波场（z-index: -3 ~ -1）垫在网页文字和面板后面当真正背景，彻底不糊字；
 * 2. 智能明暗自适应（auto / force-obsidian）：
 *    自动识别暗色/亮色网站并匹配黑曜毛玻璃或水晶磨砂玻璃，亦可开启「强力黑曜模式」统一转换亮白站点，
 *    同时严格排除 img/video/picture/canvas/svg 及播放器节点确保视频与图片原色不被反相或污染；
 * 3. 深度兼容 claude.ai、Gemini、DeepSeek、GitHub、Bilibili、YouTube、知乎、X 等常见站点，
 *    自动为输入框和核心卡片挂载 300Hz 鼠标靠近棱镜闪光与平滑光标（smooth-caret）；
 * 4. 协同模式 vs 独立完整模式：默认开启协同模式（配合桌面 ObsidianPrismGlobal 免重复展示两套桌宠与液位瓶），
 *    亦可一键切换独立完整模式直接在浏览器内召唤四宠+迷你蟹群与 GPU 液位瓶；
 * 5. 跨标签实时同步（chrome.storage.local + onChanged）、按域名独立开关、常驻可拖拽「Prism 网页」胶囊与 Alt+Shift+P 快捷键。
 */
(function (root) {
  'use strict';

  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G || typeof document === 'undefined') return;
  if (!document.documentElement) return;

  // 若已有旧实例在运行，先彻底卸载，确保多次热更新幂等无残留
  try {
    if (G.__opWebPrismCtl && typeof G.__opWebPrismCtl.teardown === 'function') {
      G.__opWebPrismCtl.teardown();
    }
  } catch {
    // 忽略旧实例清理异常
  }

  const CFG_KEY = 'op_web_prism_cfg_v1';
  const WP_KEY = 'op_web_prism_wp_v1';
  const FAB_POS_KEY = 'op-web-prism:fab-pos';
  const HOSTNAME = String(location.hostname || 'local').toLowerCase();

  const IDS = {
    style: 'op-web-style',
    baseBg: 'op-web-base-bg',
    wpLayer: 'op-web-wp-layer',
    wpDim: 'op-web-wp-dim',
    revealCanvas: 'op-web-reveal-canvas',
    auraCanvas: 'op-web-aura-canvas',
    rippleCanvas: 'op-web-ripple-canvas',
    frostVeil: 'op-web-frost-veil',
    waterCanvas: 'op-web-water-canvas',
    mascotStage: 'op-web-mascot-stage',
    vialWrap: 'op-web-vial-wrap',
    vialCanvas: 'op-web-vial-canvas',
    vialTip: 'op-web-vial-tip',
    fab: 'op-web-fab',
    drawer: 'op-web-drawer',
  };

  /**
   * 6 套光学配色方案（4 黑曜暗色 + 2 日光水晶亮色）
   */
  const PALETTES = {
    obsidian: {
      name: '黑曜石霓虹（暗）',
      isDark: true,
      lightPreset: 'crystal',
      spectrum: 'neon',
      rootPalette: 'obsidian',
      defaultTone: 'default',
      accent: '#7c5cff',
      accent2: '#22d3ee',
      accent3: '#f472b6',
      surfaceRgb: '11, 13, 21',
      panelRgb: '16, 20, 32',
      pageBg: '#070910',
      textColor: '#f1f5f9',
      glowA: 'rgba(124, 92, 255, 0.28)',
      glowB: 'rgba(34, 211, 238, 0.22)',
      inkRgb: [138, 144, 162],
      waveRgb: [198, 214, 248],
      rippleColors: [[124, 92, 255], [34, 211, 238], [244, 114, 182], [96, 165, 250]],
    },
    aurora: {
      name: '棱镜极光（暗）',
      isDark: true,
      lightPreset: 'crystal',
      spectrum: 'iris',
      rootPalette: 'obsidian',
      defaultTone: 'iris',
      accent: '#38bdf8',
      accent2: '#a855f7',
      accent3: '#34d399',
      surfaceRgb: '10, 15, 24',
      panelRgb: '15, 22, 34',
      pageBg: '#070b14',
      textColor: '#f1f5f9',
      glowA: 'rgba(56, 189, 248, 0.26)',
      glowB: 'rgba(168, 85, 247, 0.22)',
      inkRgb: [132, 148, 168],
      waveRgb: [167, 139, 250],
      rippleColors: [[56, 189, 248], [168, 85, 247], [52, 211, 153], [251, 191, 36]],
    },
    cobalt: {
      name: '钴蓝深空（暗）',
      isDark: true,
      lightPreset: 'crystal',
      spectrum: 'cobalt',
      rootPalette: 'cobalt',
      defaultTone: 'cobalt',
      accent: '#3b82f6',
      accent2: '#67e8f9',
      accent3: '#818cf8',
      surfaceRgb: '9, 13, 24',
      panelRgb: '14, 20, 36',
      pageBg: '#060a14',
      textColor: '#f1f5f9',
      glowA: 'rgba(59, 130, 246, 0.28)',
      glowB: 'rgba(103, 232, 249, 0.20)',
      inkRgb: [128, 145, 174],
      waveRgb: [124, 226, 255],
      rippleColors: [[59, 130, 246], [103, 232, 249], [129, 140, 248]],
    },
    amber: {
      name: '暖金琥珀（暗）',
      isDark: true,
      lightPreset: 'crystal',
      spectrum: 'amber',
      rootPalette: 'warm',
      defaultTone: 'amber',
      accent: '#e07a5f',
      accent2: '#f59e0b',
      accent3: '#fb7185',
      surfaceRgb: '18, 13, 12',
      panelRgb: '26, 19, 17',
      pageBg: '#0d0908',
      textColor: '#f8fafc',
      glowA: 'rgba(224, 122, 95, 0.26)',
      glowB: 'rgba(245, 158, 11, 0.20)',
      inkRgb: [158, 140, 126],
      waveRgb: [251, 191, 36],
      rippleColors: [[224, 122, 95], [245, 158, 11], [251, 113, 133]],
    },
    crystal: {
      name: '日光水晶（亮）',
      isDark: false,
      lightPreset: 'crystal',
      spectrum: 'cobalt',
      rootPalette: 'obsidian',
      defaultTone: 'cobalt',
      accent: '#2563eb',
      accent2: '#06b6d4',
      accent3: '#7c3aed',
      surfaceRgb: '240, 246, 255',
      panelRgb: '248, 250, 255',
      pageBg: '#edf2fb',
      textColor: '#0f172a',
      glowA: 'rgba(37, 99, 235, 0.18)',
      glowB: 'rgba(6, 182, 212, 0.16)',
      inkRgb: [96, 110, 138],
      waveRgb: [37, 99, 235],
      rippleColors: [[37, 99, 235], [6, 182, 212], [124, 58, 237]],
    },
    alabaster: {
      name: '雪花石膏（亮）',
      isDark: false,
      lightPreset: 'alabaster',
      spectrum: 'warm',
      rootPalette: 'warm',
      defaultTone: 'amber',
      accent: '#d97706',
      accent2: '#e11d48',
      accent3: '#f59e0b',
      surfaceRgb: '250, 246, 240',
      panelRgb: '254, 251, 247',
      pageBg: '#f6f1ea',
      textColor: '#1e1b18',
      glowA: 'rgba(217, 119, 6, 0.17)',
      glowB: 'rgba(225, 29, 72, 0.13)',
      inkRgb: [120, 108, 96],
      waveRgb: [194, 89, 52],
      rippleColors: [[217, 119, 6], [225, 29, 72], [245, 158, 11]],
    },
  };

  /**
   * 4 款零外链纯 CSS 黑曜石深色底层壁纸预设（严格遵守无外部图片 URL 原则，自定义图片支持用户手动上传转 DataURL）
   */
  const WALLPAPER_PRESETS = {
    'obsidian-void': {
      name: '纯黑曜石微光',
      cssBg: 'radial-gradient(110% 80% at 15% 10%, rgba(124,92,255,0.16) 0%, transparent 55%), radial-gradient(90% 85% at 85% 90%, rgba(34,211,238,0.13) 0%, transparent 58%), linear-gradient(160deg, #04050a 0%, #070a13 52%, #04060c 100%)',
    },
    'nebula-deep': {
      name: '星云深空紫青',
      cssBg: 'radial-gradient(95% 75% at 20% 20%, rgba(168,85,247,0.22) 0%, transparent 58%), radial-gradient(85% 70% at 80% 78%, rgba(56,189,248,0.20) 0%, transparent 60%), radial-gradient(70% 60% at 52% 45%, rgba(244,114,182,0.10) 0%, transparent 65%), linear-gradient(145deg, #050711 0%, #0b1022 50%, #060914 100%)',
    },
    'aurora-veil': {
      name: '极光暗幕流云',
      cssBg: 'radial-gradient(120% 65% at 50% 0%, rgba(16,185,129,0.18) 0%, transparent 62%), radial-gradient(100% 70% at 82% 28%, rgba(59,130,246,0.18) 0%, transparent 58%), linear-gradient(180deg, #050a10 0%, #070d16 55%, #04070c 100%)',
    },
    none: {
      name: '仅极光不加额外壁纸',
      cssBg: 'transparent',
    },
  };

  const HABITAT_LABELS = {
    auto: '自动（随时间切换）',
    lamp: '暖光护眼台灯',
    lantern: '古典灯笼',
    candle: '温馨蜡烛',
    campfire: '森林篝火',
    crystal: '奇幻紫水晶',
    starjar: '星光许愿瓶',
    cactus: '桌面小仙人掌',
    hourglass: '流动沙漏',
    coffee: '热美式咖啡',
    books: '堆叠精装书',
    vinyl: '复古黑胶唱片',
  };

  const DEFAULT_CONFIG = {
    enabled: true,
    coopMode: true,              // 默认开启协同模式：配合桌面全局引擎免重复展示两套宠物与液位瓶
    themeMode: 'auto',           // 'auto'（自动明暗适应） | 'force-obsidian'（强力把亮白网页转黑曜毛玻璃）
    palette: 'obsidian',
    accentTone: 'follow',
    glassOpacity: 64,
    glassBlur: 18,
    bgFrostBlur: 4,
    auraOpacity: 52,
    wallpaperPreset: 'obsidian-void',
    wallpaperMode: 'always',     // 'always'（常驻底层壁纸）| 'ripple-reveal'（平时隐藏，点击随水波浮现后消散）
    revealShape: 'disc',         // 'disc'（整圆水波内浮现）| 'ring'（扩散光环扫过）
    revealRadius: 380,
    revealDuration: 1500,
    revealTrailEnabled: true,    // 鼠标滑过拖出光带显影
    revealTrailRadius: 110,
    revealTrailDuration: 750,
    typingRippleEnabled: true,   // 按键盘打字跟着绽放小水波
    typingRevealEnabled: true,   // 打字小水波同步微显隐藏壁纸
    typingRippleRadius: 120,
    wallpaperOpacity: 74,
    wallpaperBlur: 0,
    wallpaperDim: 22,
    rippleEnabled: true,
    waterRingEnabled: true,
    hoverFlashEnabled: true,
    springMotionEnabled: true,
    smoothCaret: true,
    mascotEnabled: false,        // 协同模式默认关闭浏览器内重复宠物，独立模式时自动开启
    mascot: 'quad-minis',
    habitatMode: 'auto',
    vialEnabled: false,
    disabledHosts: [],
  };

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && Boolean(chrome?.storage?.local);
  }

  function normalizeMascotSpec(raw) {
    const rig = G.__agDualMascotRig;
    if (rig && typeof rig.normalizeMascotValue === 'function') {
      return rig.normalizeMascotValue(String(raw || 'quad-minis'), 'quad-minis');
    }
    return String(raw || 'quad-minis');
  }

  async function storageGet(keys) {
    if (hasChromeStorage()) {
      return await new Promise((resolve) => {
        try {
          chrome.storage.local.get(keys, (res) => resolve(res || {}));
        } catch {
          resolve({});
        }
      });
    }
    const out = {};
    for (const k of keys) {
      try {
        const v = localStorage.getItem(k);
        if (v) out[k] = JSON.parse(v);
      } catch {}
    }
    return out;
  }

  async function storageSet(obj) {
    if (hasChromeStorage()) {
      return await new Promise((resolve) => {
        try {
          chrome.storage.local.set(obj, () => resolve(true));
        } catch {
          resolve(false);
        }
      });
    }
    for (const [k, v] of Object.entries(obj)) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
    }
    return true;
  }

  function loadFabPos() {
    try {
      const raw = localStorage.getItem(FAB_POS_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (p && Number.isFinite(p.left) && Number.isFinite(p.top)) {
        return { left: Number(p.left), top: Number(p.top) };
      }
    } catch {}
    return null;
  }

  function saveFabPos(pos) {
    try {
      if (!pos) localStorage.removeItem(FAB_POS_KEY);
      else localStorage.setItem(FAB_POS_KEY, JSON.stringify({ left: Math.round(pos.left), top: Math.round(pos.top) }));
    } catch {}
  }

  let cfg = { ...DEFAULT_CONFIG };
  let customWallpaper = null; // { name, dataUrl }
  let destroyed = false;
  let drawerOpen = false;
  let activeTab = 'glass';
  let pageIsNaturallyDark = true;

  let auraHandle = null;
  let auraRaf = 0;
  let rippleRaf = 0;
  let waveField = null;
  let glyphField = null;
  let mascotHandle = null;
  let vialHandle = null;
  let prismRimCtl = null;
  let motionBinding = null;
  let caretHandle = null;
  let domObserver = null;
  let scanTimer = 0;
  let watchdogTimer = 0;
  let stagePreviewTimer = 0;

  // 2D 水波光环
  const waterRings = [];
  let lastWaterMoveTs = 0;
  let prevMoveX = null;
  let prevMoveY = null;
  let lastMoveMs = 0;
  let lastMoveTs = 0;
  const ptrAura = { x: 0, y: 0, radius: 260, strength: 0, active: false };

  // 网页版水波揭幕隐藏壁纸：活跃波队列 + 鼠标光带节点 + 离屏预缩放图像缓存
  const revealRipples = [];
  const revealTrailPts = [];
  let lastTrailX = null;
  let lastTrailY = null;
  let lastTypingAt = 0;
  let revealBufCanvas = null;
  let revealCustomImg = null;
  let revealLoadedDataUrl = '';
  let revealBufDirty = true;
  let revealLastHadContent = false;

  function isHostDisabled() {
    const list = Array.isArray(cfg.disabledHosts) ? cfg.disabledHosts : [];
    return list.some((h) => String(h).toLowerCase() === HOSTNAME);
  }

  function isEffectivelyOn() {
    return Boolean(cfg.enabled) && !isHostDisabled();
  }

  /**
   * 采样判断当前页面原本属于亮色系还是暗色系，避免给白底黑字网站套黑字玻璃导致对比度失效
   */
  function detectNaturalDarkPage() {
    try {
      const html = document.documentElement;
      const body = document.body;
      if (html?.classList?.contains('dark') || html?.getAttribute('data-theme') === 'dark' || html?.getAttribute('data-color-mode') === 'dark' || html?.getAttribute('data-mode') === 'dark') {
        return true;
      }
      if (html?.getAttribute('data-theme') === 'light' || html?.getAttribute('data-mode') === 'light') {
        return false;
      }
      const parseLum = (str) => {
        const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/i);
        if (!m) return null;
        const a = m[4] === undefined ? 1 : Number(m[4]);
        if (a < 0.08) return null;
        const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      const bgBody = body ? parseLum(G.getComputedStyle(body).backgroundColor) : null;
      const bgHtml = html ? parseLum(G.getComputedStyle(html).backgroundColor) : null;
      const lum = bgBody !== null ? bgBody : bgHtml;
      if (lum !== null) return lum < 0.45;
      const cs = body ? G.getComputedStyle(body).color : '';
      const txtLum = parseLum(cs);
      if (txtLum !== null) return txtLum > 0.55;
    } catch {}
    return G.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? true;
  }

  function resolveEffectiveDark() {
    if (cfg.themeMode === 'force-obsidian') return true;
    return pageIsNaturallyDark;
  }

  function getActivePalette() {
    const base = PALETTES[cfg.palette] || PALETTES.obsidian;
    if (cfg.themeMode === 'auto' && !pageIsNaturallyDark && base.isDark) {
      // 自动模式遇亮白底网页时切到水晶亮色玻璃配原配色强调色，确保黑字 100% 清晰可读
      return {
        ...PALETTES.crystal,
        accent: base.accent,
        accent2: base.accent2,
        accent3: base.accent3,
        glowA: base.glowA,
        glowB: base.glowB,
        rippleColors: base.rippleColors,
      };
    }
    return base;
  }

  function resolveAccentTone() {
    if (cfg.accentTone && cfg.accentTone !== 'follow') return cfg.accentTone;
    return getActivePalette().defaultTone;
  }

  function syncRootAttributes() {
    const html = document.documentElement;
    if (!html) return;
    const keys = [
      'data-ag-cs-style',
      'data-ag-cs-ignore-rm',
      'data-ag-cs-motion',
      'data-ag-cs-ambient',
      'data-ag-cs-palette',
      'data-ag-cs-accent',
      'data-ag-cs-light-preset',
      'data-ag-cs-dark-aura-style',
    ];
    if (!isEffectivelyOn()) {
      for (const k of keys) html.removeAttribute(k);
      return;
    }
    const pal = getActivePalette();
    const map = {
      'data-ag-cs-style': '1',
      'data-ag-cs-ignore-rm': '1',
      'data-ag-cs-motion': 'ultra',
      'data-ag-cs-ambient': '100',
      'data-ag-cs-palette': pal.rootPalette,
      'data-ag-cs-accent': String(cfg.accentTone || 'follow'),
      'data-ag-cs-light-preset': pal.lightPreset,
      'data-ag-cs-dark-aura-style': 'neon',
    };
    for (const [k, v] of Object.entries(map)) {
      if (html.getAttribute(k) !== v) html.setAttribute(k, v);
    }
  }

  /**
   * 同步全站底层背景、自定义壁纸与压暗遮罩（严格位于 z-index < 0，绝不挡文字或点击）
   */
  function syncBackgroundLayers() {
    const effOn = isEffectivelyOn();
    let baseBg = document.getElementById(IDS.baseBg);
    let wpLayer = document.getElementById(IDS.wpLayer);
    let wpDim = document.getElementById(IDS.wpDim);
    let frostVeil = document.getElementById(IDS.frostVeil);

    if (!effOn) {
      if (baseBg) baseBg.style.display = 'none';
      if (wpLayer) wpLayer.style.display = 'none';
      if (wpDim) wpDim.style.display = 'none';
      if (frostVeil) frostVeil.style.display = 'none';
      return;
    }

    if (!baseBg) {
      baseBg = document.createElement('div');
      baseBg.id = IDS.baseBg;
      document.body.prepend(baseBg);
    }
    if (!wpLayer) {
      wpLayer = document.createElement('div');
      wpLayer.id = IDS.wpLayer;
      baseBg.after(wpLayer);
    }
    if (!wpDim) {
      wpDim = document.createElement('div');
      wpDim.id = IDS.wpDim;
      wpLayer.after(wpDim);
    }

    const pal = getActivePalette();
    baseBg.style.display = 'block';
    baseBg.style.background = pal.pageBg;

    const hasCustomImg = Boolean(customWallpaper && customWallpaper.dataUrl);
    const preset = WALLPAPER_PRESETS[cfg.wallpaperPreset] || WALLPAPER_PRESETS['obsidian-void'];
    const wpOp = Math.min(1, Math.max(0, (Number(cfg.wallpaperOpacity) || 74) / 100));
    const wpBlur = Math.min(30, Math.max(0, Number(cfg.wallpaperBlur) || 0));
    const wpDimOp = Math.min(0.85, Math.max(0, (Number(cfg.wallpaperDim) || 22) / 100));
    const isRevealMode = cfg.wallpaperMode === 'ripple-reveal';

    // 同步自定义图离屏加载，供水波揭幕模式复用
    syncWebRevealImageSource();

    if (isRevealMode) {
      // 水波揭幕模式下常驻壁纸平时完全隐藏，仅在点击扩散水波时随波浮现
      wpLayer.style.display = 'none';
      wpDim.style.display = 'none';
    } else if (hasCustomImg) {
      wpLayer.style.display = 'block';
      wpLayer.style.backgroundImage = `url("${customWallpaper.dataUrl}")`;
      wpLayer.style.backgroundSize = 'cover';
      wpLayer.style.backgroundPosition = 'center center';
      wpLayer.style.opacity = String(wpOp);
      wpLayer.style.filter = wpBlur > 0 ? `blur(${wpBlur}px)` : 'none';
      wpDim.style.display = 'block';
      wpDim.style.background = pal.isDark
        ? `rgba(6, 8, 15, ${wpDimOp})`
        : `rgba(246, 249, 255, ${Math.max(0.18, wpDimOp)})`;
    } else if (preset && preset.cssBg !== 'transparent') {
      wpLayer.style.display = 'block';
      wpLayer.style.backgroundImage = preset.cssBg;
      wpLayer.style.backgroundSize = 'cover';
      wpLayer.style.opacity = String(wpOp);
      wpLayer.style.filter = wpBlur > 0 ? `blur(${wpBlur}px)` : 'none';
      wpDim.style.display = 'none';
    } else {
      wpLayer.style.display = 'none';
      wpDim.style.display = 'none';
    }

    if (frostVeil) {
      const bf = Math.min(20, Math.max(0, Number(cfg.bgFrostBlur) || 0));
      frostVeil.style.display = bf > 0 ? 'block' : 'none';
    }
  }

  /**
   * 轻量化结构扫描：透明化顶层不透明壳层，为导航/卡片/输入框叠加真毛玻璃与 300Hz 棱镜闪光
   */
  function scanAndTagDomSurfaces() {
    if (!isEffectivelyOn() || !document.body) return;
    const vw = G.innerWidth || 1280;
    const vh = G.innerHeight || 800;

    // 1. 顶层容器透明壳层（让底层壁纸与极光透出到网页文字后面）
    const topKids = document.body.children;
    for (let i = 0; i < topKids.length; i++) {
      const el = topKids[i];
      if (!(el instanceof HTMLElement)) continue;
      if (el.id && el.id.startsWith('op-web-')) continue;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'NOSCRIPT' || tag === 'SVG') continue;
      if (el.getAttribute('data-op-web-shell') !== '1') {
        el.setAttribute('data-op-web-shell', '1');
      }
    }

    // 2. 自动识别深层全屏容器壳层（常见 SPA 根节点内部 1~3 层满屏容器）
    document.querySelectorAll('main, [role="main"], #root > div, #app > div, #__next > div, .app-container').forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      if (el.id && el.id.startsWith('op-web-')) return;
      if (el.getAttribute('data-op-web-glass') === '1') return;
      try {
        const bg = G.getComputedStyle(el).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          const r = el.getBoundingClientRect();
          if (r.width >= vw * 0.55 && r.height >= vh * 0.5) {
            el.setAttribute('data-op-web-shell', '1');
          }
        }
      } catch {}
    });

    // 3. 侧栏 / 顶栏 / 卡片 / 对话框 / 用户气泡真毛玻璃化
    const glassSelectors = [
      'nav', 'aside', 'header',
      '[role="dialog"]', '[role="menu"]',
      '[data-testid="sidebar"]',
      '[data-testid="user-message"]',
      '.font-claude-response',
      'form[class*="composer"]', 'form[class*="chat"]',
      '.card', '.Card', '.bili-header__bar', '#masthead-container',
      '.Box', '.BorderGrid-cell', '.Popover-message',
      '.Card.TopstoryItem', '.QuestionHeader',
      'article[data-testid="tweet"]',
    ].join(',');

    document.querySelectorAll(glassSelectors).forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      if (el.id && el.id.startsWith('op-web-')) return;
      if (el.closest(`#${IDS.drawer}, #${IDS.fab}, #${IDS.mascotStage}, #${IDS.vialWrap}`)) return;
      if (el.querySelector('video')) return;
      const r = el.getBoundingClientRect();
      if (!r || r.width < 48 || r.height < 28) return;
      if (el.getAttribute('data-op-web-glass') !== '1') {
        el.setAttribute('data-op-web-glass', '1');
      }
    });

    // 4. 挂载 300Hz 鼠标靠近棱镜闪光边框（主输入区、搜索栏、重点卡片与弹窗）
    if (cfg.hoverFlashEnabled) {
      const rimSelectors = [
        'textarea', '[contenteditable="true"][role="textbox"]', '.ProseMirror[contenteditable="true"]',
        'form', '[role="search"]', '[role="dialog"]',
        '[data-testid="user-message"]', 'article', '.card', '.Card',
      ].join(',');

      let rimCount = 0;
      document.querySelectorAll(rimSelectors).forEach((el) => {
        if (rimCount >= 36) return;
        if (!(el instanceof HTMLElement)) return;
        if (el.id && el.id.startsWith('op-web-')) return;
        if (el.closest(`#${IDS.drawer}, #${IDS.fab}`)) return;
        let targetBox = el;
        if (el.tagName === 'TEXTAREA' || el.getAttribute('contenteditable') === 'true') {
          targetBox = el.closest('form, fieldset, [class*="rounded"], [class*="border"], div') || el.parentElement || el;
        }
        if (!(targetBox instanceof HTMLElement) || targetBox === document.body || targetBox === document.documentElement) return;
        const r = targetBox.getBoundingClientRect();
        if (!r || r.width < 110 || r.height < 34 || r.width > vw * 0.98 || r.height > vh * 0.92) return;
        if (targetBox.getAttribute('data-ag-cs-prism-box') !== '1') {
          targetBox.setAttribute('data-ag-cs-prism-box', '1');
          targetBox.classList.add('surface-composer-card');
        }
        rimCount++;
      });
      try { prismRimCtl?.mountNewBoxes?.(); } catch {}
    }
  }

  /**
   * 注入全站 CSS（背景层永久 fixed 锁定防卡死，真毛玻璃 + claude.ai 变量适配 + 强力黑曜模式）
   */
  function ensureStyle() {
    let styleEl = document.getElementById(IDS.style);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = IDS.style;
      (document.head || document.documentElement).appendChild(styleEl);
    }

    const pal = getActivePalette();
    const effOn = isEffectivelyOn();
    const effDark = resolveEffectiveDark();
    const glassA = Math.min(0.92, Math.max(0.16, (Number(cfg.glassOpacity) || 64) / 100));
    const blurPx = Math.min(36, Math.max(0, Number(cfg.glassBlur) || 18));
    const frostPx = Math.min(18, Math.max(0, Number(cfg.bgFrostBlur) || 4));
    const auraA = Math.min(0.9, Math.max(0, (Number(cfg.auraOpacity) || 52) / 100));

    // 控制 UI + 永久 fixed 定位防卡死基线 CSS
    const baseControlCss = `
      #${IDS.baseBg},
      #${IDS.wpLayer},
      #${IDS.wpDim},
      #${IDS.revealCanvas},
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.frostVeil},
      #${IDS.waterCanvas} {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        pointer-events: none !important;
      }
      #${IDS.fab} {
        position: fixed !important;
        right: 18px;
        bottom: 18px;
        z-index: 2147483640 !important;
        height: 36px !important;
        padding: 0 12px 0 10px !important;
        gap: 6px !important;
        border-radius: 999px !important;
        border: 1px solid rgba(255, 255, 255, 0.30) !important;
        background: linear-gradient(135deg, ${pal.accent2}cc, ${pal.accent}cc 55%, rgba(15, 18, 30, 0.94)) !important;
        color: #ffffff !important;
        font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-size: 12px !important;
        font-weight: 600 !important;
        display: inline-flex !important;
        visibility: visible !important;
        opacity: 1 !important;
        align-items: center !important;
        justify-content: center !important;
        cursor: grab !important;
        pointer-events: auto !important;
        user-select: none !important;
        touch-action: none !important;
        box-shadow: 0 0 18px ${pal.glowA}, 0 6px 20px rgba(0, 0, 0, 0.42) !important;
        backdrop-filter: blur(12px) !important;
        transition: box-shadow .18s ease, border-color .18s ease !important;
      }
      #${IDS.fab}:hover {
        box-shadow: 0 0 28px ${pal.accent}cc, 0 8px 24px rgba(0, 0, 0, 0.55) !important;
      }
      #${IDS.fab}:active,
      #${IDS.fab}.is-dragging { cursor: grabbing !important; }
      #${IDS.fab}.is-disabled {
        background: rgba(24, 28, 42, 0.88) !important;
        border-color: rgba(248, 113, 113, 0.68) !important;
      }
      #${IDS.fab} .op-fab-lbl { white-space: nowrap !important; line-height: 1 !important; }
      #${IDS.drawer} {
        position: fixed !important;
        right: 18px;
        bottom: 64px;
        z-index: 2147483642 !important;
        width: 392px !important;
        max-height: 82vh !important;
        overflow-y: auto !important;
        border-radius: 16px !important;
        padding: 14px 16px !important;
        color: #f1f5f9 !important;
        font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-size: 12.5px !important;
        line-height: 1.4 !important;
        text-align: left !important;
        background: rgba(13, 16, 28, 0.93) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.72), 0 0 28px ${pal.glowA} !important;
        backdrop-filter: blur(22px) saturate(165%) !important;
        display: none;
        transform-origin: bottom right;
      }
      #${IDS.drawer}.op-open { display: block !important; }
      #${IDS.drawer} * { box-sizing: border-box !important; }
      #${IDS.drawer} .op-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      #${IDS.drawer} .op-title {
        font-weight: 700; font-size: 13.5px;
        background: linear-gradient(90deg, #fff, ${pal.accent2}, ${pal.accent});
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      }
      #${IDS.drawer} .op-tabs {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;
        margin-bottom: 10px; padding: 3px; border-radius: 10px; background: rgba(255,255,255,0.05);
      }
      #${IDS.drawer} .op-tab {
        padding: 5px 4px; border-radius: 7px; border: none; background: transparent;
        color: #94a3b8; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      #${IDS.drawer} .op-tab.is-active {
        background: linear-gradient(135deg, ${pal.accent}cc, ${pal.accent2}99);
        color: #fff; box-shadow: 0 2px 10px ${pal.glowA};
      }
      #${IDS.drawer} .op-row {
        display: flex; align-items: center; justify-content: space-between; margin: 8px 0; gap: 8px;
      }
      #${IDS.drawer} .op-col {
        display: flex; flex-direction: column; gap: 4px; margin: 8px 0;
      }
      #${IDS.drawer} label { color: #cbd5e1; font-size: 12px; }
      #${IDS.drawer} select, #${IDS.drawer} button {
        background: rgba(255,255,255,0.08); color: #f8fafc;
        border: 1px solid rgba(255,255,255,0.16); border-radius: 8px; padding: 4px 8px; font-size: 12px; cursor: pointer;
      }
      #${IDS.drawer} select:hover, #${IDS.drawer} button:hover { background: rgba(255,255,255,0.15); }
      #${IDS.drawer} select option { background: #101420; color: #f8fafc; }
      #${IDS.drawer} input[type="checkbox"] {
        appearance: none; -webkit-appearance: none; position: relative;
        width: 34px; height: 18px; border-radius: 999px;
        background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.22);
        cursor: pointer; flex-shrink: 0; transition: background-color .18s ease, border-color .18s ease;
      }
      #${IDS.drawer} input[type="checkbox"]::after {
        content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px;
        border-radius: 999px; background: #f8fafc; transition: transform .18s cubic-bezier(.22,1,.36,1);
      }
      #${IDS.drawer} input[type="checkbox"]:checked {
        background: ${pal.accent}; border-color: ${pal.accent2}; box-shadow: 0 0 10px ${pal.glowA};
      }
      #${IDS.drawer} input[type="checkbox"]:checked::after { transform: translateX(16px); }
      #${IDS.drawer} input[type="range"] { width: 100%; accent-color: ${pal.accent}; cursor: pointer; }
      #${IDS.drawer} .op-btn-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
      #${IDS.drawer} .op-btn-primary {
        flex: 1; background: linear-gradient(135deg, ${pal.accent}, ${pal.accent2});
        border: none; font-weight: 600; color: #fff;
      }
      #${IDS.drawer} .op-val { color: ${pal.accent2}; font-variant-numeric: tabular-nums; }
      #${IDS.drawer} .op-card {
        padding: 8px 10px; border-radius: 10px; margin: 6px 0;
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.10);
      }
      #${IDS.drawer} .op-hint {
        margin-top: 8px; padding: 6px 8px; border-radius: 8px;
        background: rgba(255,255,255,0.06); color: #94a3b8; font-size: 11px; line-height: 1.48;
      }
      #${IDS.drawer} .op-cast-grid {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 6px 0 8px;
      }
      #${IDS.drawer} .op-cast-slot {
        display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 2px;
        border-radius: 10px; border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04); cursor: pointer;
      }
      #${IDS.drawer} .op-cast-slot.is-on {
        border-color: ${pal.accent2};
        background: radial-gradient(circle at 50% 35%, ${pal.glowA}, rgba(255,255,255,0.06));
      }
      #${IDS.drawer} .op-cast-cv { width: 48px; height: 40px; image-rendering: pixelated; display: block; }
      #${IDS.drawer} .op-cast-lbl { font-size: 10px; color: #cbd5e1; white-space: nowrap; }
      #${IDS.drawer} .op-rule-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
      #${IDS.drawer} .op-chip {
        display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); font-size: 11px;
      }
      #${IDS.drawer} .op-chip button { border: none; background: transparent; padding: 0 2px; color: #f87171; }
    `;

    if (!effOn) {
      styleEl.textContent = `
        ${baseControlCss}
        #${IDS.baseBg},
        #${IDS.wpLayer},
        #${IDS.wpDim},
        #${IDS.revealCanvas},
        #${IDS.auraCanvas},
        #${IDS.rippleCanvas},
        #${IDS.frostVeil},
        #${IDS.waterCanvas},
        #${IDS.mascotStage},
        #${IDS.vialWrap} {
          display: none !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
      `;
      return;
    }

    const rigCss = G.__agDualMascotRig?.HABITAT_LIGHT_CSS || '';
    const forceDarkCss = cfg.themeMode === 'force-obsidian'
      ? `
        html {
          color-scheme: dark !important;
        }
        html, body {
          color: ${pal.textColor} !important;
        }
        [data-op-web-glass="1"] {
          color: ${pal.textColor} !important;
        }
        [data-op-web-shell="1"] :is(main, section, article, div, p, span, li, h1, h2, h3, h4, td, th, label) {
          color: inherit;
        }
        /* 严格保护图片、视频与播放器不被暗色规则破坏 */
        img, video, picture, canvas, svg, iframe,
        .bpx-player-video-wrap, .html5-video-player {
          filter: none !important;
          mix-blend-mode: normal !important;
        }
      `
      : '';

    const glassBg = effDark
      ? `rgba(${pal.panelRgb}, ${glassA})`
      : `rgba(${pal.surfaceRgb}, ${Math.max(0.45, glassA)})`;
    const glassBorder = effDark
      ? 'rgba(255, 255, 255, 0.12)'
      : 'rgba(15, 23, 42, 0.10)';

    styleEl.textContent = `
      ${rigCss}

      html, body {
        background: transparent !important;
        background-color: transparent !important;
      }

      /* 全站四层底层画布（严格低于正文 z-index，让壁纸与极光真正垫在文字背后） */
      #${IDS.baseBg}       { z-index: -4 !important; }
      #${IDS.wpLayer}      { z-index: -3 !important; }
      #${IDS.wpDim}        { z-index: -2 !important; }
      #${IDS.revealCanvas} { z-index: -2 !important; }
      #${IDS.auraCanvas}   { z-index: -1 !important; opacity: ${auraA}; }
      #${IDS.rippleCanvas} { z-index: -1 !important; opacity: 0.90; }
      #${IDS.frostVeil} {
        z-index: -1 !important;
        background: ${effDark ? 'rgba(10, 12, 20, 0.16)' : 'rgba(255, 255, 255, 0.18)'};
        backdrop-filter: ${frostPx > 0 ? `blur(${frostPx}px) saturate(118%)` : 'none'};
        -webkit-backdrop-filter: ${frostPx > 0 ? `blur(${frostPx}px) saturate(118%)` : 'none'};
      }
      #${IDS.waterCanvas}  { z-index: 2147482900 !important; }

      /* 顶层外壳透明化，透出背后黑曜石壁纸与流光 */
      [data-op-web-shell="1"] {
        background: transparent !important;
        background-color: transparent !important;
      }

      /* 侧栏 / 顶栏 / 卡片 / 对话框真毛玻璃渲染 */
      [data-op-web-glass="1"] {
        background: ${glassBg} !important;
        background-color: ${glassBg} !important;
        backdrop-filter: blur(${blurPx}px) saturate(155%) !important;
        -webkit-backdrop-filter: blur(${blurPx}px) saturate(155%) !important;
        border-color: ${glassBorder} !important;
      }

      /* Claude.ai 专属浅层透明变量适配，完美衔接原生暗黑/黑曜毛玻璃 */
      :root {
        --bg-000: transparent !important;
        --bg-100: ${effDark ? `rgba(${pal.surfaceRgb}, ${Math.max(0.28, glassA - 0.14)})` : `rgba(${pal.surfaceRgb}, 0.56)`} !important;
        --bg-200: ${glassBg} !important;
        --bg-300: ${glassBg} !important;
      }

      /* 300Hz 棱镜闪光宿主定位与内部画布 */
      [data-ag-cs-prism-box="1"] {
        position: relative;
      }
      [data-ag-cs-prism-box="1"] > .ag-cs-prism-rim-cv {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        border-radius: inherit !important;
        pointer-events: none !important;
        z-index: 8 !important;
      }

      ${forceDarkCss}

      /* 独立模式宠物舞台与液位瓶（协同模式自动隐藏） */
      #${IDS.mascotStage}.ag-cs-crab.ag-cs-dual-stage {
        position: fixed !important; left: 50%; bottom: 10px; transform: translateX(-50%);
        width: min(720px, 76vw); height: 84px; z-index: 2147482950 !important;
        pointer-events: none; user-select: none; overflow: visible;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor {
        position: absolute !important; inset: auto auto 0 0 !important;
        width: 96px !important; height: 84px !important;
        pointer-events: auto !important; cursor: grab !important; touch-action: none !important;
      }
      #${IDS.mascotStage} .ag-v2-mascot-canvas {
        width: 96px !important; height: 84px !important; display: block !important;
        image-rendering: pixelated !important; pointer-events: none !important;
      }
      #${IDS.mascotStage} .ag-v2-mini-pile {
        position: absolute !important; left: 12px !important; bottom: 1px !important;
        height: 32px !important; display: none; align-items: flex-end !important; pointer-events: none !important;
      }
      #${IDS.mascotStage} .ag-v2-mini-crab-canvas {
        position: absolute !important; inset: auto auto 0 0 !important;
        width: 40px !important; height: 32px !important;
        image-rendering: pixelated !important; pointer-events: auto !important; cursor: grab !important;
      }

      #${IDS.vialWrap} {
        position: fixed !important; right: 16px; bottom: 64px; z-index: 2147482960 !important;
        width: 48px; height: 112px; display: flex; align-items: center; justify-content: center;
        border-radius: 16px; background: rgba(${pal.panelRgb}, 0.62);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.36), 0 0 18px ${pal.glowA};
        backdrop-filter: blur(12px); cursor: pointer;
      }
      #${IDS.vialCanvas} { width: 46px; height: 108px; display: block; pointer-events: none; }
      #${IDS.vialTip} {
        position: absolute; right: 56px; bottom: 12px; padding: 5px 9px; border-radius: 8px;
        white-space: nowrap; font-size: 11px; color: #f8fafc;
        background: rgba(13, 16, 26, 0.92); border: 1px solid rgba(255, 255, 255, 0.14);
        opacity: 0; pointer-events: none; transition: opacity .15s ease;
      }
      #${IDS.vialWrap}:hover #${IDS.vialTip} { opacity: 1; }

      ${baseControlCss}
    `;
  }

  function applySavedFabPosition(fab) {
    if (!fab) return;
    const saved = loadFabPos();
    if (!saved) {
      fab.style.left = '';
      fab.style.top = '';
      fab.style.right = '18px';
      fab.style.bottom = '18px';
      return;
    }
    const r = fab.getBoundingClientRect();
    const w = r.width || 110;
    const h = r.height || 36;
    const vw = G.innerWidth || 1280;
    const vh = G.innerHeight || 800;
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    fab.style.left = `${Math.round(Math.max(8, Math.min(vw - w - 8, saved.left)))}px`;
    fab.style.top = `${Math.round(Math.max(8, Math.min(vh - h - 8, saved.top)))}px`;
  }

  function updateFabBadge() {
    const fab = document.getElementById(IDS.fab);
    if (!fab) return;
    const on = isEffectivelyOn();
    fab.classList.toggle('is-disabled', !on);
    const lbl = fab.querySelector('.op-fab-lbl');
    if (lbl) {
      if (!cfg.enabled) lbl.textContent = 'Prism 网页 · 已关';
      else if (isHostDisabled()) lbl.textContent = 'Prism · 此站已停';
      else lbl.textContent = 'Prism 网页';
    }
  }

  function positionDrawerSmart() {
    const fab = document.getElementById(IDS.fab);
    const drawer = document.getElementById(IDS.drawer);
    if (!drawer) return;
    const vw = G.innerWidth || 1280;
    const vh = G.innerHeight || 800;
    const dW = 392;
    if (!fab) return;
    const fr = fab.getBoundingClientRect();
    let left = Math.max(12, Math.min(vw - dW - 12, fr.right - dW));
    const spaceAbove = fr.top - 14;
    if (spaceAbove >= 280) {
      drawer.style.top = 'auto';
      drawer.style.bottom = `${Math.max(12, Math.round(vh - fr.top + 8))}px`;
      drawer.style.maxHeight = `${Math.max(240, Math.min(600, Math.round(fr.top - 18)))}px`;
      drawer.style.transformOrigin = 'bottom right';
    } else {
      drawer.style.bottom = 'auto';
      drawer.style.top = `${Math.max(12, Math.round(fr.bottom + 8))}px`;
      drawer.style.maxHeight = `${Math.max(240, Math.min(600, Math.round(vh - fr.bottom - 20)))}px`;
      drawer.style.transformOrigin = 'top right';
    }
    drawer.style.right = 'auto';
    drawer.style.left = `${Math.round(left)}px`;
  }

  function mountAuraAndFrostLoop() {
    let canvas = document.getElementById(IDS.auraCanvas);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = IDS.auraCanvas;
      document.body.prepend(canvas);
    }
    let frost = document.getElementById(IDS.frostVeil);
    if (!frost) {
      frost = document.createElement('div');
      frost.id = IDS.frostVeil;
      canvas.after(frost);
    }

    const syncSize = () => {
      const dpr = Math.min(2, G.devicePixelRatio || 1);
      const w = Math.max(1, G.innerWidth || 1280);
      const h = Math.max(1, G.innerHeight || 800);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      try { auraHandle?.resize?.(w, h, dpr); } catch {}
    };

    const rc = G.__agCsRippleCore;
    if (rc && typeof rc.mountBrandHorizonGlow === 'function') {
      try {
        auraHandle = rc.mountBrandHorizonGlow(canvas, { dark: resolveEffectiveDark() });
      } catch {
        try { auraHandle = rc.mountBrandHorizonGlow(canvas, { dark: resolveEffectiveDark(), prefer2D: true }); }
        catch { auraHandle = null; }
      }
    }

    syncSize();
    G.addEventListener('resize', syncSize);

    let lastTs = performance.now();
    const drawLoop = (now) => {
      if (destroyed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (isEffectivelyOn() && !document.hidden) {
        const pal = getActivePalette();
        if (auraHandle && typeof auraHandle.draw === 'function') {
          try {
            auraHandle.draw(now, {
              dark: pal.isDark,
              strength: 0.90,
              reach: 0.72,
              prism: 0.95,
              surge: 0.16,
              speed: 1.0,
              continuous: true,
              spectrum: pal.spectrum,
              ambientIntensity: 0.92,
            });
          } catch {}
        }
        if (!cfg.coopMode && cfg.vialEnabled && vialHandle && typeof vialHandle.step === 'function') {
          try {
            if (!vialHandle.isSettled?.()) vialHandle.step(dtSec);
          } catch {}
        }
      }
      auraRaf = requestAnimationFrame(drawLoop);
    };
    auraRaf = requestAnimationFrame(drawLoop);
  }

  function emitWaterRings(x, y, mode = 'move') {
    if (!isEffectivelyOn() || !cfg.waterRingEnabled || cfg.coopMode) return;
    const pal = getActivePalette();
    if (mode === 'click') {
      for (let i = 0; i < 3; i++) {
        waterRings.push({
          x, y, r: 6 + i * 6, maxR: 195 - i * 24, speed: 0.105 - i * 0.014,
          alpha: 0.54 - i * 0.12, lineWidth: 2.1 - i * 0.35, color: pal.rippleColors[i % pal.rippleColors.length],
        });
      }
      return;
    }
    if (waterRings.length < 30) {
      waterRings.push({
        x, y, r: 4, maxR: 66, speed: 0.085, alpha: 0.22, lineWidth: 1.4,
        color: pal.rippleColors[waterRings.length % pal.rippleColors.length],
      });
    }
  }

  /**
   * 同步网页自定义壁纸 DataURL，供“点击水波揭幕隐藏壁纸”使用
   */
  function syncWebRevealImageSource() {
    const dataUrl = customWallpaper?.dataUrl ? String(customWallpaper.dataUrl) : '';
    if (dataUrl === revealLoadedDataUrl) return;
    revealLoadedDataUrl = dataUrl;
    if (!dataUrl) {
      revealCustomImg = null;
      revealBufDirty = true;
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (revealLoadedDataUrl === dataUrl) {
        revealCustomImg = img;
        revealBufDirty = true;
      }
    };
    img.onerror = () => {
      if (revealLoadedDataUrl === dataUrl) {
        revealCustomImg = null;
        revealBufDirty = true;
      }
    };
    img.src = dataUrl;
  }

  /**
   * 预渲染网页底层揭幕图（优先用户自选壁纸，否则按当前星云/极光/黑曜预设绘制）
   */
  function rebuildWebRevealBuffer(vw, vh, rDpr) {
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
      const sc = Math.max(bw / iw, bh / ih);
      const dw = iw * sc;
      const dh = ih * sc;
      ctx.drawImage(revealCustomImg, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
      revealBufDirty = false;
      return;
    }

    const pal = getActivePalette();
    const bg = ctx.createLinearGradient(0, 0, bw, bh);
    if (cfg.wallpaperPreset === 'aurora-veil') {
      bg.addColorStop(0, '#041214');
      bg.addColorStop(0.55, '#071b2b');
      bg.addColorStop(1, '#040a14');
    } else if (cfg.wallpaperPreset === 'nebula-deep') {
      bg.addColorStop(0, '#09071a');
      bg.addColorStop(0.5, '#190e38');
      bg.addColorStop(1, '#081b2e');
    } else {
      bg.addColorStop(0, '#070914');
      bg.addColorStop(0.5, '#120f28');
      bg.addColorStop(1, '#061320');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, bw, bh);

    const g1 = ctx.createRadialGradient(bw * 0.28, bh * 0.34, 0, bw * 0.28, bh * 0.34, Math.max(bw, bh) * 0.56);
    g1.addColorStop(0, `${pal.accent}cc`);
    g1.addColorStop(0.45, `${pal.accent2}44`);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, bw, bh);

    const g2 = ctx.createRadialGradient(bw * 0.72, bh * 0.68, 0, bw * 0.72, bh * 0.68, Math.max(bw, bh) * 0.52);
    g2.addColorStop(0, `${pal.accent3}bb`);
    g2.addColorStop(0.45, `${pal.accent}38`);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, bw, bh);
    revealBufDirty = false;
  }

  function spawnWebRevealRipple(x, y, opts = null) {
    if (!isEffectivelyOn() || cfg.wallpaperMode !== 'ripple-reveal') return;
    const o = opts || {};
    const maxR = Math.max(80, Math.min(800, Number(o.maxR ?? cfg.revealRadius) || 380));
    const duration = Math.max(300, Math.min(4000, Number(o.duration ?? cfg.revealDuration) || 1500));
    if (revealRipples.length >= 20) revealRipples.shift();
    revealRipples.push({
      x,
      y,
      born: performance.now(),
      maxR,
      duration,
      alphaScale: Number.isFinite(o.alphaScale) ? o.alphaScale : 1,
      shape: o.shape || (cfg.revealShape === 'ring' ? 'ring' : 'disc'),
    });

    if (!o.skipRing) {
      const pal = getActivePalette();
      waterRings.push({
        x, y,
        r: 12,
        maxR: maxR * 1.02,
        speed: 0.082,
        alpha: 0.50,
        lineWidth: 2.2,
        color: pal.rippleColors[0],
      });
    }
  }

  /**
   * 网页版鼠标滑过插值生成连续丝带节点（在水波揭幕模式下沿光标轨迹浮现隐藏壁纸）
   */
  function spawnWebRevealTrailPoint(x, y) {
    if (!isEffectivelyOn() || cfg.wallpaperMode !== 'ripple-reveal' || !cfg.revealTrailEnabled) {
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
      if (revealTrailPts.length >= 72) revealTrailPts.shift();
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

  /**
   * 解析网页当前精确文本光标（Caret）或活动输入区屏幕坐标（绝不读取任何输入字符）
   */
  function getDomTypingAnchorPos() {
    try {
      const sel = G.getSelection?.();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0).cloneRange();
        range.collapse(true);
        let rect = range.getBoundingClientRect();
        if ((!rect || (rect.width === 0 && rect.height === 0)) && range.getClientRects) {
          const rects = range.getClientRects();
          if (rects && rects.length > 0) rect = rects[0];
        }
        if (rect && (rect.left > 0 || rect.top > 0)) {
          return { x: rect.left + 4, y: rect.top + Math.max(8, rect.height * 0.5) };
        }
      }
    } catch {}

    const ae = document.activeElement;
    if (ae && ae instanceof HTMLElement) {
      const r = ae.getBoundingClientRect();
      if (r && r.width > 10 && r.height > 10) {
        return {
          x: Math.max(20, Math.min((G.innerWidth || 1280) - 20, r.left + Math.min(r.width * 0.35, 180))),
          y: Math.max(20, Math.min((G.innerHeight || 800) - 20, r.top + r.height * 0.5)),
        };
      }
    }
    return { x: (G.innerWidth || 1280) * 0.5, y: (G.innerHeight || 800) * 0.72 };
  }

  function handleWebTypingPulse(CW, CH) {
    if (!isEffectivelyOn()) return;
    const now = performance.now();
    if (now - lastTypingAt < 70) return;
    lastTypingAt = now;

    const pt = getDomTypingAnchorPos();
    const pal = getActivePalette();

    if (cfg.typingRippleEnabled) {
      const rMax = Math.max(50, Math.min(260, Number(cfg.typingRippleRadius) || 120));
      waterRings.push({
        x: pt.x, y: pt.y, r: 5, maxR: rMax, speed: 0.115, alpha: 0.44, lineWidth: 1.85,
        color: pal.rippleColors[waterRings.length % pal.rippleColors.length],
      });
      waterRings.push({
        x: pt.x, y: pt.y, r: 2, maxR: Math.round(rMax * 0.62), speed: 0.125, alpha: 0.34, lineWidth: 1.3,
        color: pal.rippleColors[(waterRings.length + 1) % pal.rippleColors.length],
      });
      if (cfg.rippleEnabled && waveField && typeof waveField.disturb === 'function') {
        try {
          waveField.disturb(Math.floor(pt.x / CW), Math.floor(pt.y / CH), { amplitudeScale: 0.62, radiusScale: 0.7 });
          glyphField?.invalidate?.();
        } catch {}
      }
    }

    if (cfg.typingRevealEnabled && cfg.wallpaperMode === 'ripple-reveal') {
      const rMax = Math.max(50, Math.min(260, Number(cfg.typingRippleRadius) || 120));
      spawnWebRevealRipple(pt.x, pt.y, {
        maxR: Math.round(rMax * 1.1),
        duration: 760,
        alphaScale: 0.68,
        shape: 'disc',
        skipRing: true,
      });
    }
  }

  function mountRippleAndWaterCanvases() {
    let canvas = document.getElementById(IDS.rippleCanvas);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = IDS.rippleCanvas;
      document.body.prepend(canvas);
    }

    let revealCv = document.getElementById(IDS.revealCanvas);
    if (!revealCv) {
      revealCv = document.createElement('canvas');
      revealCv.id = IDS.revealCanvas;
      canvas.after(revealCv);
    }

    let waterCv = document.getElementById(IDS.waterCanvas);
    if (!waterCv) {
      waterCv = document.createElement('canvas');
      waterCv.id = IDS.waterCanvas;
      document.body.appendChild(waterCv);
    }

    const rc = G.__agCsRippleCore;
    const CW = rc?.RIPPLE?.cellWidth || 7;
    const CH = rc?.RIPPLE?.cellHeight || 15;
    let useNativeCore = false;
    let dpr = Math.min(2, G.devicePixelRatio || 1);
    let revealDpr = Math.min(1.5, G.devicePixelRatio || 1);
    let lastTs = performance.now();

    const rebuildField = () => {
      dpr = Math.min(2, G.devicePixelRatio || 1);
      revealDpr = Math.min(1.5, G.devicePixelRatio || 1);
      const w = Math.max(1, G.innerWidth || 1280);
      const h = Math.max(1, G.innerHeight || 800);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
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
          else glyphField = rc.createGlyphField(canvas, cols, rows, waveField, { prefer2D: false });
          useNativeCore = !!(glyphField && glyphField.mode !== 'none');
        } catch {
          useNativeCore = false;
        }
      }
    };

    rebuildField();
    G.addEventListener('resize', rebuildField);

    G.addEventListener('pointermove', (e) => {
      if (!isEffectivelyOn()) return;
      const now = performance.now();
      const x = Number(e.clientX), y = Number(e.clientY);
      ptrAura.x = x; ptrAura.y = y; ptrAura.active = true; lastMoveTs = now;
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
      prevMoveX = x; prevMoveY = y; lastMoveMs = now;
      spawnWebRevealTrailPoint(x, y);
      if (now - lastWaterMoveTs >= 32) {
        lastWaterMoveTs = now;
        emitWaterRings(x, y, 'move');
      }
      try { prismRimCtl?.onPointerMove?.(e); } catch {}
    }, { passive: true });

    // 网页内打字跟着绽放小水波（绝不读取任何按键字符，仅捕获编辑框与输入脉冲）
    document.addEventListener('input', () => handleWebTypingPulse(CW, CH), true);
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta' || e.key === 'CapsLock') return;
      handleWebTypingPulse(CW, CH);
    }, true);

    G.addEventListener('pointerdown', (e) => {
      if (!isEffectivelyOn() || e.button !== 0) return;
      const x = Number(e.clientX), y = Number(e.clientY);
      if (cfg.rippleEnabled && waveField && typeof waveField.disturb === 'function') {
        try {
          waveField.disturb(Math.floor(x / CW), Math.floor(y / CH), { amplitudeScale: 1.2, radiusScale: 1.15 });
          glyphField?.invalidate?.();
        } catch {}
      }
      emitWaterRings(x, y, 'click');
      spawnWebRevealRipple(x, y);
    }, { passive: true });

    const loop = (now) => {
      if (destroyed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const effOn = isEffectivelyOn();
      const pal = getActivePalette();

      if (!effOn || !cfg.rippleEnabled || document.hidden) {
        if (!useNativeCore) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      } else {
        if (waveField && typeof waveField.advance === 'function') {
          try { waveField.advance(dtSec, 12); } catch {}
        }
        if (ptrAura.active) {
          const age = now - lastMoveTs;
          if (age > 1200) { ptrAura.active = false; ptrAura.strength = 0; }
          else ptrAura.strength = age <= 750 ? 1 : (1200 - age) / 450;
        }
        if (useNativeCore && glyphField && typeof glyphField.draw === 'function') {
          try {
            glyphField.draw(now, {
              ink: pal.inkRgb,
              wave: pal.waveRgb,
              dark: pal.isDark,
              conv: true,
              alphaScale: 0.62,
              nebulaLiftScale: 0.65,
              auraLiftScale: 0.78,
              prismStrength: 0.92,
              ambientIntensity: 0.9,
              spectrum: cfg.accentTone !== 'follow' ? cfg.accentTone : pal.spectrum,
              aura: ptrAura,
              auraPhase: now * 0.0006,
            }, false);
          } catch {
            useNativeCore = false;
          }
        }
      }

      const isRevealMode = cfg.wallpaperMode === 'ripple-reveal';
      const revCtx = revealCv.getContext('2d');
      if (revCtx) {
        if (!effOn || !isRevealMode || document.hidden) {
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
              rebuildWebRevealBuffer(vw, vh, revealDpr);
            }
            const maxAlpha = Math.min(1, Math.max(0.15, (Number(cfg.wallpaperOpacity) || 74) / 100));
            revCtx.clearRect(0, 0, revealCv.width, revealCv.height);
            revCtx.save();
            revCtx.scale(revealDpr, revealDpr);
            revCtx.globalCompositeOperation = 'source-over';

            // 鼠标滑过光带轨迹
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

            // 点击水波与打字小水波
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
            const isGif = Boolean(revealCustomImg && /^data:image\/gif/i.test(revealLoadedDataUrl));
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

      const wCtx = waterCv.getContext('2d');
      if (wCtx) {
        wCtx.clearRect(0, 0, waterCv.width, waterCv.height);
        const allowRings = (!cfg.coopMode && cfg.waterRingEnabled) || cfg.typingRippleEnabled || (isRevealMode && revealRipples.length > 0);
        if (effOn && allowRings && !document.hidden) {
          wCtx.save();
          wCtx.scale(dpr, dpr);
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
          }
          wCtx.restore();
        }
      }

      rippleRaf = requestAnimationFrame(loop);
    };
    rippleRaf = requestAnimationFrame(loop);
  }

  function syncPrismRimController() {
    try { prismRimCtl?.teardown?.(); } catch {}
    prismRimCtl = null;
    if (!isEffectivelyOn() || !cfg.hoverFlashEnabled) return;
    const rimMod = G.__agPrismRimCanvas;
    if (!rimMod || typeof rimMod.createPrismRimCanvasController !== 'function') return;

    try {
      prismRimCtl = rimMod.createPrismRimCanvasController({
        isDestroyed: () => destroyed,
        isDarkTheme: () => resolveEffectiveDark(),
        motionReduced: () => !isEffectivelyOn() || !cfg.hoverFlashEnabled,
        getMinFrameGapMs: () => 0,
        getAmbientIntensity: () => 1,
        getAccentTone: () => resolveAccentTone(),
        canMountRealCanvas: (el) => !!(el && el.isConnected),
        setAttrIfChanged: (el, k, v) => { if (el && el.getAttribute?.(k) !== String(v)) el.setAttribute(k, String(v)); },
        runGuardedMut: (fn) => fn(),
        getActiveCrystalTrack: () => null,
        setCrystalPointerClient: () => {},
        onPointerActivity: () => {},
        onComposerRimUpdate: (info) => { try { mascotHandle?.setRimLight?.(info); } catch {} },
      });
      scanAndTagDomSurfaces();
      prismRimCtl.rescanNow?.();
    } catch {
      prismRimCtl = null;
    }
  }

  function syncMascotStage() {
    try { mascotHandle?.dispose?.(); } catch {}
    mascotHandle = null;

    let stage = document.getElementById(IDS.mascotStage);
    if (!stage) {
      stage = document.createElement('div');
      stage.id = IDS.mascotStage;
      stage.className = 'ag-cs-crab ag-cs-dual-stage';
      document.body.appendChild(stage);
    }
    stage.innerHTML = '';

    const showMascot = isEffectivelyOn() && !cfg.coopMode && cfg.mascotEnabled && cfg.mascot !== 'off';
    if (!showMascot) {
      stage.style.display = 'none';
      return;
    }
    stage.style.display = 'block';

    const rig = G.__agDualMascotRig;
    const spec = normalizeMascotSpec(cfg.mascot);
    if (rig && typeof rig.mountDualMascotStage === 'function') {
      try {
        mascotHandle = rig.mountDualMascotStage(stage, {
          camp: 'claude',
          mascot: spec,
          streaming: false,
          streamTier: 2,
          hasError: false,
          yieldMode: 'normal',
          leapOffsetY: 0,
          popoverRightWidth: 0,
          leftReserveWidth: 0,
          rightReserveWidth: 0,
          miniPileEnabled: /minis$|\+m$/.test(spec),
          orchestrator: false,
          reducedMotion: false,
        });
        mascotHandle?.setHabitatPreview?.(cfg.habitatMode || 'auto');
        mascotHandle?.resume?.();
      } catch {
        mascotHandle = null;
      }
    }
  }

  function syncVialWidget() {
    try { vialHandle?.dispose?.(); } catch {}
    vialHandle = null;
    document.getElementById(IDS.vialWrap)?.remove?.();

    if (!isEffectivelyOn() || cfg.coopMode || !cfg.vialEnabled) return;
    const vc = G.__agVialCore;
    if (!vc || typeof vc.mountPhysicalWaterVial !== 'function') return;

    const wrap = document.createElement('div');
    wrap.id = IDS.vialWrap;
    wrap.title = '页面滚动能量瓶（点击摇晃）';

    const cv = document.createElement('canvas');
    cv.id = IDS.vialCanvas;
    wrap.appendChild(cv);

    const tip = document.createElement('div');
    tip.id = IDS.vialTip;
    tip.textContent = '页面阅读深度 GPU 液位瓶';
    wrap.appendChild(tip);
    document.body.appendChild(wrap);

    const getScrollRatio = () => {
      const maxS = Math.max(1, (document.documentElement?.scrollHeight || 0) - (G.innerHeight || 800));
      const p = Math.min(1, Math.max(0, (G.scrollY || 0) / maxS));
      return Math.max(0.18, Math.min(0.95, 0.22 + p * 0.72));
    };

    wrap.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        vialHandle?.impulse?.(2.4);
        vialHandle?.spawnDroplet?.();
        vialHandle?.wake?.();
      } catch {}
    });

    try {
      vialHandle = vc.mountPhysicalWaterVial(cv, {
        fill: getScrollRatio(),
        maxTokens: 100,
        reduceMotion: false,
        getState: () => ({
          isDark: getActivePalette().isDark,
          lightPreset: getActivePalette().lightPreset,
          accentTone: resolveAccentTone(),
          camp: 'claude',
          fill: getScrollRatio(),
          maxTokens: 100,
          critical: false,
          hoveredSlice: -1,
          streaming: false,
          ratios: [0.10, 0.34, 0.16],
        }),
      });
      vialHandle?.step?.(0.016);
    } catch {
      vialHandle = null;
    }
  }

  function syncSmoothCaretAndMotion() {
    try { motionBinding?.unbind?.(); } catch {}
    motionBinding = null;
    try { caretHandle?.dispose?.(); } catch {}
    caretHandle = null;

    if (!isEffectivelyOn()) return;
    if (cfg.springMotionEnabled && G.__agMotionEngine?.bindMicroInteractions) {
      try { motionBinding = G.__agMotionEngine.bindMicroInteractions(document, { motionTier: 'ultra' }); }
      catch { motionBinding = null; }
    }
    if (cfg.smoothCaret && G.__agSmoothCaret?.createSmoothCaret) {
      try {
        caretHandle = G.__agSmoothCaret.createSmoothCaret({
          isDestroyed: () => destroyed,
          isEnabled: () => isEffectivelyOn() && cfg.smoothCaret,
          isReducedMotion: () => false,
          isDark: () => resolveEffectiveDark(),
        });
        caretHandle?.attach?.(document);
      } catch {
        caretHandle = null;
      }
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(fr.error || new Error('读取图片失败'));
      fr.readAsDataURL(file);
    });
  }

  function stopCastPreviewLoop() {
    if (stagePreviewTimer) {
      clearInterval(stagePreviewTimer);
      stagePreviewTimer = 0;
    }
  }

  function startCastPreviewLoop(drawer) {
    stopCastPreviewLoop();
    if (!drawerOpen || activeTab !== 'effects') return;
    const art = G.__agDualMascotRig?.mascotArt;
    if (!art) return;
    const canvases = Array.from(drawer.querySelectorAll('.op-cast-cv'));
    if (!canvases.length) return;
    let tick = 0;
    const drawAll = () => {
      if (!drawerOpen || activeTab !== 'effects') {
        stopCastPreviewLoop();
        return;
      }
      tick++;
      for (const cv of canvases) {
        const sp = cv.getAttribute('data-cast-kind');
        const ctx = cv.getContext('2d');
        if (!ctx) continue;
        ctx.clearRect(0, 0, cv.width, cv.height);
        try {
          if (sp === 'minis') art.drawMiniCrab(ctx, 'cowboy', tick % 2 ? 'walk0' : 'walk1', 5, 6, 2);
          else {
            const kind = sp === 'c' ? 'clawd' : sp === 'k' ? 'cat' : sp === 'd' ? 'dragon' : 'whale';
            art.drawMainActor(ctx, kind, 'walk', tick, 4, 2, 2, {});
          }
        } catch {}
      }
    };
    drawAll();
    stagePreviewTimer = setInterval(drawAll, 160);
  }

  function applyAllAndSave(saveToStorage = true) {
    if (saveToStorage) {
      void storageSet({ [CFG_KEY]: cfg });
    }
    syncRootAttributes();
    ensureStyle();
    syncBackgroundLayers();
    scanAndTagDomSurfaces();
    syncPrismRimController();
    syncMascotStage();
    syncVialWidget();
    syncSmoothCaretAndMotion();
    updateFabBadge();
    if (drawerOpen) G.__opWebRenderDrawer?.();
  }

  function mountControlUi() {
    let fab = document.getElementById(IDS.fab);
    if (!fab) {
      fab = document.createElement('button');
      fab.id = IDS.fab;
      fab.type = 'button';
      fab.title = 'Obsidian Prism 网页真毛玻璃设置（可拖拽 · Alt+Shift+P）';
      fab.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><line x1="12" y1="22" x2="12" y2="8.5"/><polyline points="22 8.5 12 8.5 2 8.5"/></svg><span class="op-fab-lbl">Prism 网页</span>`;
      document.body.appendChild(fab);
    }
    applySavedFabPosition(fab);
    updateFabBadge();

    let drawer = document.getElementById(IDS.drawer);
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = IDS.drawer;
      document.body.appendChild(drawer);
    }

    const rig = G.__agDualMascotRig;
    const readRoster = () => {
      if (rig?.parseMascotSpec) return rig.parseMascotSpec(normalizeMascotSpec(cfg.mascot)) || { c: 1, k: 1, d: 1, w: 1, minis: true };
      return { c: 1, k: 1, d: 1, w: 1, minis: true };
    };

    const rowChk = (key, label) => `
      <div class="op-row">
        <label>${label}</label>
        <input type="checkbox" data-op-key="${key}" ${cfg[key] ? 'checked' : ''}>
      </div>
    `;
    const rowRange = (key, label, min, max, unit) => `
      <div class="op-col">
        <div class="op-row" style="margin:0"><label>${label}</label><span class="op-val">${cfg[key]}${unit}</span></div>
        <input type="range" min="${min}" max="${max}" value="${cfg[key]}" data-op-key="${key}">
      </div>
    `;

    const renderDrawer = () => {
      stopCastPreviewLoop();
      const hostOn = !isHostDisabled();
      const roster = readRoster();
      const castMeta = [
        { key: 'c', label: '小螃蟹' },
        { key: 'k', label: '小猫咪' },
        { key: 'd', label: '火龙' },
        { key: 'w', label: '鲸鱼' },
        { key: 'minis', label: '迷你蟹群' },
      ];

      let bodyHtml = '';
      if (activeTab === 'glass') {
        bodyHtml = `
          ${rowChk('enabled', '启用网页全站真毛玻璃总开关')}
          <div class="op-row">
            <label>当前网站 (${HOSTNAME})</label>
            <button type="button" class="${hostOn ? 'op-btn-primary' : ''}" data-op-act="toggle-host">
              ${hostOn ? '已开启 · 点此在当前站关闭' : '已屏蔽 · 点此恢复当前站'}
            </button>
          </div>
          <div class="op-row">
            <label>运行架构（与桌面全局联动）</label>
            <select data-op-key="coopMode">
              <option value="true" ${cfg.coopMode ? 'selected' : ''}>协同模式（桌面负责桌宠，浏览器专注毛玻璃）</option>
              <option value="false" ${!cfg.coopMode ? 'selected' : ''}>独立完整模式（浏览器内也开启四宠与液位瓶）</option>
            </select>
          </div>
          <div class="op-row">
            <label>网页主题适应策略</label>
            <select data-op-key="themeMode">
              <option value="auto" ${cfg.themeMode === 'auto' ? 'selected' : ''}>智能明暗（暗站黑曜玻璃 / 亮站水晶玻璃）</option>
              <option value="force-obsidian" ${cfg.themeMode === 'force-obsidian' ? 'selected' : ''}>强力黑曜模式（所有网页均转深邃黑曜玻璃）</option>
            </select>
          </div>
          ${rowRange('glassOpacity', '面板/卡片毛玻璃遮罩浓度', 18, 90, '%')}
          ${rowRange('glassBlur', '毛玻璃高斯模糊半径', 0, 32, 'px')}
          ${rowRange('bgFrostBlur', '全局底层磨砂雾度', 0, 16, 'px')}
        `;
      } else if (activeTab === 'wallpaper') {
        bodyHtml = `
          <div class="op-row">
            <label>光学配色方案</label>
            <select data-op-key="palette">
              ${Object.entries(PALETTES).map(([k, v]) => `<option value="${k}" ${cfg.palette === k ? 'selected' : ''}>${v.name}</option>`).join('')}
            </select>
          </div>
          <div class="op-row">
            <label>棱镜闪光色调</label>
            <select data-op-key="accentTone">
              <option value="follow" ${cfg.accentTone === 'follow' ? 'selected' : ''}>跟随配色</option>
              <option value="cobalt" ${cfg.accentTone === 'cobalt' ? 'selected' : ''}>钴蓝流光</option>
              <option value="iris" ${cfg.accentTone === 'iris' ? 'selected' : ''}>鸢尾紫极光</option>
              <option value="amber" ${cfg.accentTone === 'amber' ? 'selected' : ''}>暖金琥珀</option>
              <option value="mono" ${cfg.accentTone === 'mono' ? 'selected' : ''}>极简银白</option>
            </select>
          </div>
          <div class="op-row">
            <label>底层壁纸显示方式</label>
            <select data-op-key="wallpaperMode">
              <option value="always" ${cfg.wallpaperMode === 'always' ? 'selected' : ''}>常驻作为背景</option>
              <option value="ripple-reveal" ${cfg.wallpaperMode === 'ripple-reveal' ? 'selected' : ''}>点击水波揭幕（平时隐藏）</option>
            </select>
          </div>
          ${cfg.wallpaperMode === 'ripple-reveal' ? `
            <div class="op-card">
              <div style="font-size:11px;color:#38bdf8;margin-bottom:4px;">平时壁纸隐藏，点击网页任意位置时在文字背后随水波浮现后消散</div>
              <div class="op-row">
                <label>水波显影形态</label>
                <select data-op-key="revealShape">
                  <option value="disc" ${cfg.revealShape === 'disc' ? 'selected' : ''}>整圆水波内浮现</option>
                  <option value="ring" ${cfg.revealShape === 'ring' ? 'selected' : ''}>扩散光环扫过</option>
                </select>
              </div>
              ${rowRange('revealRadius', '水波最大扩散半径', 160, 680, 'px')}
              ${rowRange('revealDuration', '浮现到消散总时长', 600, 3200, 'ms')}
              ${rowChk('revealTrailEnabled', '鼠标滑过拖出光带显影')}
              ${rowRange('revealTrailRadius', '鼠标光带显影宽度', 40, 220, 'px')}
              ${rowRange('revealTrailDuration', '鼠标光带消散时长', 250, 1800, 'ms')}
            </div>
          ` : ''}
          <div class="op-row">
            <label>内置黑曜底层壁纸预设</label>
            <select data-op-key="wallpaperPreset">
              ${Object.entries(WALLPAPER_PRESETS).map(([k, v]) => `<option value="${k}" ${cfg.wallpaperPreset === k ? 'selected' : ''}>${v.name}</option>`).join('')}
            </select>
          </div>
          <div class="op-card">
            <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:6px;">
              自定义全站底层壁纸：${customWallpaper?.name ? `当前「${customWallpaper.name}」` : '支持本地图片 / GIF'}
            </div>
            <div class="op-btn-row" style="margin-top:0;">
              <button type="button" class="op-btn-primary" data-op-act="pick-wp">选择本地壁纸</button>
              <button type="button" data-op-act="clear-wp">清除自定义图</button>
            </div>
            <input type="file" id="op-web-wp-input" accept="image/*" style="display:none">
          </div>
          ${rowRange('auraOpacity', '底层霓虹极光亮度', 0, 90, '%')}
          ${rowRange('wallpaperOpacity', '底层壁纸不透明度', 0, 100, '%')}
          ${rowRange('wallpaperBlur', '底层壁纸模糊度', 0, 28, 'px')}
          ${rowRange('wallpaperDim', '自定义壁纸压暗护眼度', 0, 82, '%')}
        `;
      } else if (activeTab === 'effects') {
        bodyHtml = `
          <div class="op-card">
            ${rowChk('typingRippleEnabled', '网页打字时在光标处绽放小水波')}
            ${rowChk('typingRevealEnabled', '打字小水波同步微显隐藏壁纸')}
            ${rowRange('typingRippleRadius', '打字小水波扩散半径', 60, 240, 'px')}
          </div>
          ${rowChk('rippleEnabled', '底层 WebGL2 流体字符波场')}
          ${rowChk('hoverFlashEnabled', '300Hz 页面输入框与卡片靠近闪光')}
          ${rowChk('smoothCaret', '平滑弹性输入光标')}
          ${rowChk('springMotionEnabled', '按钮与面板弹簧微交互')}
          <div class="op-card">
            ${cfg.coopMode ? '<div style="font-size:11px;color:#fbbf24;margin-bottom:4px;">当前为「协同模式」，已自动隐藏浏览器内重复桌宠与液位瓶；若需浏览器内单独展示请切到独立模式。</div>' : ''}
            ${rowChk('mascotEnabled', '浏览器内显示四宠+迷你蟹群')}
            ${rowChk('vialEnabled', '浏览器内显示阅读深度液位瓶')}
            ${rowChk('waterRingEnabled', '浏览器内显示点击水波光环')}
          </div>
          <div class="op-cast-grid">
            ${castMeta.map((m) => `
              <div class="op-cast-slot ${roster[m.key] ? 'is-on' : ''}" data-op-cast="${m.key}">
                <canvas class="op-cast-cv" width="48" height="40" data-cast-kind="${m.key}"></canvas>
                <span class="op-cast-lbl">${m.label}</span>
              </div>
            `).join('')}
          </div>
          <div class="op-row">
            <label>桌面栖息地道具</label>
            <select data-op-key="habitatMode">
              ${Object.entries(HABITAT_LABELS).map(([k, v]) => `<option value="${k}" ${cfg.habitatMode === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
        `;
      } else {
        const disabled = Array.isArray(cfg.disabledHosts) ? cfg.disabledHosts : [];
        bodyHtml = `
          <div class="op-card">
            <div style="font-size:11.5px;color:#94a3b8;margin-bottom:6px;">
              当前访问站点：<strong style="color:#fff">${HOSTNAME}</strong>（${hostOn ? '已应用真毛玻璃与极光' : '已屏蔽特效'}）
            </div>
            <div class="op-btn-row" style="margin-top:0;">
              <button type="button" class="op-btn-primary" data-op-act="toggle-host">
                ${hostOn ? '把当前网站加入屏蔽名单' : '取消屏蔽当前网站'}
              </button>
            </div>
          </div>
          ${disabled.length ? `
            <div class="op-card">
              <div style="font-size:11px;color:#94a3b8;">已屏蔽域名列表（点击 × 恢复）：</div>
              <div class="op-rule-chips">
                ${disabled.map((h) => `<span class="op-chip">${h} <button type="button" data-op-enable-host="${h}">×</button></span>`).join('')}
              </div>
            </div>
          ` : '<div class="op-hint">暂无已屏蔽网站；遇到排版特殊的网页可随时一键屏蔽，修改会实时同步所有浏览器标签页。</div>'}
          <div class="op-btn-row" style="margin-top:8px;">
            <button type="button" style="flex:1" data-op-act="reset-fab">重置按钮位置</button>
            <button type="button" style="flex:1" data-op-act="reset">恢复全部默认</button>
          </div>
          <div class="op-hint">快捷键：<b>Alt + Shift + P</b> 或点击浏览器右上角扩展图标即可随时呼出本面板。</div>
          <!-- 内置开源协议与上游光学引擎致谢卡片（GPL-3.0 合规署名） -->
          <div class="op-card" style="margin-top:8px;">
            <div style="font-size:11.5px;font-weight:700;color:#e2e8f0;margin-bottom:4px;">关于与开源致谢 · GPL-3.0</div>
            <div style="font-size:10.5px;line-height:1.55;color:#94a3b8;">
              独立社区衍生项目（非官方分支），核心光学与桌宠引擎衍生自 <a href="https://github.com/RMvdesi/obsidian-prism" target="_blank" rel="noopener noreferrer" style="color:#67e8f9;text-decoration:underline;">RMvdesi/obsidian-prism</a>，同步致谢 <code style="color:#cbd5e1;">0DNANCY</code>、<code style="color:#cbd5e1;">ATtacK030130</code>、<code style="color:#cbd5e1;">LLYSH-HANNARI</code>、<code style="color:#cbd5e1;">yiheng8023</code>、<code style="color:#cbd5e1;">wp3171216237</code> 等上游社区开源贡献者（详见随包 <code style="color:#cbd5e1;">THIRD_PARTY_NOTICES.md</code>）。
            </div>
          </div>
        `;
      }

      drawer.innerHTML = `
        <div class="op-hdr">
          <span class="op-title">Obsidian Prism · 全站真毛玻璃</span>
          <button type="button" data-op-act="close">收起</button>
        </div>
        <div class="op-tabs">
          <button type="button" class="op-tab ${activeTab === 'glass' ? 'is-active' : ''}" data-op-tab="glass">全站毛玻璃</button>
          <button type="button" class="op-tab ${activeTab === 'wallpaper' ? 'is-active' : ''}" data-op-tab="wallpaper">壁纸与配色</button>
          <button type="button" class="op-tab ${activeTab === 'effects' ? 'is-active' : ''}" data-op-tab="effects">动效与宠物</button>
          <button type="button" class="op-tab ${activeTab === 'sites' ? 'is-active' : ''}" data-op-tab="sites">站点管理</button>
        </div>
        ${bodyHtml}
      `;

      if (drawerOpen && activeTab === 'effects') startCastPreviewLoop(drawer);
    };

    renderDrawer();

    const setDrawerOpen = (nextOpen) => {
      drawerOpen = typeof nextOpen === 'boolean' ? nextOpen : !drawerOpen;
      try { drawer.getAnimations?.().forEach((a) => a.cancel()); } catch {}
      drawer.classList.toggle('op-open', drawerOpen);
      if (drawerOpen) {
        renderDrawer();
        positionDrawerSmart();
        if (cfg.springMotionEnabled) {
          try {
            G.__agMotionEngine?.spring?.(
              drawer,
              [{ opacity: 0, transform: 'translateY(10px) scale(0.95)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
              { preset: 'bouncy', motionTier: 'ultra' }
            );
          } catch {}
        }
      } else {
        stopCastPreviewLoop();
      }
    };

    // 可拖拽胶囊（<5px 视为点击切换）
    let fabDrag = null;
    fab.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const rect = fab.getBoundingClientRect();
      fabDrag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top, w: rect.width, h: rect.height, moved: false };
      try { fab.setPointerCapture(e.pointerId); } catch {}
    });
    fab.addEventListener('pointermove', (e) => {
      if (!fabDrag || e.pointerId !== fabDrag.pointerId) return;
      const dx = e.clientX - fabDrag.startX;
      const dy = e.clientY - fabDrag.startY;
      if (!fabDrag.moved && Math.hypot(dx, dy) >= 5) {
        fabDrag.moved = true;
        fab.classList.add('is-dragging');
      }
      if (!fabDrag.moved) return;
      const vw = G.innerWidth || 1280;
      const vh = G.innerHeight || 800;
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
      fab.style.left = `${Math.round(Math.max(8, Math.min(vw - fabDrag.w - 8, fabDrag.origLeft + dx)))}px`;
      fab.style.top = `${Math.round(Math.max(8, Math.min(vh - fabDrag.h - 8, fabDrag.origTop + dy)))}px`;
      if (drawerOpen) positionDrawerSmart();
    });
    const endFabDrag = (e) => {
      if (!fabDrag || (e.pointerId !== undefined && e.pointerId !== fabDrag.pointerId)) return;
      const moved = fabDrag.moved;
      try { fab.releasePointerCapture?.(fabDrag.pointerId); } catch {}
      fab.classList.remove('is-dragging');
      fabDrag = null;
      if (moved) {
        const r = fab.getBoundingClientRect();
        saveFabPos({ left: r.left, top: r.top });
      } else {
        setDrawerOpen();
      }
    };
    fab.addEventListener('pointerup', endFabDrag);
    fab.addEventListener('pointercancel', endFabDrag);

    const onInput = (e) => {
      const target = e.target;
      if (target?.id === 'op-web-wp-input') {
        const file = target.files?.[0];
        if (!file) return;
        readFileAsDataUrl(file).then(async (dataUrl) => {
          customWallpaper = { name: file.name, dataUrl };
          await storageSet({ [WP_KEY]: customWallpaper });
          applyAllAndSave(false);
        }).catch(() => {});
        return;
      }

      const key = target?.getAttribute?.('data-op-key');
      if (!key) return;
      let val;
      if (target.type === 'checkbox') val = Boolean(target.checked);
      else if (target.type === 'range') val = Number(target.value);
      else if (key === 'coopMode') val = target.value === 'true';
      else val = target.value;

      cfg[key] = val;
      if (key === 'wallpaperPreset' || key === 'palette') {
        revealBufDirty = true;
      }
      if (key === 'coopMode') {
        cfg.mascotEnabled = !val;
        cfg.vialEnabled = !val;
        cfg.waterRingEnabled = !val;
      }

      if (target.type === 'range') {
        const sp = target.previousElementSibling?.querySelector('.op-val');
        if (sp) {
          sp.textContent = /Blur|Radius/.test(key) ? `${val}px` : /Duration/.test(key) ? `${val}ms` : `${val}%`;
        }
      }

      applyAllAndSave(true);
    };
    drawer.addEventListener('input', onInput);
    drawer.addEventListener('change', onInput);

    drawer.addEventListener('click', async (e) => {
      const tabBtn = e.target?.closest?.('[data-op-tab]');
      if (tabBtn) {
        activeTab = tabBtn.getAttribute('data-op-tab') || 'glass';
        renderDrawer();
        return;
      }

      const rmHost = e.target?.closest?.('[data-op-enable-host]')?.getAttribute?.('data-op-enable-host');
      if (rmHost) {
        cfg.disabledHosts = (cfg.disabledHosts || []).filter((h) => String(h).toLowerCase() !== rmHost.toLowerCase());
        applyAllAndSave(true);
        return;
      }

      const castSlot = e.target?.closest?.('[data-op-cast]');
      if (castSlot && rig?.encodeMascotSpec) {
        const k = castSlot.getAttribute('data-op-cast');
        const nextR = { ...readRoster() };
        nextR[k] = k === 'minis' ? !nextR.minis : nextR[k] ? 0 : 1;
        cfg.mascot = rig.encodeMascotSpec(nextR);
        applyAllAndSave(true);
        return;
      }

      const act = e.target?.closest?.('[data-op-act]')?.getAttribute?.('data-op-act');
      if (!act) return;
      if (act === 'close') {
        setDrawerOpen(false);
      } else if (act === 'toggle-host') {
        const list = Array.isArray(cfg.disabledHosts) ? [...cfg.disabledHosts] : [];
        if (isHostDisabled()) cfg.disabledHosts = list.filter((h) => String(h).toLowerCase() !== HOSTNAME);
        else cfg.disabledHosts = [...list, HOSTNAME];
        applyAllAndSave(true);
      } else if (act === 'pick-wp') {
        drawer.querySelector('#op-web-wp-input')?.click();
      } else if (act === 'clear-wp') {
        customWallpaper = null;
        await storageSet({ [WP_KEY]: null });
        applyAllAndSave(false);
      } else if (act === 'reset-fab') {
        saveFabPos(null);
        applySavedFabPosition(fab);
      } else if (act === 'reset') {
        cfg = { ...DEFAULT_CONFIG };
        applyAllAndSave(true);
      }
    });

    // 点外部或 Esc 自动收起面板
    document.addEventListener('pointerdown', (e) => {
      if (!drawerOpen) return;
      if (!e.target?.closest?.(`#${IDS.drawer}, #${IDS.fab}`)) setDrawerOpen(false);
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawerOpen) setDrawerOpen(false);
      if (e.altKey && e.shiftKey && String(e.key).toLowerCase() === 'p') {
        e.preventDefault();
        setDrawerOpen();
      }
    }, true);

    G.__opWebSetDrawerOpen = setDrawerOpen;
    G.__opWebRenderDrawer = renderDrawer;
  }

  function startDomWatchers() {
    if (domObserver) domObserver.disconnect();
    domObserver = new MutationObserver(() => {
      if (destroyed) return;
      if (!scanTimer) {
        scanTimer = setTimeout(() => {
          scanTimer = 0;
          scanAndTagDomSurfaces();
        }, 280);
      }
    });
    if (document.body) {
      domObserver.observe(document.body, { childList: true, subtree: true });
    }

    // 保活看门狗：SPA 路由替换 body 内容时自动补回样式与 Prism 网页胶囊
    watchdogTimer = setInterval(() => {
      if (destroyed || !document.body) return;
      if (!document.getElementById(IDS.style)) ensureStyle();
      if (!document.getElementById(IDS.fab) || !document.getElementById(IDS.drawer)) {
        mountControlUi();
      }
      if (isEffectivelyOn() && !document.getElementById(IDS.baseBg)) {
        syncBackgroundLayers();
      }
    }, 1800);
  }

  async function boot() {
    pageIsNaturallyDark = detectNaturalDarkPage();
    const loaded = await storageGet([CFG_KEY, WP_KEY]);
    if (loaded[CFG_KEY] && typeof loaded[CFG_KEY] === 'object') {
      cfg = { ...DEFAULT_CONFIG, ...loaded[CFG_KEY] };
      cfg.mascot = normalizeMascotSpec(cfg.mascot);
    }
    if (loaded[WP_KEY] && loaded[WP_KEY].dataUrl) {
      customWallpaper = loaded[WP_KEY];
    }

    syncRootAttributes();
    ensureStyle();
    syncBackgroundLayers();
    mountAuraAndFrostLoop();
    mountRippleAndWaterCanvases();
    scanAndTagDomSurfaces();
    syncPrismRimController();
    syncMascotStage();
    syncVialWidget();
    syncSmoothCaretAndMotion();
    mountControlUi();
    startDomWatchers();

    // 监听其它标签页对配置/壁纸的修改并实时同步到本页面
    if (hasChromeStorage() && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || destroyed) return;
        let needRefresh = false;
        if (changes[CFG_KEY]?.newValue) {
          cfg = { ...DEFAULT_CONFIG, ...changes[CFG_KEY].newValue };
          cfg.mascot = normalizeMascotSpec(cfg.mascot);
          needRefresh = true;
        }
        if (changes[WP_KEY]) {
          customWallpaper = changes[WP_KEY].newValue || null;
          needRefresh = true;
        }
        if (needRefresh) applyAllAndSave(false);
      });
    }

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg && msg.type === 'op-web-toggle-drawer') {
          G.__opWebSetDrawerOpen?.();
        }
      });
    }
  }

  const teardown = () => {
    destroyed = true;
    cancelAnimationFrame(auraRaf);
    cancelAnimationFrame(rippleRaf);
    clearInterval(watchdogTimer);
    clearInterval(stagePreviewTimer);
    clearTimeout(scanTimer);
    try { domObserver?.disconnect?.(); } catch {}
    try { prismRimCtl?.teardown?.(); } catch {}
    try { mascotHandle?.dispose?.(); } catch {}
    try { vialHandle?.dispose?.(); } catch {}
    try { motionBinding?.unbind?.(); } catch {}
    try { caretHandle?.dispose?.(); } catch {}
    Object.values(IDS).forEach((id) => document.getElementById(id)?.remove?.());
  };

  G.__opWebPrismCtl = {
    version: '1.0.0',
    getConfig: () => ({ ...cfg }),
    teardown,
    openPanel: () => G.__opWebSetDrawerOpen?.(true),
    closePanel: () => G.__opWebSetDrawerOpen?.(false),
    togglePanel: () => G.__opWebSetDrawerOpen?.(),
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { void boot(); });
  } else {
    void boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

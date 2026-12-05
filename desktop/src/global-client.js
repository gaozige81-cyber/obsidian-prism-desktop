/**
 * Obsidian Prism Global Client v1.0.0 — 全系统透明动效、双层棱镜边框、四宠与 GPU 物理液位瓶前端引擎
 *
 * 设计要点：
 * 1. 全背景保持真正 Alpha 透明通道，中心区保留绝佳文字可读性，仅在窗体边缘与指针附近叠加光学波场与流光；
 * 2. 所有背景画布（极光 / WebGL2 流体波场 / 2D 水波光环 / 双层流光框）永久锁定 fixed 定位且禁能时强制 display:none，
 *    绝对不会出现页面卡死或屏蔽点击的问题；
 * 3. 双层流光框（#op-gl-active-frame 实时贴合当前系统活动窗口 + #op-gl-screen-frame 全屏边框）均接入 prism-rim-canvas 300Hz 靠近闪光；
 * 4. 四宠舞台（Claude 小螃蟹 + Gemini 小猫咪 + GPT 火龙 + DeepSeek 鲸鱼 + 迷你蟹群 + 12 栖息地）支持任务栏常驻 / 紧贴窗口上下边；
 * 5. GPU 物理液位瓶实时绑定系统内存占用与 CPU 忙碌度，支持点击摇晃吐水滴与手动液面测试；
 * 6. 常驻可拖拽 Prism DIY 胶囊支持记忆位置、自动避让屏幕边界、Esc/点外自动收起四标签中文控制中心。
 */
(function (root) {
  'use strict';

  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G || typeof document === 'undefined') return;

  const STORAGE_KEY = 'op-global-prism:v1';
  const FAB_POS_KEY = 'op-global-prism:fab-pos';

  const IDS = {
    style: 'op-gl-style',
    auraCanvas: 'op-gl-aura-canvas',
    rippleCanvas: 'op-gl-ripple-canvas',
    revealCanvas: 'op-gl-reveal-canvas',
    waterCanvas: 'op-gl-water-canvas',
    screenFrame: 'op-gl-screen-frame',
    activeFrame: 'op-gl-active-frame',
    mascotStage: 'op-gl-mascot-stage',
    vialWrap: 'op-gl-vial-wrap',
    vialCanvas: 'op-gl-vial-canvas',
    vialTip: 'op-gl-vial-tip',
    fab: 'op-gl-fab',
    drawer: 'op-gl-drawer',
  };

  /**
   * 5 套全局透明光学配色方案
   */
  const PALETTES = {
    obsidian: {
      name: '黑曜石霓虹',
      spectrum: 'neon',
      rootPalette: 'obsidian',
      defaultTone: 'default',
      camp: 'gemini',
      accent: '#7c5cff',
      accent2: '#22d3ee',
      accent3: '#f472b6',
      panelRgb: '13, 16, 26',
      glowA: 'rgba(124, 92, 255, 0.30)',
      inkRgb: [138, 146, 168],
      waveRgb: [198, 218, 255],
      rippleColors: [[124, 92, 255], [34, 211, 238], [244, 114, 182], [96, 165, 250]],
    },
    aurora: {
      name: '棱镜极光',
      spectrum: 'iris',
      rootPalette: 'obsidian',
      defaultTone: 'iris',
      camp: 'claude',
      accent: '#38bdf8',
      accent2: '#a855f7',
      accent3: '#34d399',
      panelRgb: '12, 18, 30',
      glowA: 'rgba(56, 189, 248, 0.28)',
      inkRgb: [132, 148, 172],
      waveRgb: [167, 139, 250],
      rippleColors: [[56, 189, 248], [168, 85, 247], [52, 211, 153], [251, 191, 36]],
    },
    cobalt: {
      name: '钴蓝深空',
      spectrum: 'cobalt',
      rootPalette: 'cobalt',
      defaultTone: 'cobalt',
      camp: 'gpt',
      accent: '#3b82f6',
      accent2: '#67e8f9',
      accent3: '#818cf8',
      panelRgb: '10, 16, 32',
      glowA: 'rgba(59, 130, 246, 0.30)',
      inkRgb: [128, 146, 178],
      waveRgb: [124, 226, 255],
      rippleColors: [[59, 130, 246], [103, 232, 249], [129, 140, 248]],
    },
    amber: {
      name: '暖金琥珀',
      spectrum: 'amber',
      rootPalette: 'warm',
      defaultTone: 'amber',
      camp: 'claude',
      accent: '#e07a5f',
      accent2: '#f59e0b',
      accent3: '#fb7185',
      panelRgb: '22, 16, 14',
      glowA: 'rgba(245, 158, 11, 0.28)',
      inkRgb: [164, 144, 128],
      waveRgb: [251, 191, 36],
      rippleColors: [[224, 122, 95], [245, 158, 11], [251, 113, 133]],
    },
    emerald: {
      name: '翠绿极光',
      spectrum: 'neon',
      rootPalette: 'obsidian',
      defaultTone: 'mono',
      camp: 'deepseek',
      accent: '#10b981',
      accent2: '#2dd4bf',
      accent3: '#38bdf8',
      panelRgb: '10, 22, 20',
      glowA: 'rgba(16, 185, 129, 0.28)',
      inkRgb: [124, 158, 148],
      waveRgb: [110, 231, 183],
      rippleColors: [[16, 185, 129], [45, 212, 191], [56, 189, 248]],
    },
  };

  /**
   * 12 种栖息地桌面道具名称（与 dual-mascot-rig.js 对齐）
   */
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
    palette: 'obsidian',
    accentTone: 'follow',
    frameTarget: 'active',        // 'active' | 'screen' | 'both' | 'off'
    rimSpinEnabled: true,
    hoverFlashEnabled: true,
    auraOpacity: 24,
    mascot: 'quad-minis',
    mascotDock: 'taskbar',        // 'taskbar' | 'win-bottom' | 'win-top'
    mascotOffsetY: 6,
    habitatMode: 'auto',
    rippleEnabled: true,
    waterRingEnabled: true,
    springMotionEnabled: true,
    vialEnabled: true,
    vialSource: 'memory',         // 'memory' | 'manual'
    vialFill: 48,
    revealEnabled: true,          // 水波点击揭幕隐藏壁纸开关
    revealShape: 'disc',          // 'disc'（整圆水波内浮现）| 'ring'（光环扩散扫过）
    revealScope: 'all',           // 'all'（桌面+全应用）| 'desktop-only'（仅桌面点击浮现）
    revealOpacity: 86,
    revealRadius: 360,
    revealDuration: 1500,
    revealTrailEnabled: true,     // 鼠标滑过拖出光带显影隐藏壁纸
    revealTrailRadius: 110,       // 光带显影半宽
    revealTrailDuration: 750,     // 光带平滑消散时长
    typingRippleEnabled: true,    // 按键盘打字跟着绽放小水波
    typingRevealEnabled: true,    // 打字小水波同步微显隐藏壁纸
    typingRippleRadius: 125,      // 打字小水波扩散半径
    imeClickRippleEnabled: false, // 点击输入法选词框/状态栏时是否触发水波点击特效（默认关闭不挡选词）
    petAutoGhost: true,           // 宠物挡住应用按钮时自动变透明并让点击穿透
  };

  function normalizeMascotSpec(raw) {
    const rig = G.__agDualMascotRig;
    if (rig && typeof rig.normalizeMascotValue === 'function') {
      return rig.normalizeMascotValue(String(raw || 'quad-minis'), 'quad-minis');
    }
    return String(raw || 'quad-minis');
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw);
      const merged = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
      merged.mascot = normalizeMascotSpec(merged.mascot);
      return merged;
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig(c) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(c)); } catch {}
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

  let cfg = loadConfig();

  // 宿主运行状态与遥测状态
  let hostState = {
    paused: false,
    suspendedFullscreen: false,
    autoSkipNativePrism: true,
    autoHideFullscreen: true,
    desktopUnderIcons: true,
    backdropAttached: false,
    glassEnabled: false,
    glassOpacity: 93,
    autostart: false,
    excludedApps: [],
    rimOnlyApps: [],
    currentProcess: 'desktop',
    currentTitle: 'Windows 桌面',
    currentRule: 'full',
    revealWallpaperUrl: '',
    revealWallpaperName: '',
  };

  let activeWin = {
    process: 'desktop',
    title: 'Windows 桌面',
    rule: 'full',
    hasBox: false,
    maximized: false,
    fullscreen: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  };

  let telemetry = {
    memPct: 48,
    cpuPct: 12,
    activeInput: false,
  };

  let auraHandle = null;
  let auraRaf = 0;
  let rippleRaf = 0;
  let waveField = null;
  let glyphField = null;
  let mascotHandle = null;
  let vialHandle = null;
  let prismRimCtl = null;
  let motionBinding = null;

  let drawerOpen = false;
  let activeTab = 'appearance';
  let stagePreviewTimer = 0;
  let isDraggingInteractive = false;
  let dragSafetyTimer = 0;
  let lastMascotActAt = 0;
  let frameSyncRaf = 0;
  let lastRegionSig = '';
  let lastRegionSentAt = 0;

  // 2D 液态水波光环状态
  const waterRings = [];
  let lastWaterMoveTs = 0;
  let prevMoveX = null;
  let prevMoveY = null;
  let lastMoveMs = 0;
  let lastMoveTs = 0;
  let lastPointerCss = { x: -9999, y: -9999 };
  const ptrAura = { x: 0, y: 0, radius: 245, strength: 0, active: false };

  // 水波点击揭幕与鼠标滑过光带隐藏壁纸：活跃波队列 + 连续轨迹节点 + 离屏预缩放缓存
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
  let idleRegionTick = 0;

  function getActivePalette() {
    return PALETTES[cfg.palette] || PALETTES.obsidian;
  }

  function resolveAccentTone() {
    if (cfg.accentTone && cfg.accentTone !== 'follow') return cfg.accentTone;
    return getActivePalette().defaultTone;
  }

  /**
   * 综合判定当前全局渲染开关与按应用分层规则
   */
  function isEffectivelyEnabled() {
    if (!cfg.enabled) return false;
    if (hostState.paused || hostState.suspendedFullscreen) return false;
    if ((activeWin.rule || hostState.currentRule) === 'skip') return false;
    return true;
  }

  function isRimOnlyNow() {
    return (activeWin.rule || hostState.currentRule) === 'rim-only';
  }

  /**
   * 判断“桌面光带与水波置于文件下方”双层模式当前是否生效
   */
  function isDesktopUnderIconsActive() {
    return Boolean(hostState.desktopUnderIcons && hostState.backdropAttached);
  }

  /**
   * 立即清空顶层透明层残余光带、水波与悬停指针状态（切回桌面或光标进入桌面图标区时使用）
   */
  function clearTopOverlayTrails() {
    revealRipples.length = 0;
    revealTrailPts.length = 0;
    waterRings.length = 0;
    lastTrailX = null;
    lastTrailY = null;
    prevMoveX = null;
    prevMoveY = null;
    ptrAura.active = false;
    ptrAura.strength = 0;
  }

  /**
   * 将当前全套可视化参数实时同步给宿主，供桌面图标下层引擎保持外观严格一致
   */
  function syncBackdropConfigToHost() {
    postHostMessage({ type: 'syncBackdropConfig', config: cfg });
  }

  function postHostMessage(obj) {
    try {
      if (G.chrome && G.chrome.webview && typeof G.chrome.webview.postMessage === 'function') {
        G.chrome.webview.postMessage(JSON.stringify(obj));
      }
    } catch {}
  }

  /**
   * 同步根 DOM 属性，激活 vendor 引擎的 Ultra 级流体与棱镜算法
   */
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
      'data-ag-cs-dark-aura-style',
    ];
    if (!isEffectivelyEnabled()) {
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
      'data-ag-cs-dark-aura-style': 'neon',
    };
    for (const [k, v] of Object.entries(map)) {
      if (html.getAttribute(k) !== v) html.setAttribute(k, v);
    }
  }

  /**
   * 注入并刷新全部视觉样式；关键图层定位永久置顶于控制基线 CSS，彻底杜绝禁用时页面卡死
   */
  function ensureStyle() {
    let styleEl = document.getElementById(IDS.style);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = IDS.style;
      document.head.appendChild(styleEl);
    }

    const pal = getActivePalette();
    const effOn = isEffectivelyEnabled();
    const suppressTopAura = isDesktopUnderIconsActive() && !activeWin.hasBox;
    const auraA = suppressTopAura ? 0 : Math.min(0.85, Math.max(0, (Number(cfg.auraOpacity) || 24) / 100));

    const controlUiCss = `
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.revealCanvas},
      #${IDS.waterCanvas},
      #${IDS.screenFrame},
      #${IDS.activeFrame} {
        position: fixed !important;
        pointer-events: none !important;
      }
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.revealCanvas},
      #${IDS.waterCanvas} {
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
      }
      #${IDS.fab} {
        position: fixed !important;
        right: 18px;
        bottom: 14px;
        z-index: 2147483640 !important;
        height: 36px !important;
        padding: 0 12px 0 10px !important;
        gap: 6px !important;
        border-radius: 999px !important;
        border: 1px solid rgba(255, 255, 255, 0.30) !important;
        background: linear-gradient(135deg, ${pal.accent2}cc, ${pal.accent}cc 55%, rgba(14, 17, 30, 0.94)) !important;
        color: #ffffff !important;
        font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-size: 12px !important;
        font-weight: 600 !important;
        letter-spacing: 0.2px !important;
        display: inline-flex !important;
        visibility: visible !important;
        opacity: 1 !important;
        align-items: center !important;
        justify-content: center !important;
        cursor: grab !important;
        pointer-events: auto !important;
        user-select: none !important;
        touch-action: none !important;
        box-shadow: 0 0 18px ${pal.glowA}, 0 6px 20px rgba(0, 0, 0, 0.45) !important;
        backdrop-filter: blur(12px) !important;
        transition: box-shadow .18s ease, border-color .18s ease, opacity .18s ease !important;
      }
      #${IDS.fab}:hover {
        box-shadow: 0 0 28px ${pal.accent}cc, 0 8px 24px rgba(0, 0, 0, 0.58) !important;
        border-color: rgba(255, 255, 255, 0.56) !important;
      }
      #${IDS.fab}:active,
      #${IDS.fab}.is-dragging {
        cursor: grabbing !important;
      }
      #${IDS.fab}.is-open {
        border-color: ${pal.accent2} !important;
        box-shadow: 0 0 26px ${pal.accent2}bb, 0 8px 24px rgba(0, 0, 0, 0.58) !important;
      }
      #${IDS.fab}.is-disabled {
        background: rgba(24, 28, 42, 0.88) !important;
        border-color: rgba(248, 113, 113, 0.68) !important;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.55), 0 0 14px rgba(248, 113, 113, 0.36) !important;
      }
      #${IDS.fab} .op-fab-lbl {
        white-space: nowrap !important;
        line-height: 1 !important;
      }
      #${IDS.drawer} {
        position: fixed !important;
        right: 18px;
        bottom: 60px;
        z-index: 2147483642 !important;
        width: 392px !important;
        max-height: calc(100vh - 82px) !important;
        overflow-y: auto !important;
        border-radius: 16px !important;
        padding: 14px 16px !important;
        color: #f1f5f9 !important;
        font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-size: 12.5px !important;
        background: rgba(${pal.panelRgb}, 0.94) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.72), 0 0 28px ${pal.glowA} !important;
        backdrop-filter: blur(22px) saturate(165%) !important;
        display: none;
        transform-origin: bottom right;
      }
      #${IDS.drawer}.op-open { display: block !important; }
      #${IDS.drawer} .op-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      #${IDS.drawer} .op-title {
        font-weight: 700; font-size: 13.5px;
        background: linear-gradient(90deg, #fff, ${pal.accent2}, ${pal.accent});
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      }
      #${IDS.drawer} .op-badge {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 3px 8px; border-radius: 999px; font-size: 11px;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #e2e8f0;
        max-width: 195px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      #${IDS.drawer} .op-tabs {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;
        margin-bottom: 10px; padding: 3px; border-radius: 10px; background: rgba(255,255,255,0.05);
      }
      #${IDS.drawer} .op-tab {
        padding: 5px 4px; border-radius: 7px; border: none; background: transparent;
        color: #94a3b8; font-size: 11.5px; font-weight: 600; cursor: pointer; transition: all .15s ease;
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
      #${IDS.drawer} .op-btn-danger {
        background: rgba(239, 68, 68, 0.20); border-color: rgba(248, 113, 113, 0.45); color: #fecaca;
      }
      #${IDS.drawer} .op-val { color: ${pal.accent2}; font-variant-numeric: tabular-nums; }
      #${IDS.drawer} .op-hint {
        margin-top: 8px; padding: 6px 8px; border-radius: 8px;
        background: rgba(255,255,255,0.06); color: #94a3b8; font-size: 11px; line-height: 1.48;
      }
      #${IDS.drawer} .op-card {
        padding: 8px 10px; border-radius: 10px; margin: 6px 0;
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.10);
      }
      #${IDS.drawer} .op-cast-grid {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 6px 0 8px;
      }
      #${IDS.drawer} .op-cast-slot {
        display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 2px;
        border-radius: 10px; border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04);
        cursor: pointer; transition: all .18s ease;
      }
      #${IDS.drawer} .op-cast-slot.is-on {
        border-color: ${pal.accent2};
        background: radial-gradient(circle at 50% 35%, ${pal.glowA}, rgba(255,255,255,0.06));
        box-shadow: 0 0 12px ${pal.glowA};
      }
      #${IDS.drawer} .op-cast-cv { width: 48px; height: 40px; image-rendering: pixelated; display: block; }
      #${IDS.drawer} .op-cast-lbl { font-size: 10px; color: #cbd5e1; text-align: center; white-space: nowrap; }
      #${IDS.drawer} .op-rule-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
      #${IDS.drawer} .op-chip {
        display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); font-size: 11px; color: #e2e8f0;
      }
      #${IDS.drawer} .op-chip button {
        border: none; background: transparent; padding: 0 2px; color: #f87171; font-size: 12px; line-height: 1;
      }
    `;

    if (!effOn) {
      styleEl.textContent = `
        ${controlUiCss}
        #${IDS.auraCanvas},
        #${IDS.rippleCanvas},
        #${IDS.revealCanvas},
        #${IDS.waterCanvas},
        #${IDS.screenFrame},
        #${IDS.activeFrame},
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
    const spinCss = cfg.rimSpinEnabled
      ? `
        @property --op-gl-angle {
          syntax: '<angle>';
          initial-value: 0deg;
          inherits: false;
        }
        @keyframes opGlSpin {
          from { --op-gl-angle: 0deg; }
          to   { --op-gl-angle: 360deg; }
        }
        #${IDS.screenFrame}::before,
        #${IDS.activeFrame}::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 1.8px;
          background: conic-gradient(
            from var(--op-gl-angle),
            rgba(255,255,255,0.22) 0deg,
            ${pal.accent} 85deg,
            ${pal.accent2} 175deg,
            ${pal.accent3} 265deg,
            rgba(255,255,255,0.22) 360deg
          );
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          pointer-events: none;
          opacity: 0.84;
          animation: opGlSpin 7s linear infinite;
        }
      `
      : `
        #${IDS.screenFrame}::before,
        #${IDS.activeFrame}::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 1.5px;
          background: linear-gradient(135deg, ${pal.accent}bb, ${pal.accent2}bb);
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          pointer-events: none;
          opacity: 0.65;
        }
      `;

    styleEl.textContent = `
      ${rigCss}
      ${spinCss}

      #${IDS.auraCanvas} {
        z-index: 1;
        opacity: ${auraA};
        /* 仅在屏幕四周呈现柔和霓虹晕，中央工作区保持近全透确保任意应用文本清晰无遮挡 */
        -webkit-mask-image: radial-gradient(88% 84% at 50% 45%, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.28) 68%, rgba(0,0,0,1) 100%);
        mask-image: radial-gradient(88% 84% at 50% 45%, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.28) 68%, rgba(0,0,0,1) 100%);
      }
      #${IDS.rippleCanvas} { z-index: 2; opacity: 0.92; }
      #${IDS.revealCanvas} { z-index: 2; }
      #${IDS.waterCanvas}  { z-index: 3; }

      /* 全屏工作区与当前活动窗口的双层流光棱镜边框 */
      #${IDS.screenFrame} {
        inset: 2px !important;
        border-radius: 10px !important;
        z-index: 4 !important;
        background: transparent !important;
      }
      #${IDS.activeFrame} {
        left: 0;
        top: 0;
        width: 0;
        height: 0;
        border-radius: 10px;
        z-index: 5 !important;
        background: transparent !important;
        box-shadow: 0 0 18px ${pal.glowA}, inset 0 1px 0 rgba(255, 255, 255, 0.24);
        transition: opacity .15s ease;
      }
      #${IDS.screenFrame} > .ag-cs-prism-rim-cv,
      #${IDS.activeFrame} > .ag-cs-prism-rim-cv {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        border-radius: inherit !important;
        pointer-events: none !important;
        z-index: 7 !important;
      }

      /* 桌宠舞台（任务栏常驻或动态紧贴活动窗口上下边） */
      #${IDS.mascotStage}.ag-cs-crab.ag-cs-dual-stage {
        position: fixed !important;
        left: 50%;
        bottom: 6px;
        transform: translateX(-50%);
        width: min(760px, 80vw);
        height: 84px;
        z-index: 9990;
        pointer-events: none;
        user-select: none;
        overflow: visible;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor {
        position: absolute !important; inset: auto auto 0 0 !important;
        width: 96px !important; height: 84px !important;
        pointer-events: auto !important; cursor: grab !important; touch-action: none !important;
        transition: transform .22s cubic-bezier(.22,1,.36,1), opacity .15s ease; outline: 0 !important;
      }
      /* 宠物位于可点击控件上方时进入半透幽灵态，鼠标点击直接穿透到底下按键 */
      #${IDS.mascotStage}.op-pet-ghost .ag-v2-mascot-actor,
      #${IDS.mascotStage}.op-pet-ghost .ag-v2-mini-crab-canvas {
        opacity: 0.3 !important;
        transition: opacity .15s ease !important;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor::after {
        content: ""; position: absolute; left: 50%; bottom: 5px; width: 44px; height: 8px;
        transform: translateX(-50%); border-radius: 999px;
        background: radial-gradient(50% 50% at 50% 50%, #00000080, #0000002E 58%, #0000);
        pointer-events: none; z-index: 0;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor:active,
      #${IDS.mascotStage} .ag-v2-mascot-actor[data-direct="1"] {
        transition: none !important; will-change: transform;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor[data-dragging="1"],
      #${IDS.mascotStage} .ag-v2-mascot-actor:active { cursor: grabbing !important; }
      #${IDS.mascotStage} .ag-v2-mascot-canvas {
        position: relative !important; z-index: 1 !important;
        width: 96px !important; height: 84px !important; display: block !important;
        image-rendering: pixelated !important; pointer-events: none !important;
      }
      #${IDS.mascotStage} .ag-v2-mini-pile {
        position: absolute !important; left: 12px !important; bottom: 1px !important;
        height: 32px !important; display: none; align-items: flex-end !important;
        pointer-events: none !important; z-index: 20 !important;
      }
      #${IDS.mascotStage} .ag-v2-mini-crab-canvas {
        position: absolute !important; inset: auto auto 0 0 !important;
        width: 40px !important; height: 32px !important;
        image-rendering: pixelated !important; pointer-events: auto !important; cursor: grab !important;
      }

      /* 右下角 GPU 物理液体能量瓶 */
      #${IDS.vialWrap} {
        position: fixed !important; right: 16px; bottom: 60px; z-index: 2147482990 !important;
        width: 50px; height: 114px;
        display: flex; align-items: center; justify-content: center;
        border-radius: 16px;
        background: rgba(${pal.panelRgb}, 0.56);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.38), 0 0 18px ${pal.glowA};
        backdrop-filter: blur(12px);
        cursor: pointer;
        transition: transform .18s ease, box-shadow .18s ease;
      }
      #${IDS.vialWrap}:hover { transform: translateY(-2px) scale(1.04); }
      #${IDS.vialCanvas} { width: 48px; height: 110px; display: block; pointer-events: none; }
      #${IDS.vialTip} {
        position: absolute; right: 58px; bottom: 12px; padding: 6px 10px; border-radius: 9px;
        white-space: nowrap; font-size: 11px; color: #f8fafc;
        background: rgba(13, 16, 26, 0.92); border: 1px solid rgba(255, 255, 255, 0.14);
        opacity: 0; pointer-events: none; transition: opacity .16s ease;
      }
      #${IDS.vialWrap}:hover #${IDS.vialTip} { opacity: 1; }

      ${controlUiCss}
    `;

    if (suppressTopAura) {
      const auraEl = document.getElementById(IDS.auraCanvas);
      if (auraEl) auraEl.style.display = 'none';
    } else {
      const auraEl = document.getElementById(IDS.auraCanvas);
      if (auraEl) auraEl.style.display = '';
    }
  }

  /**
   * 将绝对视口坐标安全钳制回可用屏内并持久化 Prism DIY 浮标位置
   */
  function applySavedFabPosition(fab) {
    if (!fab) return;
    const saved = loadFabPos();
    if (!saved) {
      fab.style.left = '';
      fab.style.top = '';
      fab.style.right = '18px';
      fab.style.bottom = '14px';
      return;
    }
    const rect = fab.getBoundingClientRect();
    const w = rect.width || 110;
    const h = rect.height || 36;
    const vw = G.innerWidth || 1280;
    const vh = G.innerHeight || 800;
    const left = Math.max(8, Math.min(vw - w - 8, saved.left));
    const top = Math.max(8, Math.min(vh - h - 8, saved.top));
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    fab.style.left = `${Math.round(left)}px`;
    fab.style.top = `${Math.round(top)}px`;
  }

  function updateFabStatusBadge() {
    const fab = document.getElementById(IDS.fab);
    if (!fab) return;
    const on = isEffectivelyEnabled();
    fab.classList.toggle('is-disabled', !on);
    fab.classList.toggle('is-open', drawerOpen);
    const lbl = fab.querySelector('.op-fab-lbl');
    if (lbl) {
      if (hostState.paused) lbl.textContent = 'Prism DIY · 已暂停';
      else if (hostState.suspendedFullscreen) lbl.textContent = 'Prism · 全屏隐身';
      else if ((activeWin.rule || hostState.currentRule) === 'skip') lbl.textContent = 'Prism · 已避让';
      else if (!cfg.enabled) lbl.textContent = 'Prism DIY · 已关';
      else lbl.textContent = 'Prism DIY';
    }
  }

  /**
   * 依据 Prism DIY 浮标当前方位，智能在上方或下方就近展开控制中心抽屉
   */
  function positionDrawerSmart() {
    const fab = document.getElementById(IDS.fab);
    const drawer = document.getElementById(IDS.drawer);
    if (!drawer) return;
    const vw = G.innerWidth || 1280;
    const vh = G.innerHeight || 800;
    const dW = 392;
    const dH = Math.min(620, Math.max(320, vh - 86));

    if (!fab) {
      drawer.style.right = '18px';
      drawer.style.bottom = '60px';
      drawer.style.left = '';
      drawer.style.top = '';
      return;
    }

    const fr = fab.getBoundingClientRect();
    let left = fr.right - dW;
    if (left < 12) left = Math.min(vw - dW - 12, Math.max(12, fr.left));
    left = Math.max(12, Math.min(vw - dW - 12, left));

    const spaceAbove = fr.top - 14;
    const spaceBelow = vh - fr.bottom - 14;
    if (spaceAbove >= 300 || spaceAbove >= spaceBelow) {
      drawer.style.top = 'auto';
      drawer.style.bottom = `${Math.max(12, Math.round(vh - fr.top + 8))}px`;
      drawer.style.maxHeight = `${Math.max(240, Math.min(dH, Math.round(fr.top - 18)))}px`;
      drawer.style.transformOrigin = 'bottom right';
    } else {
      drawer.style.bottom = 'auto';
      drawer.style.top = `${Math.max(12, Math.round(fr.bottom + 8))}px`;
      drawer.style.maxHeight = `${Math.max(240, Math.min(dH, Math.round(vh - fr.bottom - 20)))}px`;
      drawer.style.transformOrigin = 'top right';
    }
    drawer.style.right = 'auto';
    drawer.style.left = `${Math.round(left)}px`;
  }

  /**
   * 实时扫描可交互部件热区（乘以 DPR 转为物理坐标）并上报 C# 宿主实现精准鼠标穿透
   */
  function collectAndSendHitRegions(forceSend = false) {
    const dpr = G.devicePixelRatio || 1;
    const regions = [];
    const pushEl = (el, kind) => {
      if (!el) return;
      const st = G.getComputedStyle?.(el);
      if (st && (st.display === 'none' || st.visibility === 'hidden')) return;
      const r = el.getBoundingClientRect();
      if (!r || r.width <= 0 || r.height <= 0) return;
      regions.push({
        x: Math.round(r.left * dpr),
        y: Math.round(r.top * dpr),
        w: Math.round(r.width * dpr),
        h: Math.round(r.height * dpr),
        kind: kind || '',
      });
    };

    pushEl(document.getElementById(IDS.fab), 'fab');
    if (drawerOpen) pushEl(document.getElementById(IDS.drawer), 'drawer');
    if (isEffectivelyEnabled()) {
      if (cfg.vialEnabled) pushEl(document.getElementById(IDS.vialWrap), 'vial');
      if (!isRimOnlyNow()) {
        document.querySelectorAll(`#${IDS.mascotStage} .ag-v2-mascot-actor, #${IDS.mascotStage} .ag-v2-mini-crab-canvas`).forEach((el) => pushEl(el, 'pet'));
      }
    }

    const sig = `${isDraggingInteractive ? 1 : 0}|${drawerOpen ? 1 : 0}|${cfg.petAutoGhost ? 1 : 0}|` + regions.map((r) => `${r.kind}:${r.x},${r.y},${r.w},${r.h}`).join(';');
    const now = performance.now();
    if (!forceSend && sig === lastRegionSig && now - lastRegionSentAt < 1000) {
      return;
    }
    lastRegionSig = sig;
    lastRegionSentAt = now;

    postHostMessage({
      type: 'hitRegions',
      dragging: isDraggingInteractive,
      drawerOpen,
      petGhost: Boolean(cfg.petAutoGhost),
      regions,
    });
  }

  /**
   * 同步全屏框与当前活动窗口边框的位置、大小与 300Hz 闪光挂载
   */
  function updateWindowFramesAndDock() {
    const effOn = isEffectivelyEnabled();
    const dpr = G.devicePixelRatio || 1;
    const vw = G.innerWidth || 1280;
    const vh = G.innerHeight || 800;

    const screenFrame = document.getElementById(IDS.screenFrame);
    const activeFrame = document.getElementById(IDS.activeFrame);
    const showScreen = effOn && (cfg.frameTarget === 'screen' || cfg.frameTarget === 'both');
    const showActive = effOn && (cfg.frameTarget === 'active' || cfg.frameTarget === 'both') && Boolean(activeWin.hasBox);

    if (screenFrame) {
      screenFrame.style.display = showScreen ? 'block' : 'none';
      if (showScreen && cfg.hoverFlashEnabled) {
        screenFrame.setAttribute('data-ag-cs-prism-box', '1');
        screenFrame.classList.add('surface-composer-card');
      } else {
        screenFrame.removeAttribute('data-ag-cs-prism-box');
      }
    }

    let cssX = 0, cssY = 0, cssW = 0, cssH = 0;
    if (activeFrame) {
      if (!showActive || activeWin.w <= 0 || activeWin.h <= 0) {
        activeFrame.style.display = 'none';
        activeFrame.removeAttribute('data-ag-cs-prism-box');
      } else {
        // 将物理坐标换算为视口内 CSS 像素并钳制在工作区边界内
        const rawX = activeWin.x / dpr;
        const rawY = activeWin.y / dpr;
        const rawR = (activeWin.x + activeWin.w) / dpr;
        const rawB = (activeWin.y + activeWin.h) / dpr;
        cssX = Math.max(1, rawX);
        cssY = Math.max(1, rawY);
        const clampedR = Math.min(vw - 1, rawR);
        const clampedB = Math.min(vh - 1, rawB);
        cssW = Math.max(0, clampedR - cssX);
        cssH = Math.max(0, clampedB - cssY);

        if (cssW < 40 || cssH < 40) {
          activeFrame.style.display = 'none';
          activeFrame.removeAttribute('data-ag-cs-prism-box');
        } else {
          activeFrame.style.display = 'block';
          activeFrame.style.left = `${Math.round(cssX)}px`;
          activeFrame.style.top = `${Math.round(cssY)}px`;
          activeFrame.style.width = `${Math.round(cssW)}px`;
          activeFrame.style.height = `${Math.round(cssH)}px`;
          activeFrame.style.borderRadius = activeWin.maximized ? '6px' : '11px';
          if (cfg.hoverFlashEnabled) {
            activeFrame.setAttribute('data-ag-cs-prism-box', '1');
            activeFrame.classList.add('surface-composer-card');
          } else {
            activeFrame.removeAttribute('data-ag-cs-prism-box');
          }
        }
      }
    }

    // 同步宠物舞台停靠位置（支持任务栏常驻 / 跟随活动窗口底边或顶边）
    const stage = document.getElementById(IDS.mascotStage);
    if (stage) {
      const offY = Math.max(-40, Math.min(180, Number(cfg.mascotOffsetY) || 6));
      if (cfg.mascotDock === 'win-bottom' && showActive && cssW > 200 && cssH > 120) {
        const cx = Math.max(180, Math.min(vw - 180, cssX + cssW / 2));
        const bottomPx = Math.max(4, Math.min(vh - 90, vh - (cssY + cssH) + offY));
        stage.style.left = `${Math.round(cx)}px`;
        stage.style.bottom = `${Math.round(bottomPx)}px`;
        stage.style.top = 'auto';
        stage.style.width = `${Math.round(Math.min(760, Math.max(320, cssW - 24)))}px`;
      } else if (cfg.mascotDock === 'win-top' && showActive && cssW > 200 && cssH > 120) {
        const cx = Math.max(180, Math.min(vw - 180, cssX + cssW / 2));
        const topPx = Math.max(2, Math.min(vh - 96, cssY - 78 + offY));
        stage.style.left = `${Math.round(cx)}px`;
        stage.style.top = `${Math.round(topPx)}px`;
        stage.style.bottom = 'auto';
        stage.style.width = `${Math.round(Math.min(760, Math.max(320, cssW - 24)))}px`;
      } else {
        stage.style.left = '50%';
        stage.style.top = 'auto';
        stage.style.bottom = `${Math.max(2, offY)}px`;
        stage.style.width = 'min(760px, 80vw)';
      }
    }

    if (prismRimCtl) {
      if (!frameSyncRaf) {
        frameSyncRaf = requestAnimationFrame(() => {
          frameSyncRaf = 0;
          try {
            prismRimCtl?.mountNewBoxes?.();
            prismRimCtl?.invalidateMetrics?.();
          } catch {}
        });
      }
    }
  }

  function mountAuraAndVialLoop() {
    let canvas = document.getElementById(IDS.auraCanvas);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = IDS.auraCanvas;
      document.body.prepend(canvas);
    }

    const syncSize = () => {
      // 极光光晕为大面积柔光模糊背景，1x 分辨率即可避免高 DPI 屏无效 GPU 填充消耗
      const dpr = Math.min(1, G.devicePixelRatio || 1);
      const w = Math.max(1, G.innerWidth || 1280);
      const h = Math.max(1, G.innerHeight || 800);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      try { auraHandle?.resize?.(w, h, dpr); } catch {}
    };

    const rc = G.__agCsRippleCore;
    if (rc && typeof rc.mountBrandHorizonGlow === 'function') {
      try {
        auraHandle = rc.mountBrandHorizonGlow(canvas, { dark: true });
      } catch {
        try { auraHandle = rc.mountBrandHorizonGlow(canvas, { dark: true, prefer2D: true }); }
        catch { auraHandle = null; }
      }
    }

    syncSize();
    G.addEventListener('resize', () => {
      syncSize();
      const fab = document.getElementById(IDS.fab);
      if (fab) applySavedFabPosition(fab);
      if (drawerOpen) positionDrawerSmart();
      updateWindowFramesAndDock();
    });

    let lastVialTs = performance.now();
    const drawLoop = (now) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastVialTs) / 1000));
      lastVialTs = now;

      if (isEffectivelyEnabled() && !document.hidden) {
        const pal = getActivePalette();
        const suppressTopAura = isDesktopUnderIconsActive() && !activeWin.hasBox;
        if (!suppressTopAura && auraHandle && typeof auraHandle.draw === 'function' && (Number(cfg.auraOpacity) || 0) > 0) {
          // 缓慢呼吸极光限频至 ~26 FPS，在保证流畅的同时显著降低 GPU 占用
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
        if (cfg.vialEnabled && !isRimOnlyNow() && vialHandle && typeof vialHandle.step === 'function') {
          try {
            if (!vialHandle.isSettled?.()) vialHandle.step(dtSec);
          } catch {}
        }
      }
      auraRaf = requestAnimationFrame(drawLoop);
    };
    auraRaf = requestAnimationFrame(drawLoop);
  }

  function resolveVialFillRatio() {
    if (cfg.vialSource === 'memory') {
      return Math.min(0.96, Math.max(0.14, (Number(telemetry.memPct) || 48) / 100));
    }
    return Math.min(0.96, Math.max(0.14, (Number(cfg.vialFill) || 48) / 100));
  }

  function updateVialTooltip() {
    const tip = document.getElementById(IDS.vialTip);
    if (!tip) return;
    const proc = activeWin.process || hostState.currentProcess || 'desktop';
    if (cfg.vialSource === 'memory') {
      tip.textContent = `物理内存 ${telemetry.memPct}% · CPU ${telemetry.cpuPct}% · 当前: ${proc}（点击摇晃）`;
    } else {
      tip.textContent = `手动能量液位 ${cfg.vialFill}% · 当前: ${proc}（点击摇晃）`;
    }
  }

  function syncVialWidget() {
    try { vialHandle?.dispose?.(); } catch {}
    vialHandle = null;
    document.getElementById(IDS.vialWrap)?.remove?.();

    if (!isEffectivelyEnabled() || !cfg.vialEnabled || isRimOnlyNow()) return;
    const vc = G.__agVialCore;
    if (!vc || typeof vc.mountPhysicalWaterVial !== 'function') return;

    const wrap = document.createElement('div');
    wrap.id = IDS.vialWrap;
    wrap.title = '点击摇晃 GPU 物理能量瓶';

    const cv = document.createElement('canvas');
    cv.id = IDS.vialCanvas;
    wrap.appendChild(cv);

    const tip = document.createElement('div');
    tip.id = IDS.vialTip;
    wrap.appendChild(tip);

    document.body.appendChild(wrap);
    updateVialTooltip();

    wrap.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        vialHandle?.impulse?.(2.6);
        vialHandle?.spawnDroplet?.();
        vialHandle?.wake?.();
      } catch {}
    });

    try {
      vialHandle = vc.mountPhysicalWaterVial(cv, {
        fill: resolveVialFillRatio(),
        maxTokens: 100,
        reduceMotion: false,
        getState: () => {
          const fillRatio = resolveVialFillRatio();
          const pal = getActivePalette();
          return {
            isDark: true,
            lightPreset: 'crystal',
            accentTone: resolveAccentTone(),
            camp: pal.camp || 'gemini',
            fill: fillRatio,
            maxTokens: 100,
            critical: fillRatio >= 0.85,
            hoveredSlice: -1,
            streaming: telemetry.cpuPct >= 45 || telemetry.activeInput,
            ratios: [0.10, 0.34, 0.16],
          };
        },
      });
      vialHandle?.step?.(0.016);
    } catch {
      vialHandle = null;
    }
  }

  function emitWaterRings(x, y, mode = 'move') {
    if (!isEffectivelyEnabled() || !cfg.waterRingEnabled) return;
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

  /**
   * 统一接收穿透态（来自 C# 宿主）和交互态（来自 WebView 本地）鼠标坐标与点击，驱动水波、闪光与宠物反应
   */
  /**
   * 按 cover 比例把自定义隐藏壁纸（或内置程序化星云棱镜秘境底图）预渲染进离屏缓存，确保 165Hz 丝滑合成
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

    // 未自选图片时生成高质感星云棱镜秘境底图作为默认隐藏底图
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

    // 几束柔和斜向棱镜光栅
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
   * 同步宿主传入的隐藏壁纸 URL，发生变化时异步加载图片并触发离屏缓存重建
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

  /**
   * 判定当前应用窗口是否允许触发水波/光带显影隐藏壁纸
   */
  function isRevealScopeAllowed() {
    if (!isEffectivelyEnabled() || !cfg.revealEnabled) return false;
    if (cfg.revealScope === 'desktop-only') {
      return activeWin.process === 'desktop' || !activeWin.hasBox;
    }
    return true;
  }

  /**
   * 在点击位置触发一次“水波揭幕隐藏壁纸”脉冲（连点支持多波并集叠加）
   */
  function spawnRevealRipple(x, y, opts = null) {
    if (!isRevealScopeAllowed()) return;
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

    // 伴随发出一圈同半径柔光外缘水波，让壁纸边缘与水波纹无缝咬合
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

  /**
   * 鼠标快速或平滑滑过时插值生成连续光带显影节点（消除快速移动断点，营造丝绸光带效果）
   */
  function spawnRevealTrailPoint(x, y) {
    if (!cfg.revealTrailEnabled || !isRevealScopeAllowed()) {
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

  /**
   * 响应宿主传递过来的打字脉搏：在输入法候选框 / 文本光标附近绽放精致小水波并轻柔微显隐藏壁纸
   */
  function handleTypingPulse(x, y) {
    if (!isEffectivelyEnabled()) return;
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
      try {
        const now = performance.now();
        if (now - lastMascotActAt >= 650) {
          lastMascotActAt = now;
          mascotHandle?.notify?.('activity', {});
        }
      } catch {}
    }

    if (cfg.typingRevealEnabled && isRevealScopeAllowed()) {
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

  function handlePointerFeed(x, y, isClick, isRightClick = false, onIme = false, routedToBackdrop = false) {
    if (!isEffectivelyEnabled()) return;
    const now = performance.now();
    lastPointerCss = { x, y };

    // 当光标位于桌面图标或空白区且双层已路由给桌面下层时，顶层跳过光带/水波/揭幕绘制，只保留边框接近闪光与宠物互动
    if (routedToBackdrop) {
      lastTrailX = null;
      lastTrailY = null;
      prevMoveX = null;
      prevMoveY = null;
      ptrAura.active = false;
      ptrAura.strength = 0;
      if (isClick) {
        try {
          const stEl = document.getElementById(IDS.mascotStage);
          if (mascotHandle && stEl && !isRimOnlyNow()) {
            const r = stEl.getBoundingClientRect();
            mascotHandle.notify?.('ripple', { x: x - r.left });
          }
        } catch {}
      }
      try {
        prismRimCtl?.onPointerMove?.({ clientX: x, clientY: y, target: document.body });
      } catch {}
      return;
    }

    ptrAura.x = x;
    ptrAura.y = y;
    ptrAura.active = true;
    lastMoveTs = now;
    lastWaveActivityTs = now;

    const CW = G.__agCsRippleCore?.RIPPLE?.cellWidth || 7;
    const CH = G.__agCsRippleCore?.RIPPLE?.cellHeight || 15;

    if (isClick || isRightClick) {
      // 用户未开启“点击输入法触发水波”时，直接跳过输入法选词栏/状态栏上的点击水波，保证选词清爽不挡字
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
      try {
        const stEl = document.getElementById(IDS.mascotStage);
        if (mascotHandle && stEl && !isRimOnlyNow()) {
          const r = stEl.getBoundingClientRect();
          mascotHandle.notify?.('ripple', { x: x - r.left });
        }
      } catch {}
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

    try {
      prismRimCtl?.onPointerMove?.({ clientX: x, clientY: y, target: document.body });
    } catch {}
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
      revealCv.after(waterCv);
    }

    const rc = G.__agCsRippleCore;
    const CW = rc?.RIPPLE?.cellWidth || 7;
    const CH = rc?.RIPPLE?.cellHeight || 15;
    let useNativeCore = false;
    let dpr = Math.min(1.5, G.devicePixelRatio || 1);
    let revealDpr = Math.min(1.25, G.devicePixelRatio || 1);
    let lastFrameTs = performance.now();

    const rebuildField = () => {
      dpr = Math.min(1.5, G.devicePixelRatio || 1);
      revealDpr = Math.min(1.25, G.devicePixelRatio || 1);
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
    // 交互态（悬停宠物/面板）下不生成任何光带、水波或揭幕，特效只由 C# 宿主在穿透态路由；此处仅保留边框接近闪光
    G.addEventListener('pointermove', (e) => {
      try {
        prismRimCtl?.onPointerMove?.({ clientX: e.clientX, clientY: e.clientY, target: document.body });
      } catch {}
    }, { passive: true });

    const loop = (now) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
      lastFrameTs = now;
      const pal = getActivePalette();
      const effOn = isEffectivelyEnabled();
      const suppressTopAura = isDesktopUnderIconsActive() && !activeWin.hasBox;

      if (!effOn || !cfg.rippleEnabled || suppressTopAura || document.hidden) {
        if (rippleLastHadContent) {
          if (!useNativeCore) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
          else {
            const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
            if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
          }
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
        // 完全静止空闲时降频至 ~11 FPS 微动画；一旦鼠标移动/点击/打字立刻恢复满帧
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

      const revCtx = revealCv.getContext('2d');
      if (revCtx) {
        if (!effOn || !cfg.revealEnabled || document.hidden) {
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

            // 1. 先绘制鼠标滑过拖出的连续丝带轨迹节点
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

            // 2. 叠加点击水波与打字小水波遮罩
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

            // 通过 source-in 把光带 + 多波并集软遮罩精准填充为完整对齐的隐藏壁纸（GIF 则实时绘制原图像）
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

      const wCtx = waterCv.getContext('2d');
      if (wCtx) {
        const hasAnyWater = effOn && cfg.waterRingEnabled && !document.hidden
          && ((ptrAura.active && ptrAura.strength > 0.02 && lastPointerCss.x >= 0) || waterRings.length > 0);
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

      rippleRaf = requestAnimationFrame(loop);
    };
    rippleRaf = requestAnimationFrame(loop);
  }

  function syncFrameRimController() {
    try { prismRimCtl?.teardown?.(); } catch {}
    prismRimCtl = null;
    document.getElementById(IDS.screenFrame)?.remove?.();
    document.getElementById(IDS.activeFrame)?.remove?.();

    if (!isEffectivelyEnabled() || cfg.frameTarget === 'off') return;

    const scrBox = document.createElement('div');
    scrBox.id = IDS.screenFrame;
    document.body.appendChild(scrBox);

    const actBox = document.createElement('div');
    actBox.id = IDS.activeFrame;
    document.body.appendChild(actBox);

    updateWindowFramesAndDock();

    if (!cfg.hoverFlashEnabled) return;
    const rimMod = G.__agPrismRimCanvas;
    if (!rimMod || typeof rimMod.createPrismRimCanvasController !== 'function') return;

    try {
      prismRimCtl = rimMod.createPrismRimCanvasController({
        isDestroyed: () => false,
        isDarkTheme: () => true,
        motionReduced: () => !isEffectivelyEnabled() || !cfg.hoverFlashEnabled,
        getMinFrameGapMs: () => 0,
        getAmbientIntensity: () => 1,
        getAccentTone: () => resolveAccentTone(),
        canMountRealCanvas: (el) => !!(el && el.isConnected),
        setAttrIfChanged: (el, k, v) => { if (el && el.getAttribute?.(k) !== String(v)) el.setAttribute(k, String(v)); },
        runGuardedMut: (fn) => fn(),
        getActiveCrystalTrack: () => null,
        setCrystalPointerClient: () => {},
        onPointerActivity: (now) => {
          if (now - lastMascotActAt >= 2500) {
            lastMascotActAt = now;
            try { mascotHandle?.notify?.('activity', {}); } catch {}
          }
        },
        onComposerRimUpdate: (info) => {
          try { mascotHandle?.setRimLight?.(info); } catch {}
        },
      });
      prismRimCtl.rescanNow?.();
    } catch {
      prismRimCtl = null;
    }
  }

  function buildMascotState() {
    const spec = normalizeMascotSpec(cfg.mascot);
    return {
      camp: getActivePalette().camp || 'gemini',
      mascot: spec,
      streaming: telemetry.cpuPct >= 45 || telemetry.activeInput,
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
    };
  }

  function syncMascotStage() {
    try { mascotHandle?.dispose?.(); } catch {}
    mascotHandle = null;

    let stage = document.getElementById(IDS.mascotStage);
    if (!stage) {
      stage = document.createElement('div');
      stage.id = IDS.mascotStage;
      stage.className = 'ag-cs-crab ag-cs-dual-stage';
      stage.setAttribute('data-ag-owned', '1');
      document.body.appendChild(stage);
    }
    stage.innerHTML = '';

    const spec = normalizeMascotSpec(cfg.mascot);
    if (!isEffectivelyEnabled() || isRimOnlyNow() || spec === 'off') {
      stage.style.display = 'none';
      return;
    }
    stage.style.display = 'block';

    const rig = G.__agDualMascotRig;
    if (rig && typeof rig.mountDualMascotStage === 'function') {
      try {
        mascotHandle = rig.mountDualMascotStage(stage, buildMascotState());
        mascotHandle?.setHabitatPreview?.(cfg.habitatMode || 'auto');
        mascotHandle?.resume?.();
        updateWindowFramesAndDock();
      } catch {
        mascotHandle = null;
      }
    }
  }

  function triggerMascotAction(type, food = 'donut') {
    if (!mascotHandle) return;
    for (const id of ['clawd', 'cat', 'dragon', 'whale']) {
      try {
        if (type === 'feed') mascotHandle.feed?.(id, food);
        else mascotHandle.poke?.(id);
      } catch {}
    }
  }

  function syncMotionEngine() {
    try { motionBinding?.unbind?.(); } catch {}
    motionBinding = null;
    if (!isEffectivelyEnabled() || !cfg.springMotionEnabled) return;
    const me = G.__agMotionEngine;
    if (me && typeof me.bindMicroInteractions === 'function') {
      try { motionBinding = me.bindMicroInteractions(document, { motionTier: 'ultra' }); }
      catch { motionBinding = null; }
    }
  }

  function stopCastPreviewLoop() {
    if (stagePreviewTimer) {
      clearInterval(stagePreviewTimer);
      stagePreviewTimer = 0;
    }
  }

  function startCastPreviewLoop(drawer) {
    stopCastPreviewLoop();
    if (!drawerOpen || activeTab !== 'mascots') return;
    const art = G.__agDualMascotRig?.mascotArt;
    if (!art) return;
    const canvases = Array.from(drawer.querySelectorAll('.op-cast-cv'));
    if (!canvases.length) return;

    let tick = 0;
    const drawAll = () => {
      if (!drawerOpen || activeTab !== 'mascots') {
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

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRuleLabel(rule) {
    if (rule === 'skip') return '已屏蔽';
    if (rule === 'rim-only') return '仅边框+水波';
    return '完整特效';
  }

  /**
   * 全部特效总刷新入口（总开关 / 宿主暂停 / 全屏隐身 / 按应用避让规则切换时联动）
   */
  function applyAllSubsystems() {
    syncRootAttributes();
    ensureStyle();
    syncFrameRimController();
    syncMascotStage();
    syncMotionEngine();
    syncVialWidget();
    updateFabStatusBadge();
    if (drawerOpen) G.__opGlobalRenderDrawer?.();
    collectAndSendHitRegions(true);
  }

  function mountControlUi() {
    let fab = document.getElementById(IDS.fab);
    if (!fab) {
      fab = document.createElement('button');
      fab.id = IDS.fab;
      fab.type = 'button';
      fab.title = 'Obsidian Prism Global 设置（点击开关 · 可拖拽位置 · 热键 Ctrl+Alt+P）';
      fab.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><line x1="12" y1="22" x2="12" y2="8.5"/><polyline points="22 8.5 12 8.5 2 8.5"/></svg><span class="op-fab-lbl">Prism DIY</span>`;
      document.body.appendChild(fab);
    }
    applySavedFabPosition(fab);
    updateFabStatusBadge();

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

    const rowChk = (key, label, isHost = false) => {
      const checked = isHost ? Boolean(hostState[key]) : Boolean(cfg[key]);
      const attr = isHost ? `data-op-host="${key}"` : `data-op-key="${key}"`;
      return `
        <div class="op-row">
          <label>${label}</label>
          <input type="checkbox" ${attr} ${checked ? 'checked' : ''}>
        </div>
      `;
    };

    const rowRange = (key, label, min, max, unit, isHost = false) => {
      const val = isHost ? hostState[key] : cfg[key];
      const attr = isHost ? `data-op-host="${key}"` : `data-op-key="${key}"`;
      return `
        <div class="op-col">
          <div class="op-row" style="margin:0"><label>${label}</label><span class="op-val">${val}${unit}</span></div>
          <input type="range" min="${min}" max="${max}" value="${val}" ${attr}>
        </div>
      `;
    };

    const renderDrawer = () => {
      stopCastPreviewLoop();
      const roster = readRoster();
      const castMeta = [
        { key: 'c', label: '小螃蟹' },
        { key: 'k', label: '小猫咪' },
        { key: 'd', label: '火龙' },
        { key: 'w', label: '鲸鱼' },
        { key: 'minis', label: '迷你蟹群' },
      ];
      const curProc = activeWin.process || hostState.currentProcess || 'desktop';
      const curRule = activeWin.rule || hostState.currentRule || 'full';

      let bodyHtml = '';
      if (activeTab === 'appearance') {
        bodyHtml = `
          ${rowChk('enabled', '启用全系统 Obsidian Prism 视觉特效')}
          <div class="op-card">
            <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:4px;font-weight:600;">
              水波点击揭幕隐藏壁纸（平时隐藏，随水波浮现后消散）
            </div>
            ${rowChk('desktopUnderIcons', '桌面光带与水波置于文件下方（不盖住桌面图标）', true)}
            <div style="font-size:10.5px;color:#94a3b8;margin-bottom:4px;">
              ${hostState.desktopUnderIcons
                ? (hostState.backdropAttached ? '已嵌入 Win11 桌面图标下层：桌面文件/文字永久清透置顶。' : '正在挂载桌面图标下层...')
                : '当前为传统顶层模式：光带与水波绘制于最前层。'}
            </div>
            ${rowChk('revealEnabled', '启用点击水波揭幕隐藏壁纸')}
            <div class="op-btn-row" style="margin-top:4px;">
              <button type="button" class="op-btn-primary" style="flex:1" data-op-act="pick-reveal-wp">选择本地隐藏壁纸</button>
              <button type="button" data-op-act="clear-reveal-wp">还原默认秘境图</button>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:4px;">
              当前壁纸：${escapeHtml(hostState.revealWallpaperName || '内置星云棱镜秘境（点左侧按钮可换你自己的图/GIF）')}
            </div>
            <div class="op-row">
              <label>水波显影形态</label>
              <select data-op-key="revealShape">
                <option value="disc" ${cfg.revealShape === 'disc' ? 'selected' : ''}>整圆水波内浮现</option>
                <option value="ring" ${cfg.revealShape === 'ring' ? 'selected' : ''}>扩散光环扫过浮现</option>
              </select>
            </div>
            <div class="op-row">
              <label>触发范围</label>
              <select data-op-key="revealScope">
                <option value="all" ${cfg.revealScope === 'all' ? 'selected' : ''}>桌面 + 所有应用点击都触发</option>
                <option value="desktop-only" ${cfg.revealScope === 'desktop-only' ? 'selected' : ''}>仅点击桌面时触发</option>
              </select>
            </div>
            ${rowRange('revealOpacity', '壁纸峰值显影浓度', 25, 100, '%')}
            ${rowRange('revealRadius', '水波最大扩散半径', 160, 680, 'px')}
            ${rowRange('revealDuration', '浮现到消散总时长', 600, 3200, 'ms')}
            ${rowChk('revealTrailEnabled', '鼠标滑过拖出光带显影')}
            ${rowRange('revealTrailRadius', '鼠标光带显影宽度', 40, 220, 'px')}
            ${rowRange('revealTrailDuration', '鼠标光带消散时长', 250, 1800, 'ms')}
          </div>
          <div class="op-row">
            <label>光学配色方案</label>
            <select data-op-key="palette">
              ${Object.entries(PALETTES).map(([k, v]) => `<option value="${k}" ${cfg.palette === k ? 'selected' : ''}>${v.name}</option>`).join('')}
            </select>
          </div>
          <div class="op-row">
            <label>边缘高光色调</label>
            <select data-op-key="accentTone">
              <option value="follow" ${cfg.accentTone === 'follow' ? 'selected' : ''}>跟随配色</option>
              <option value="cobalt" ${cfg.accentTone === 'cobalt' ? 'selected' : ''}>钴蓝流光</option>
              <option value="iris" ${cfg.accentTone === 'iris' ? 'selected' : ''}>鸢尾紫极光</option>
              <option value="amber" ${cfg.accentTone === 'amber' ? 'selected' : ''}>暖金琥珀</option>
              <option value="mono" ${cfg.accentTone === 'mono' ? 'selected' : ''}>极简银白</option>
            </select>
          </div>
          <div class="op-row">
            <label>流光棱镜边框目标</label>
            <select data-op-key="frameTarget">
              <option value="active" ${cfg.frameTarget === 'active' ? 'selected' : ''}>贴合当前活动窗口</option>
              <option value="screen" ${cfg.frameTarget === 'screen' ? 'selected' : ''}>全屏工作区四边</option>
              <option value="both" ${cfg.frameTarget === 'both' ? 'selected' : ''}>活动窗口 + 全屏双层</option>
              <option value="off" ${cfg.frameTarget === 'off' ? 'selected' : ''}>关闭边框</option>
            </select>
          </div>
          ${rowChk('rimSpinEnabled', '边框旋转棱镜流光')}
          ${rowChk('hoverFlashEnabled', '300Hz 鼠标靠近边框闪光')}
          ${rowRange('auraOpacity', '屏幕边缘极光光晕亮度', 0, 75, '%')}
          <div class="op-card">
            <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:5px;">桌面黑曜石壁纸（纯黑底更能衬托流光与水波）</div>
            <div class="op-btn-row" style="margin-top:0;">
              <button type="button" class="op-btn-primary" style="flex:1" data-op-act="apply-black-wp">设为黑曜石纯黑壁纸</button>
              <button type="button" style="flex:1" data-op-act="restore-wp">还原原桌面壁纸</button>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:5px;">若正在用 Wallpaper Engine，直接在它里面选深黑壁纸效果更炫。</div>
          </div>
          <div class="op-card">
            ${rowChk('glassEnabled', '当前窗口柔和半透（透出动态壁纸 · 实验）', true)}
            ${rowRange('glassOpacity', '窗口不透明度', 75, 99, '%', true)}
            <div class="op-btn-row">
              <button type="button" style="flex:1" data-op-act="restore-glass">一键还原全部窗口不透明</button>
            </div>
          </div>
        `;
      } else if (activeTab === 'mascots') {
        bodyHtml = `
          <div style="font-size:11.5px;color:#94a3b8;margin-bottom:4px;">点击下方槽位单独开关各只宠物（共 4 主宠 + 迷你蟹群）：</div>
          <div class="op-cast-grid">
            ${castMeta.map((m) => `
              <div class="op-cast-slot ${roster[m.key] ? 'is-on' : ''}" data-op-cast="${m.key}">
                <canvas class="op-cast-cv" width="48" height="40" data-cast-kind="${m.key}"></canvas>
                <span class="op-cast-lbl">${m.label}</span>
              </div>
            `).join('')}
          </div>
          <div class="op-btn-row">
            <button type="button" class="op-btn-primary" data-op-mascot-preset="quad-minis">四宠+蟹群</button>
            <button type="button" data-op-mascot-preset="quad">仅四宠</button>
            <button type="button" data-op-mascot-preset="crab">螃蟹+猫</button>
            <button type="button" data-op-mascot-preset="r:d1">火龙</button>
            <button type="button" data-op-mascot-preset="r:w1">鲸鱼</button>
            <button type="button" data-op-mascot-preset="off">隐藏</button>
          </div>
          <div class="op-btn-row" style="margin-top:8px;">
            <button type="button" style="flex:1" data-op-mascot-act="feed-donut">喂甜甜圈</button>
            <button type="button" style="flex:1" data-op-mascot-act="feed-coffee">喂咖啡</button>
            <button type="button" style="flex:1" data-op-mascot-act="poke">集体戳一戳</button>
          </div>
          ${rowChk('petAutoGhost', '宠物挡住按钮时自动变透明可点穿（按住 Alt 可强制抓取）')}
          <div class="op-row" style="margin-top:10px;">
            <label>宠物停靠位置</label>
            <select data-op-key="mascotDock">
              <option value="taskbar" ${cfg.mascotDock === 'taskbar' ? 'selected' : ''}>任务栏正上方常驻（推荐）</option>
              <option value="win-bottom" ${cfg.mascotDock === 'win-bottom' ? 'selected' : ''}>跟随当前窗口底边</option>
              <option value="win-top" ${cfg.mascotDock === 'win-top' ? 'selected' : ''}>坐在当前窗口顶边</option>
            </select>
          </div>
          <div class="op-row">
            <label>桌面栖息地道具</label>
            <select data-op-key="habitatMode">
              ${Object.entries(HABITAT_LABELS).map(([k, v]) => `<option value="${k}" ${cfg.habitatMode === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
          ${rowRange('mascotOffsetY', '宠物垂直停靠偏移', -20, 140, 'px')}
          <div class="op-hint">空白区全穿透不耽误任何软件打字；鼠标移到宠物上方即可直接拖拽抛起或戳跳！</div>
        `;
      } else if (activeTab === 'motion') {
        bodyHtml = `
          <div class="op-card">
            <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:4px;font-weight:600;">
              键盘打字绽放 &amp; 输入法联动
            </div>
            ${rowChk('typingRippleEnabled', '按键盘打字跟着绽放小水波')}
            ${rowChk('typingRevealEnabled', '打字小水波同步微显隐藏壁纸')}
            ${rowRange('typingRippleRadius', '打字小水波扩散半径', 60, 240, 'px')}
            ${rowChk('imeClickRippleEnabled', '点击输入法选词框/状态条触发水波特效')}
            <div style="font-size:10.5px;color:#94a3b8;margin-top:4px;">默认关闭输入法选词点击水波，避免点选候选字时遮挡视觉；如需连点输入法也出波可随时开启。</div>
          </div>
          ${rowChk('rippleEnabled', '全屏 WebGL2 流体字符波场水波')}
          ${rowChk('waterRingEnabled', '2D 鼠标尾迹与点击液态水波光环')}
          ${rowChk('springMotionEnabled', '物理弹簧抽屉微交互')}
          ${rowChk('vialEnabled', '右下角 GPU 物理液体瓶')}
          <div class="op-row">
            <label>液位瓶数值来源</label>
            <select data-op-key="vialSource">
              <option value="memory" ${cfg.vialSource === 'memory' ? 'selected' : ''}>实时物理内存 (${telemetry.memPct}%)</option>
              <option value="manual" ${cfg.vialSource === 'manual' ? 'selected' : ''}>手动指定百分比</option>
            </select>
          </div>
          ${cfg.vialSource === 'manual' ? rowRange('vialFill', '手动设定液面高度', 14, 96, '%') : ''}
          <div class="op-card">
            <div class="op-row" style="margin:0;">
              <label>当前系统状态</label>
              <span class="op-val">内存 ${telemetry.memPct}% · CPU ${telemetry.cpuPct}%</span>
            </div>
          </div>
        `;
      } else {
        const skipped = hostState.excludedApps || [];
        const rimOnly = hostState.rimOnlyApps || [];
        bodyHtml = `
          <div class="op-card">
            <div style="font-size:11.5px;color:#94a3b8;margin-bottom:6px;">
              当前前台应用：<strong style="color:#fff">${escapeHtml(curProc)}</strong>（${formatRuleLabel(curRule)}）
            </div>
            <div class="op-btn-row">
              <button type="button" class="${curRule === 'full' ? 'op-btn-primary' : ''}" data-op-apprule="full" data-op-proc="${escapeHtml(curProc)}">完整特效</button>
              <button type="button" class="${curRule === 'rim-only' ? 'op-btn-primary' : ''}" data-op-apprule="rim-only" data-op-proc="${escapeHtml(curProc)}">仅边框+水波</button>
              <button type="button" class="${curRule === 'skip' ? 'op-btn-primary' : ''}" data-op-apprule="skip" data-op-proc="${escapeHtml(curProc)}">屏蔽此应用</button>
            </div>
          </div>
          ${rowChk('autoSkipNativePrism', '自动避让 Antigravity / ChatGPT 原生 Prism', true)}
          ${rowChk('autoHideFullscreen', '全屏游戏 / 全屏视频自动隐身', true)}
          ${rowChk('autostart', 'Windows 开机自动启动 Obsidian Prism', true)}
          ${skipped.length || rimOnly.length ? `
            <div class="op-card">
              <div style="font-size:11px;color:#94a3b8;">已配置自定义规则（点击 × 恢复完整特效）：</div>
              <div class="op-rule-chips">
                ${skipped.map((p) => `<span class="op-chip">屏蔽:${escapeHtml(p)} <button type="button" data-op-apprule="full" data-op-proc="${escapeHtml(p)}">×</button></span>`).join('')}
                ${rimOnly.map((p) => `<span class="op-chip">仅框:${escapeHtml(p)} <button type="button" data-op-apprule="full" data-op-proc="${escapeHtml(p)}">×</button></span>`).join('')}
              </div>
            </div>
          ` : ''}
          <div class="op-btn-row" style="margin-top:8px;">
            <button type="button" style="flex:1" data-op-act="reset-fab">重置按钮位置</button>
            <button type="button" style="flex:1" data-op-act="reset">恢复默认设置</button>
          </div>
          <div class="op-btn-row">
            <button type="button" class="op-btn-danger" style="flex:1" data-op-act="quit">完全退出 Obsidian Prism Global</button>
          </div>
          <div class="op-hint">全局快捷键：<b>Ctrl + Alt + P</b> 呼出/收起本面板；<b>Ctrl + Alt + K</b> 一键暂停/恢复全部特效。</div>
          <!-- 内置开源协议与上游光学引擎致谢卡片（GPL-3.0 合规署名） -->
          <div class="op-card" style="margin-top:8px;">
            <div style="font-size:11.5px;font-weight:700;color:#e2e8f0;margin-bottom:4px;">关于与开源致谢 · GPL-3.0</div>
            <div style="font-size:10.5px;line-height:1.55;color:#94a3b8;">
              独立社区衍生项目（非官方分支），核心光学与桌宠引擎衍生自 <strong style="color:#cbd5e1;">RMvdesi / obsidian-prism</strong>，同步致谢 <code style="color:#cbd5e1;">0DNANCY</code>、<code style="color:#cbd5e1;">ATtacK030130</code>、<code style="color:#cbd5e1;">LLYSH-HANNARI</code>、<code style="color:#cbd5e1;">yiheng8023</code>、<code style="color:#cbd5e1;">wp3171216237</code> 等上游社区开源贡献者，完整声明见 <code style="color:#cbd5e1;">THIRD_PARTY_NOTICES.md</code>。
            </div>
            <div class="op-btn-row" style="margin-top:6px;">
              <button type="button" style="flex:1" data-op-openurl="https://github.com/RMvdesi/obsidian-prism">访问上游项目 RMvdesi/obsidian-prism ↗</button>
            </div>
          </div>
        `;
      }

      drawer.innerHTML = `
        <div class="op-hdr">
          <span class="op-title">Obsidian Prism · 全局引擎</span>
          <span class="op-badge" title="${escapeHtml(activeWin.title)}">${escapeHtml(curProc)} · ${formatRuleLabel(curRule)}</span>
          <button type="button" data-op-act="close">收起</button>
        </div>
        <div class="op-tabs">
          <button type="button" class="op-tab ${activeTab === 'appearance' ? 'is-active' : ''}" data-op-tab="appearance">全局外观</button>
          <button type="button" class="op-tab ${activeTab === 'mascots' ? 'is-active' : ''}" data-op-tab="mascots">桌面宠物</button>
          <button type="button" class="op-tab ${activeTab === 'motion' ? 'is-active' : ''}" data-op-tab="motion">水波与液位</button>
          <button type="button" class="op-tab ${activeTab === 'system' ? 'is-active' : ''}" data-op-tab="system">应用与系统</button>
        </div>
        ${bodyHtml}
      `;

      if (drawerOpen && activeTab === 'mascots') startCastPreviewLoop(drawer);
    };

    renderDrawer();

    const setDrawerOpen = (nextOpen) => {
      const target = typeof nextOpen === 'boolean' ? nextOpen : !drawerOpen;
      drawerOpen = target;
      try {
        drawer.getAnimations?.().forEach((a) => a.cancel());
      } catch {}

      drawer.classList.toggle('op-open', drawerOpen);
      updateFabStatusBadge();

      if (drawerOpen) {
        renderDrawer();
        positionDrawerSmart();
        if (cfg.springMotionEnabled && !hostState.paused) {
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
      collectAndSendHitRegions(true);
    };

    // 常驻可拖拽 Prism DIY 胶囊（<5px 视为点击切换控制中心）
    let fabDrag = null;
    fab.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const rect = fab.getBoundingClientRect();
      fabDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        width: rect.width,
        height: rect.height,
        moved: false,
      };
      isDraggingInteractive = true;
      collectAndSendHitRegions(true);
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
      const left = Math.max(8, Math.min(vw - fabDrag.width - 8, fabDrag.origLeft + dx));
      const top = Math.max(8, Math.min(vh - fabDrag.height - 8, fabDrag.origTop + dy));
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
      fab.style.left = `${Math.round(left)}px`;
      fab.style.top = `${Math.round(top)}px`;
      if (drawerOpen) positionDrawerSmart();
    });

    const endFabDrag = (e) => {
      if (!fabDrag || (e.pointerId !== undefined && e.pointerId !== fabDrag.pointerId)) return;
      const wasMoved = fabDrag.moved;
      try { fab.releasePointerCapture?.(fabDrag.pointerId); } catch {}
      fab.classList.remove('is-dragging');
      fabDrag = null;
      isDraggingInteractive = false;
      if (wasMoved) {
        const r = fab.getBoundingClientRect();
        saveFabPos({ left: r.left, top: r.top });
        collectAndSendHitRegions(true);
      } else {
        setDrawerOpen();
      }
    };
    fab.addEventListener('pointerup', endFabDrag);
    fab.addEventListener('pointercancel', endFabDrag);

    const onDrawerInput = (e) => {
      const target = e.target;
      const hostKey = target?.getAttribute?.('data-op-host');
      if (hostKey) {
        const val = target.type === 'checkbox' ? Boolean(target.checked) : target.type === 'range' ? Number(target.value) : target.value;
        hostState[hostKey] = val;
        if (target.type === 'range') {
          const sp = target.previousElementSibling?.querySelector('.op-val');
          if (sp) sp.textContent = `${val}%`;
        }
        postHostMessage({ type: 'setHostOption', [hostKey]: val });
        return;
      }

      const key = target?.getAttribute?.('data-op-key');
      if (!key) return;
      const val = target.type === 'checkbox' ? Boolean(target.checked) : target.type === 'range' ? Number(target.value) : target.value;

      if (key === 'autoSkipNativePrism' || key === 'autoHideFullscreen') {
        hostState[key] = val;
        postHostMessage({ type: 'setHostOption', [key]: val });
        return;
      }

      cfg[key] = val;
      saveConfig(cfg);
      syncBackdropConfigToHost();

      if (key === 'habitatMode') {
        try { mascotHandle?.setHabitatPreview?.(val); } catch {}
        return;
      }

      if (key === 'mascotDock' || key === 'mascotOffsetY') {
        updateWindowFramesAndDock();
        if (target.type === 'range') {
          const sp = target.previousElementSibling?.querySelector('.op-val');
          if (sp) sp.textContent = `${val}px`;
        }
        collectAndSendHitRegions(true);
        return;
      }

      if (key === 'enabled') {
        applyAllSubsystems();
        return;
      }

      syncRootAttributes();
      ensureStyle();

      if (key === 'palette' || key === 'accentTone' || key === 'frameTarget' || key === 'hoverFlashEnabled' || key === 'rimSpinEnabled') {
        syncFrameRimController();
      }
      if (key === 'palette' || key === 'vialEnabled' || key === 'vialSource') {
        syncVialWidget();
      }
      if (key === 'palette') {
        syncMascotStage();
        revealBufDirty = true;
      }
      if (key === 'springMotionEnabled') {
        syncMotionEngine();
      }
      if (key === 'vialFill') {
        updateVialTooltip();
        vialHandle?.wake?.();
      }
      if (key === 'vialSource') {
        renderDrawer();
      }

      if (target.type === 'range') {
        const valSpan = target.previousElementSibling?.querySelector('.op-val');
        if (valSpan) {
          if (key === 'revealRadius' || key === 'revealTrailRadius' || key === 'typingRippleRadius') {
            valSpan.textContent = `${val}px`;
          } else if (key === 'revealDuration' || key === 'revealTrailDuration') {
            valSpan.textContent = `${val}ms`;
          } else {
            valSpan.textContent = `${val}%`;
          }
        }
      }
      updateFabStatusBadge();
      collectAndSendHitRegions(true);
    };

    drawer.addEventListener('input', onDrawerInput);
    drawer.addEventListener('change', onDrawerInput);

    drawer.addEventListener('click', (e) => {
      const tabBtn = e.target?.closest?.('[data-op-tab]');
      if (tabBtn) {
        activeTab = tabBtn.getAttribute('data-op-tab') || 'appearance';
        renderDrawer();
        positionDrawerSmart();
        collectAndSendHitRegions(true);
        return;
      }

      const appRuleBtn = e.target?.closest?.('[data-op-apprule]');
      if (appRuleBtn) {
        const proc = appRuleBtn.getAttribute('data-op-proc');
        const rule = appRuleBtn.getAttribute('data-op-apprule');
        if (proc && rule) {
          postHostMessage({ type: 'setAppRule', process: proc, rule });
        }
        return;
      }

      const castSlot = e.target?.closest?.('[data-op-cast]');
      if (castSlot && rig?.encodeMascotSpec) {
        const k = castSlot.getAttribute('data-op-cast');
        const nextR = { ...readRoster() };
        nextR[k] = k === 'minis' ? !nextR.minis : nextR[k] ? 0 : 1;
        cfg.mascot = rig.encodeMascotSpec(nextR);
        saveConfig(cfg);
        syncMascotStage();
        renderDrawer();
        collectAndSendHitRegions(true);
        return;
      }

      const mPreBtn = e.target?.closest?.('[data-op-mascot-preset]');
      if (mPreBtn) {
        cfg.mascot = normalizeMascotSpec(mPreBtn.getAttribute('data-op-mascot-preset'));
        saveConfig(cfg);
        syncMascotStage();
        renderDrawer();
        collectAndSendHitRegions(true);
        return;
      }

      const mActBtn = e.target?.closest?.('[data-op-mascot-act]');
      if (mActBtn) {
        const a = mActBtn.getAttribute('data-op-mascot-act');
        if (a === 'feed-donut') triggerMascotAction('feed', 'donut');
        else if (a === 'feed-coffee') triggerMascotAction('feed', 'coffee');
        else if (a === 'poke') triggerMascotAction('poke');
        return;
      }

      const openUrl = e.target?.closest?.('[data-op-openurl]')?.getAttribute?.('data-op-openurl');
      if (openUrl) {
        // 交由 C# 宿主校验白名单后调用系统默认浏览器打开，避免拦截 WebView2 弹窗
        postHostMessage({ type: 'openExternalUrl', url: openUrl });
        return;
      }

      const act = e.target?.closest?.('[data-op-act]')?.getAttribute?.('data-op-act');
      if (!act) return;
      if (act === 'close') {
        setDrawerOpen(false);
      } else if (act === 'pick-reveal-wp') {
        postHostMessage({ type: 'pickRevealWallpaper' });
      } else if (act === 'clear-reveal-wp') {
        postHostMessage({ type: 'clearRevealWallpaper' });
      } else if (act === 'apply-black-wp') {
        postHostMessage({ type: 'applyBlackWallpaper' });
      } else if (act === 'restore-wp') {
        postHostMessage({ type: 'restoreWallpaper' });
      } else if (act === 'restore-glass') {
        postHostMessage({ type: 'restoreGlass' });
      } else if (act === 'reset-fab') {
        saveFabPos(null);
        applySavedFabPosition(fab);
        if (drawerOpen) positionDrawerSmart();
        collectAndSendHitRegions(true);
      } else if (act === 'reset') {
        cfg = { ...DEFAULT_CONFIG };
        saveConfig(cfg);
        syncBackdropConfigToHost();
        applyAllSubsystems();
      } else if (act === 'quit') {
        postHostMessage({ type: 'quitApp' });
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawerOpen) setDrawerOpen(false);
    }, true);

    G.__opGlobalSetDrawerOpen = setDrawerOpen;
    G.__opGlobalRenderDrawer = () => {
      renderDrawer();
      if (drawerOpen) positionDrawerSmart();
      collectAndSendHitRegions(true);
    };
    G.__opGlobalResetFab = () => {
      saveFabPos(null);
      applySavedFabPosition(fab);
      if (drawerOpen) positionDrawerSmart();
      collectAndSendHitRegions(true);
    };
  }

  /**
   * 监听 C# 宿主发来的窗口几何、系统遥测、热键、鼠标指针及规则状态同步消息
   */
  function bindHostBridge() {
    if (G.chrome && G.chrome.webview) {
      G.chrome.webview.addEventListener('message', (ev) => {
        try {
          const msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          if (!msg || !msg.type) return;

          if (msg.type === 'ptr') {
            const dpr = G.devicePixelRatio || 1;
            handlePointerFeed(Number(msg.x) / dpr, Number(msg.y) / dpr, Boolean(msg.click), Boolean(msg.rclick), Boolean(msg.onIme), Boolean(msg.routedToBackdrop));
          } else if (msg.type === 'typing') {
            const dpr = G.devicePixelRatio || 1;
            handleTypingPulse(Number(msg.x) / dpr, Number(msg.y) / dpr);
          } else if (msg.type === 'petGhost') {
            document.getElementById(IDS.mascotStage)?.classList.toggle('op-pet-ghost', Boolean(msg.on));
          } else if (msg.type === 'mascotActivity') {
            try {
              const nowT = performance.now();
              if (nowT - lastMascotActAt >= 650) {
                lastMascotActAt = nowT;
                mascotHandle?.notify?.('activity', {});
              }
            } catch {}
          } else if (msg.type === 'activeWindow') {
            const prevRule = activeWin.rule;
            const prevHasBox = activeWin.hasBox;
            activeWin = {
              process: msg.process || 'desktop',
              title: msg.title || 'Windows 桌面',
              rule: msg.rule || 'full',
              hasBox: Boolean(msg.hasBox),
              maximized: Boolean(msg.maximized),
              fullscreen: Boolean(msg.fullscreen),
              x: Number(msg.x) || 0,
              y: Number(msg.y) || 0,
              w: Number(msg.w) || 0,
              h: Number(msg.h) || 0,
            };
            if (prevHasBox && !activeWin.hasBox && isDesktopUnderIconsActive()) {
              clearTopOverlayTrails();
            }
            if (prevRule !== activeWin.rule || prevHasBox !== activeWin.hasBox) {
              ensureStyle();
            }
            if (prevRule !== activeWin.rule) {
              applyAllSubsystems();
            } else {
              updateWindowFramesAndDock();
              updateVialTooltip();
              if (drawerOpen && activeTab === 'system') G.__opGlobalRenderDrawer?.();
            }
          } else if (msg.type === 'hostState') {
            hostState = { ...hostState, ...msg };
            syncRevealSourceFromHost();
            applyAllSubsystems();
          } else if (msg.type === 'telemetry') {
            telemetry = {
              memPct: Number(msg.memPct) || 48,
              cpuPct: Number(msg.cpuPct) || 12,
              activeInput: Boolean(msg.activeInput),
            };
            updateVialTooltip();
            if (cfg.vialSource === 'memory') {
              try { vialHandle?.wake?.(); } catch {}
            }
            if (drawerOpen && activeTab === 'motion') G.__opGlobalRenderDrawer?.();
          } else if (msg.type === 'toggleDrawer') {
            G.__opGlobalSetDrawerOpen?.();
          } else if (msg.type === 'openDrawer') {
            G.__opGlobalSetDrawerOpen?.(true);
          } else if (msg.type === 'closeDrawer') {
            if (drawerOpen) G.__opGlobalSetDrawerOpen?.(false);
          } else if (msg.type === 'resetFab') {
            G.__opGlobalResetFab?.();
          } else if (msg.type === 'setPalette' && msg.palette && PALETTES[msg.palette]) {
            cfg.palette = msg.palette;
            saveConfig(cfg);
            syncBackdropConfigToHost();
            applyAllSubsystems();
          }
        } catch {}
      });
    }

    // 拖拽宠物过程中保持鼠标锁定非穿透直至释放
    document.addEventListener('pointerdown', (e) => {
      if (e.target?.closest?.(`#${IDS.mascotStage} .ag-v2-mascot-actor, #${IDS.mascotStage} .ag-v2-mini-crab-canvas`)) {
        isDraggingInteractive = true;
        clearTimeout(dragSafetyTimer);
        dragSafetyTimer = setTimeout(() => {
          isDraggingInteractive = false;
          collectAndSendHitRegions(true);
        }, 4000);
        collectAndSendHitRegions(true);
      }
    }, true);

    const endDrag = () => {
      if (isDraggingInteractive) {
        isDraggingInteractive = false;
        clearTimeout(dragSafetyTimer);
        collectAndSendHitRegions(true);
      }
    };
    G.addEventListener('pointerup', endDrag, true);
    G.addEventListener('pointercancel', endDrag, true);
    G.addEventListener('blur', endDrag, true);

    // 65ms 节流追踪走动中的宠物矩形热区；无动画热区可移动时仅每 500ms 兜底检查
    setInterval(() => {
      const fastTrack = drawerOpen || isDraggingInteractive || (isEffectivelyEnabled() && !isRimOnlyNow() && cfg.mascot !== 'off');
      if (!fastTrack && (idleRegionTick++ % 8) !== 0) return;
      collectAndSendHitRegions(false);
    }, 65);
  }

  function boot() {
    syncRootAttributes();
    ensureStyle();
    mountAuraAndVialLoop();
    mountRippleAndWaterCanvases();
    syncVialWidget();
    syncMascotStage();
    syncFrameRimController();
    syncMotionEngine();
    mountControlUi();
    bindHostBridge();
    syncBackdropConfigToHost();
    collectAndSendHitRegions(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  G.__opGlobalPrismCtl = {
    version: '1.0.0',
    getConfig: () => ({ ...cfg }),
    getActiveWindow: () => ({ ...activeWin }),
    getTelemetry: () => ({ ...telemetry }),
    triggerMascotAction,
    resync: applyAllSubsystems,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

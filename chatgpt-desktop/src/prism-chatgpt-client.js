/**
 * Obsidian Prism for ChatGPT Desktop — v3.0.0 1:1 全功能光学动效套件
 *
 * 完整移植原版 Obsidian Prism（GPL-3.0）全套核心引擎并深度适配 ChatGPT Desktop：
 * 1. dual-mascot-rig：四宠全员舞台（Claude 小螃蟹 + Gemini 小猫咪 + GPT 小火龙 + DeepSeek 小鲸鱼 + 迷你蟹群），
 *    支持点击戳戳、拖拽抛掷与重力回弹、打字点头/问号感叹号联动、喂食甜甜圈/咖啡、12 种栖息地桌面道具；
 * 2. vial-core：右下角 GPU 物理液体上下文容量瓶（WebGL2/2D 自动切换），按当前会话文本量自动计算液位，
 *    支持鼠标点击晃动、发送脉冲水滴、流式回复气泡沸腾；
 * 3. ripple-core：霓虹地平线极光 + WebGL2/2D 流体字符波场 + 2D 液态水波光环 + 发送起飞爆发；
 * 4. prism-rim-canvas：300Hz 零重排鼠标靠近棱镜闪光边框（输入框/气泡/回复卡片彩光 + 代码块/弹窗镜面银白倒影）；
 * 5. motion-engine + smooth-caret：物理弹簧微交互、新消息弹簧入场、平滑输入光标；
 * 6. 全界面明暗 6 套配色 + 字体/圆角/紧凑侧栏/分层背景毛玻璃/自定义动静态壁纸 + 黑曜石玻璃右键菜单「顺便问一句」+ 四标签页中文控制中心。
 *
 * 安全原则：纯视觉层注入，绝不拦截修改任何网络请求、Cookie 或认证状态；支持热重载与一键还原官方界面。
 */
(function (root) {
  'use strict';

  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G || typeof document === 'undefined') return;

  // 若已有旧实例在运行，先彻底卸载，确保多次热更新幂等无残留
  try {
    if (G.__opChatgptPrismCtl && typeof G.__opChatgptPrismCtl.teardown === 'function') {
      G.__opChatgptPrismCtl.teardown();
    }
  } catch {
    // 忽略旧实例清理异常
  }

  const STORAGE_KEY = 'op-chatgpt-prism:v1';
  const FAB_POS_KEY = 'op-chatgpt-prism:fab-pos';
  const IDB_NAME = 'op-chatgpt-prism-media';
  const IDB_STORE = 'wallpapers';
  const IDB_KEY = 'active';

  const IDS = {
    style: 'op-chatgpt-style',
    wpLayer: 'op-chatgpt-wallpaper-layer',
    wpDim: 'op-chatgpt-wallpaper-dim',
    auraCanvas: 'op-chatgpt-aura-canvas',
    rippleCanvas: 'op-chatgpt-ripple-canvas',
    waterCanvas: 'op-chatgpt-water-canvas',
    frostVeil: 'op-chatgpt-frost-veil',
    mascotStage: 'op-chatgpt-mascot-stage',
    vialWrap: 'op-chatgpt-vial-wrap',
    vialCanvas: 'op-chatgpt-vial-canvas',
    vialTip: 'op-chatgpt-vial-tip',
    ctxMenu: 'op-chatgpt-ctx-menu',
    telemetryBar: 'op-chatgpt-telemetry-bar',
    telemetryCard: 'op-chatgpt-telemetry-card',
    effortSliderStyle: 'op-chatgpt-effort-style',
    fab: 'op-chatgpt-fab',
    drawer: 'op-chatgpt-drawer',
  };

  /**
   * 6 套光学配色预设：4 套黑曜暗色 + 2 套日光水晶亮色，完整对齐 Obsidian Prism 调色板系统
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
      panelRgb: '16, 19, 30',
      pageBg: '#080a10',
      textColor: '#f1f5f9',
      glowA: 'rgba(124, 92, 255, 0.28)',
      glowB: 'rgba(34, 211, 238, 0.22)',
      glowC: 'rgba(244, 114, 182, 0.16)',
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
      glowC: 'rgba(52, 211, 153, 0.18)',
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
      glowC: 'rgba(129, 140, 248, 0.18)',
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
      accent: '#f59e0b',
      accent2: '#fb7185',
      accent3: '#fbbf24',
      surfaceRgb: '18, 13, 12',
      panelRgb: '26, 19, 17',
      pageBg: '#0d0908',
      textColor: '#f8fafc',
      glowA: 'rgba(245, 158, 11, 0.24)',
      glowB: 'rgba(251, 113, 133, 0.20)',
      glowC: 'rgba(251, 191, 36, 0.16)',
      inkRgb: [158, 140, 126],
      waveRgb: [251, 191, 36],
      rippleColors: [[245, 158, 11], [251, 113, 133], [251, 191, 36]],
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
      pageBg: '#eef3fc',
      textColor: '#0f172a',
      glowA: 'rgba(37, 99, 235, 0.18)',
      glowB: 'rgba(6, 182, 212, 0.16)',
      glowC: 'rgba(124, 58, 237, 0.13)',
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
      glowC: 'rgba(245, 158, 11, 0.14)',
      inkRgb: [120, 108, 96],
      waveRgb: [194, 89, 52],
      rippleColors: [[217, 119, 6], [225, 29, 72], [245, 158, 11]],
    },
  };

  /**
   * 12 种栖息地桌面道具名称表（与 dual-mascot-rig.js HABITAT_MODES 对齐）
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

  /**
   * 聊天字体与代码字体预设映射表
   */
  const CHAT_FONT_MAP = {
    default: '',
    'system-sans': 'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif',
    'noto-sans': '"Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei UI", sans-serif',
    inter: '"Inter", "Segoe UI", "Microsoft YaHei UI", sans-serif',
    harmony: '"HarmonyOS Sans SC", "HarmonyOS Sans", "Microsoft YaHei UI", sans-serif',
  };

  const CODE_FONT_MAP = {
    default: '',
    jetbrains: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
    cascadia: '"Cascadia Code", "Cascadia Mono", Consolas, monospace',
    sfmono: '"SF Mono", Menlo, Consolas, monospace',
  };

  const DEFAULT_CONFIG = {
    enabled: true,
    palette: 'obsidian',
    darkAuraStyle: 'neon',
    darkAura: 'vivid',
    accentTone: 'follow',
    cornerStyle: 'balanced',
    motionLevel: 'ultra',
    auraIntensity: 100,
    rippleEnabled: true,
    waterRingEnabled: true,
    liftoffBurstEnabled: true,
    hoverFlashEnabled: true,
    prismRimEnabled: true,
    springMotionEnabled: true,
    streamFadeEnabled: true,
    smoothCaret: true,
    scrollBottomMotion: 'smooth',
    glassOpacity: 62,
    glassBlur: 18,
    bgFrostBlur: 4,
    mascot: 'quad-minis',
    mascotRosterUpgraded: true,
    habitatMode: 'auto',
    vialEnabled: true,
    effortSliderEnabled: true,
    telemetryHudEnabled: true,
    contextMenuEnabled: true,
    sidebarRestyle: true,
    sidebarCompact: false,
    chatFont: 'default',
    chatFontCustom: '',
    codeFont: 'default',
    codeFontCustom: '',
    codeLigatures: false,
    wallpaperOpacity: 48,
    wallpaperBlur: 0,
    wallpaperDim: 22,
  };

  /**
   * 规范化宠物编码，确保仅传递 dual-mascot-rig 可识别的合法 roster 编码
   */
  function normalizeMascotSpec(raw) {
    const rig = G.__agDualMascotRig;
    if (rig && typeof rig.normalizeMascotValue === 'function') {
      return rig.normalizeMascotValue(String(raw || 'quad-minis'), 'quad-minis');
    }
    const valid = new Set(['off', 'crab', 'minis', 'quad', 'quad-minis']);
    const s = String(raw || 'quad-minis');
    if (valid.has(s) || /^r:/.test(s)) return s;
    return 'quad-minis';
  }

  /**
   * 读取配置并执行一次性平滑迁移（保留用户已有外观配置，同时升级旧版宠物阵列让小火龙与小鲸鱼登场）
   */
  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw);
      const merged = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
      if (!parsed?.mascotRosterUpgraded) {
        merged.mascot = 'quad-minis';
        merged.mascotRosterUpgraded = true;
        saveConfig(merged);
      } else {
        merged.mascot = normalizeMascotSpec(merged.mascot);
      }
      return merged;
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig(c) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    } catch {
      // 忽略配额限制异常
    }
  }

  let cfg = loadConfig();
  let destroyed = false;
  let auraHandle = null;
  let auraRaf = 0;
  let rippleRaf = 0;
  let waveField = null;
  let glyphField = null;
  let mascotHandle = null;
  let mascotStageRo = null;
  let mascotPosTimer = 0;
  let mascotStreamingState = false;
  let vialHandle = null;
  let vialStats = { fill: 0.24, tokens: 0, turns: 0, chars: 0 };
  let prismRimCtl = null;
  let motionBinding = null;
  let boxSyncObserver = null;
  let boxSyncTimer = 0;
  let boxSyncScheduled = false;
  let smoothCaretCtl = null;
  let currentWallpaperUrl = '';
  let drawerOpen = false;
  let activeTab = 'appearance';
  let stagePreviewTimer = 0;
  let lastMascotActAt = 0;
  let lastTypingAt = 0;
  let ctxMenuCleanup = null;
  let controlUiHandle = null;
  const cleanups = [];
  const animatedNodes = typeof WeakSet === 'function' ? new WeakSet() : null;

  // React Query 客户端与遥测/水晶滑块运行态缓存
  let cachedQueryClient = null;
  let runtimeDataCache = { at: 0, data: null };
  const telemetryState = {
    timer: 0,
    streaming: false,
    streamStartMs: 0,
    firstTokenMs: 0,
    baseChars: 0,
    lastChars: 0,
    lastSampleMs: 0,
    tps: 0,
    latestTps: 0,
    ttftSeconds: 0,
    rounds: 0,
    convKey: '',
    maxTokens: 128000,
    barEl: null,
    cardEl: null,
    cardOpen: false,
    cardPinned: false,
    hoverTimer: 0,
    leaveTimer: 0,
    docClickBound: false,
    docClickHandler: null,
  };
  const effortSliderState = {
    sliderWrap: null,
    trackEl: null,
    canvasEl: null,
    inst: null,
    raf: 0,
    lastMs: 0,
    lastFill: -1,
    lastValNow: '',
    ptrX: -9999,
    ptrY: -9999,
    obs: null,
    cleanup: null,
  };

  // 2D 液态水波环池（用于鼠标移动尾迹、左键水波与发送起飞能量环）
  const waterRings = [];
  let lastWaterMoveTs = 0;
  let lastPointerPos = { x: -9999, y: -9999 };
  let activeContextSelection = '';

  function getActivePalette() {
    return PALETTES[cfg.palette] || PALETTES.obsidian;
  }

  function resolveAccentTone() {
    if (cfg.accentTone && cfg.accentTone !== 'follow') return cfg.accentTone;
    return getActivePalette().defaultTone;
  }

  /**
   * 判断元素在视觉与布局上是否真实可见
   */
  function isVisibleRectEl(el, minW = 80, minH = 24) {
    if (!el || !el.isConnected) return false;
    try {
      const r = el.getBoundingClientRect();
      if (!r || r.width < minW || r.height < minH) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      return r.bottom > 0 && r.top < (G.innerHeight || 1400) && r.right > 0 && r.left < (G.innerWidth || 2200);
    } catch {
      return false;
    }
  }

  /**
   * 探测 ChatGPT 当前是否处于流式生成回复中
   */
  function detectStreaming() {
    try {
      const sels = [
        'button[data-testid="stop-button"]',
        'button[data-testid="input-cancel-button"]',
        'button[aria-label*="停止"]',
        'button[aria-label*="Stop"]',
      ];
      for (const s of sels) {
        for (const b of document.querySelectorAll(s)) {
          if (isVisibleRectEl(b, 14, 14)) return true;
        }
      }
    } catch {
      // 忽略探测异常
    }
    return false;
  }

  /**
   * 估算当前会话文本规模（优先采用当前模型真实 maxTokens，同步驱动右下角液位瓶与底部环形进度）
   */
  function computeConversationContextMetrics() {
    try {
      const bubbles = document.querySelectorAll('[data-user-message-bubble], [data-local-conversation-final-assistant]');
      let chars = 0;
      for (const el of bubbles) {
        chars += (el.textContent || '').length;
      }
      const rt = readChatGptRuntimeData();
      const maxTok = Number(rt?.maxTokens) > 0 ? Number(rt.maxTokens) : (telemetryState.maxTokens || 128000);
      telemetryState.maxTokens = maxTok;
      // 按中英文混合粗略折算 Token（约 2 字符 ≈ 1 token），最低 0.16 保证液位瓶视觉层次
      const tokens = Math.round(chars * 0.52);
      const ratio = tokens / maxTok;
      const fill = Math.min(0.96, Math.max(0.16, 0.16 + ratio * 0.8));
      vialStats = { fill, tokens, maxTokens: maxTok, ratio: Math.min(0.99, Math.max(0, ratio)), turns: bubbles.length, chars };
    } catch {
      vialStats = { fill: 0.22, tokens: 0, maxTokens: 128000, ratio: 0, turns: 0, chars: 0 };
    }
    return vialStats;
  }

  /**
   * 在 <html> 同步原版 Obsidian Prism 根属性（解锁 ultra 动效、主题色、减动效忽略契约）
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
      'data-ag-cs-light-preset',
      'data-ag-cs-accent',
      'data-ag-cs-dark-aura-style',
    ];
    if (!cfg.enabled) {
      for (const k of keys) html.removeAttribute(k);
      return;
    }
    const pal = getActivePalette();
    const map = {
      'data-ag-cs-style': '1',
      'data-ag-cs-ignore-rm': cfg.motionLevel === 'off' ? '0' : '1',
      'data-ag-cs-motion': String(cfg.motionLevel || 'ultra'),
      'data-ag-cs-ambient': String(Math.min(100, Math.max(0, Math.round(Number(cfg.auraIntensity) || 100)))),
      'data-ag-cs-palette': pal.rootPalette,
      'data-ag-cs-light-preset': pal.lightPreset,
      'data-ag-cs-accent': String(cfg.accentTone || 'follow'),
      'data-ag-cs-dark-aura-style': String(cfg.darkAuraStyle || 'neon'),
    };
    for (const [k, v] of Object.entries(map)) {
      if (html.getAttribute(k) !== v) html.setAttribute(k, v);
    }
  }

  /**
   * 打开 IndexedDB 读写自定义本地壁纸（图片/动图/MP4/WebM）
   */
  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (!G.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = G.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
    });
  }

  async function idbGetWallpaper() {
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function idbSaveWallpaper(record) {
    const db = await openMediaDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const req = tx.objectStore(IDB_STORE).put(record, IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || req.error);
    });
  }

  async function idbClearWallpaper() {
    try {
      const db = await openMediaDb();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(IDB_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch {
      // 忽略清理异常
    }
  }

  /**
   * 生成并热刷新全套样式（含控制中心、四宠舞台、液位瓶、玻璃右键菜单、排版字体、明暗六主题）
   */
  function ensureStyle() {
    let styleEl = document.getElementById(IDS.style);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = IDS.style;
      (document.head || document.documentElement).appendChild(styleEl);
    }

    const pal = getActivePalette();
    // 基础控制中心样式 + 所有背景图层 fixed 定位防卡死基线（无论总开关开启还是关闭都必须保持）
    const controlUiCss = `
      #${IDS.wpLayer},
      #${IDS.wpDim},
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.waterCanvas},
      #${IDS.frostVeil} {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        pointer-events: none !important;
      }
      #${IDS.fab} {
        position: fixed !important;
        right: 18px;
        bottom: 16px;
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
        border-color: rgba(255, 255, 255, 0.55) !important;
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
        border-color: rgba(248, 113, 113, 0.65) !important;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.55), 0 0 14px rgba(248, 113, 113, 0.35) !important;
      }
      #${IDS.fab} .op-fab-lbl {
        white-space: nowrap !important;
        line-height: 1 !important;
      }
      #${IDS.drawer} {
        position: fixed !important;
        right: 18px;
        bottom: 62px;
        z-index: 2147483642 !important;
        width: 376px !important;
        max-height: 82vh !important;
        overflow-y: auto !important;
        border-radius: 16px !important;
        padding: 14px 16px !important;
        color: #f1f5f9 !important;
        font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-size: 12.5px !important;
        background: rgba(13, 16, 26, 0.92) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.72), 0 0 28px ${pal.glowA} !important;
        backdrop-filter: blur(24px) saturate(165%) !important;
        display: none;
        transform-origin: bottom right;
      }
      #${IDS.drawer}.op-open { display: block !important; }
      #${IDS.drawer} .op-hdr {
        display: flex; align-items: center; justify-content: space-between;
        margin-bottom: 10px; padding-bottom: 8px;
        border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      #${IDS.drawer} .op-title {
        font-weight: 700; font-size: 13.5px;
        background: linear-gradient(90deg, #fff, ${pal.accent2}, ${pal.accent});
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      }
      #${IDS.drawer} .op-tabs {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;
        margin-bottom: 10px; padding: 3px;
        border-radius: 10px; background: rgba(255,255,255,0.05);
      }
      #${IDS.drawer} .op-tab {
        padding: 5px 4px; border-radius: 7px; border: none;
        background: transparent; color: #94a3b8; font-size: 11.5px; font-weight: 600;
        cursor: pointer; transition: all .15s ease;
      }
      #${IDS.drawer} .op-tab.is-active {
        background: linear-gradient(135deg, ${pal.accent}cc, ${pal.accent2}99);
        color: #fff; box-shadow: 0 2px 10px ${pal.glowA};
      }
      #${IDS.drawer} .op-preset-bar {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 10px;
      }
      #${IDS.drawer} .op-row {
        display: flex; align-items: center; justify-content: space-between;
        margin: 8px 0; gap: 8px;
      }
      #${IDS.drawer} .op-col {
        display: flex; flex-direction: column; gap: 4px; margin: 8px 0;
      }
      #${IDS.drawer} label { color: #cbd5e1; font-size: 12px; }
      #${IDS.drawer} select, #${IDS.drawer} button, #${IDS.drawer} input[type="text"] {
        background: rgba(255,255,255,0.08);
        color: #f8fafc;
        border: 1px solid rgba(255,255,255,0.16);
        border-radius: 8px;
        padding: 4px 8px;
        font-size: 12px;
      }
      #${IDS.drawer} select, #${IDS.drawer} button { cursor: pointer; }
      #${IDS.drawer} select:hover, #${IDS.drawer} button:hover {
        background: rgba(255,255,255,0.15);
      }
      #${IDS.drawer} select option { background: #101420; color: #f8fafc; }
      /* 胶囊切换开关：免疫宿主样式重置 */
      #${IDS.drawer} input[type="checkbox"] {
        appearance: none !important;
        -webkit-appearance: none !important;
        position: relative !important;
        width: 34px !important;
        height: 18px !important;
        border-radius: 999px !important;
        background: rgba(255, 255, 255, 0.16) !important;
        border: 1px solid rgba(255, 255, 255, 0.22) !important;
        cursor: pointer !important;
        flex-shrink: 0 !important;
        transition: background-color .18s ease, border-color .18s ease, box-shadow .18s ease !important;
      }
      #${IDS.drawer} input[type="checkbox"]::after {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 12px;
        height: 12px;
        border-radius: 999px;
        background: #f8fafc;
        box-shadow: 0 1px 3px rgba(0,0,0,0.45);
        transition: transform .18s cubic-bezier(.22,1,.36,1);
      }
      #${IDS.drawer} input[type="checkbox"]:checked {
        background: ${pal.accent} !important;
        border-color: ${pal.accent2} !important;
        box-shadow: 0 0 10px ${pal.glowA} !important;
      }
      #${IDS.drawer} input[type="checkbox"]:checked::after {
        transform: translateX(16px);
      }
      #${IDS.drawer} input[type="range"] {
        width: 100%; accent-color: ${pal.accent}; cursor: pointer;
      }
      #${IDS.drawer} .op-btn-row {
        display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;
      }
      #${IDS.drawer} .op-btn-primary {
        flex: 1;
        background: linear-gradient(135deg, ${pal.accent}, ${pal.accent2}) !important;
        border: none !important; font-weight: 600; color: #fff !important;
      }
      #${IDS.drawer} .op-val { color: ${pal.accent2}; font-variant-numeric: tabular-nums; }
      #${IDS.drawer} .op-hint {
        margin-top: 8px; padding: 6px 8px; border-radius: 8px;
        background: rgba(255,255,255,0.05); color: #94a3b8; font-size: 11px; line-height: 1.45;
      }
      /* 宠物工坊 5 槽位动态像素选角舞台卡片 */
      #${IDS.drawer} .op-cast-grid {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 6px 0 8px;
      }
      #${IDS.drawer} .op-cast-slot {
        display: flex; flex-direction: column; align-items: center; gap: 3px;
        padding: 6px 2px; border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.12);
        background: rgba(255,255,255,0.04);
        cursor: pointer; transition: all .18s ease;
      }
      #${IDS.drawer} .op-cast-slot:hover {
        border-color: rgba(255,255,255,0.28); transform: translateY(-1px);
      }
      #${IDS.drawer} .op-cast-slot.is-on {
        border-color: ${pal.accent2};
        background: radial-gradient(circle at 50% 35%, ${pal.glowA}, rgba(255,255,255,0.06));
        box-shadow: 0 0 12px ${pal.glowA};
      }
      #${IDS.drawer} .op-cast-cv {
        width: 48px; height: 40px; image-rendering: pixelated; display: block;
      }
      #${IDS.drawer} .op-cast-lbl {
        font-size: 10px; color: #cbd5e1; text-align: center; white-space: nowrap;
      }
    `;

    // 当皮肤总开关关闭时，显式隐藏全部背景画布/宠物/液位瓶且保持 pointer-events: none，防止 canvas 掉回普通流顶偏 #root
    if (!cfg.enabled) {
      styleEl.textContent = `${controlUiCss}
      #${IDS.wpLayer},
      #${IDS.wpDim},
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.waterCanvas},
      #${IDS.frostVeil},
      #${IDS.mascotStage},
      #${IDS.vialWrap} {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      `;
      return;
    }

    const glassA = Math.min(0.94, Math.max(0.22, (Number(cfg.glassOpacity) || 62) / 100));
    const glassPanelA = Math.min(0.95, glassA + 0.08);
    const glassBlur = Math.min(36, Math.max(0, Number(cfg.glassBlur) || 18));
    const bgFrostBlur = Math.min(24, Math.max(0, Number(cfg.bgFrostBlur ?? 4)));
    const wpOpacity = Math.min(1, Math.max(0, (Number(cfg.wallpaperOpacity) || 48) / 100));
    const wpBlur = Math.min(24, Math.max(0, Number(cfg.wallpaperBlur) || 0));
    const wpDim = Math.min(0.85, Math.max(0, (Number(cfg.wallpaperDim ?? 22)) / 100));
    const auraAlpha = Math.min(1, Math.max(0, (Number(cfg.auraIntensity) || 100) / 100));
    const rigCss = G.__agDualMascotRig?.HABITAT_LIGHT_CSS || '';

    const rCard = cfg.cornerStyle === 'sharp' ? 8 : cfg.cornerStyle === 'soft' ? 24 : 16;
    const rComp = cfg.cornerStyle === 'sharp' ? 12 : cfg.cornerStyle === 'soft' ? 28 : 22;
    const borderCol = pal.isDark
      ? `rgba(255, 255, 255, ${cfg.prismRimEnabled ? '0.07' : '0.12'})`
      : `rgba(15, 23, 42, ${cfg.prismRimEnabled ? '0.08' : '0.14'})`;

    const resolvedChatFont =
      cfg.chatFont === 'custom' && String(cfg.chatFontCustom || '').trim()
        ? cfg.chatFontCustom.trim()
        : CHAT_FONT_MAP[cfg.chatFont] || '';
    const resolvedCodeFont =
      cfg.codeFont === 'custom' && String(cfg.codeFontCustom || '').trim()
        ? cfg.codeFontCustom.trim()
        : CODE_FONT_MAP[cfg.codeFont] || '';

    const fontCss = `
      ${resolvedChatFont ? `main, [data-local-conversation-final-assistant], [data-user-message-bubble], .ProseMirror { font-family: ${resolvedChatFont} !important; }` : ''}
      ${resolvedCodeFont ? `pre, code, kbd, samp { font-family: ${resolvedCodeFont} !important; }` : ''}
      ${cfg.codeLigatures ? `pre, code { font-variant-ligatures: contextual common-ligatures !important; font-feature-settings: "liga" 1, "calt" 1 !important; }` : ''}
    `;

    const sidebarCss = cfg.sidebarRestyle
      ? `
        .app-shell-left-panel,
        nav[aria-label] {
          background: rgba(${pal.surfaceRgb}, ${Math.min(0.92, glassA + 0.04).toFixed(2)}) !important;
          backdrop-filter: blur(var(--op-glass-blur)) saturate(150%) !important;
          -webkit-backdrop-filter: blur(var(--op-glass-blur)) saturate(150%) !important;
          border-right: 1px solid ${pal.isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.09)'} !important;
          box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.05), 8px 0 28px rgba(0, 0, 0, 0.22) !important;
        }
        ${cfg.sidebarCompact ? `
          .app-shell-left-panel a,
          .app-shell-left-panel button {
            min-height: 26px !important;
            padding-block: 3px !important;
            font-size: 12.5px !important;
          }
        ` : ''}
      `
      : '';

    const rimCss = cfg.prismRimEnabled
      ? `
        @property --op-rim-angle {
          syntax: '<angle>';
          initial-value: 0deg;
          inherits: false;
        }
        @keyframes opPrismSpin {
          from { --op-rim-angle: 0deg; }
          to   { --op-rim-angle: 360deg; }
        }
        [class*="ComposerSurface"],
        form[data-type="unified-composer"] > div {
          position: relative;
        }
        [class*="ComposerSurface"]::before,
        form[data-type="unified-composer"] > div::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 1.5px;
          background: conic-gradient(
            from var(--op-rim-angle),
            rgba(255,255,255,0.28) 0deg,
            ${pal.accent} 90deg,
            ${pal.accent2} 180deg,
            ${pal.accent3} 270deg,
            rgba(255,255,255,0.28) 360deg
          );
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          pointer-events: none;
          opacity: 0.78;
          animation: opPrismSpin 7s linear infinite;
          transition: opacity 0.25s ease;
          z-index: 4;
        }
        [class*="ComposerSurface"]:focus-within::before,
        form[data-type="unified-composer"] > div:focus-within::before {
          opacity: 1;
        }
      `
      : '';

    const streamFadeCss = cfg.streamFadeEnabled
      ? `
        @keyframes opStreamChunkIn {
          from { opacity: 0.38; transform: translateY(3px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        [data-local-conversation-final-assistant] :is(p, li, pre) {
          animation: opStreamChunkIn .24s cubic-bezier(.22,1,.36,1) both;
        }
      `
      : '';

    styleEl.textContent = `
      ${rimCss}
      ${rigCss}
      ${streamFadeCss}

      :root,
      :root[data-codex-window-type="electron"] {
        color-scheme: ${pal.isDark ? 'dark' : 'light'} !important;
        --op-accent: ${pal.accent};
        --op-accent-2: ${pal.accent2};
        --op-accent-3: ${pal.accent3};
        --op-glass-bg: rgba(${pal.surfaceRgb}, ${glassA.toFixed(2)});
        --op-glass-panel: rgba(${pal.panelRgb}, ${glassPanelA.toFixed(2)});
        --op-glass-blur: ${glassBlur}px;
        --op-bg-frost: ${bgFrostBlur}px;
        --color-background-surface: transparent !important;
        --color-background-surface-under: transparent !important;
        --color-token-main-surface-primary: transparent !important;
        --color-background-panel: var(--op-glass-panel) !important;
        --color-background-elevated: rgba(${pal.panelRgb}, ${Math.min(0.95, glassPanelA + 0.06).toFixed(2)}) !important;
        --main-surface-primary: transparent !important;
        --sidebar-surface-primary: rgba(${pal.surfaceRgb}, ${Math.min(0.92, glassA + 0.06).toFixed(2)}) !important;
      }

      /* 底层壁纸、极光、字符波场、液态水波光环与背景毛玻璃纱 */
      #${IDS.wpLayer},
      #${IDS.wpDim},
      #${IDS.auraCanvas},
      #${IDS.rippleCanvas},
      #${IDS.waterCanvas},
      #${IDS.frostVeil} {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        pointer-events: none !important;
      }
      #${IDS.wpLayer} {
        z-index: 0 !important;
        overflow: hidden;
        opacity: ${wpOpacity};
        filter: blur(${wpBlur}px);
        transform: scale(${wpBlur > 0 ? 1.03 : 1});
        transition: opacity .2s ease;
      }
      #${IDS.wpLayer} img,
      #${IDS.wpLayer} video {
        width: 100%; height: 100%; object-fit: cover; display: block;
      }
      #${IDS.wpDim} {
        z-index: 0 !important;
        background: rgba(${pal.isDark ? '4, 6, 12' : '255, 255, 255'}, ${wpDim}) !important;
      }
      #${IDS.auraCanvas} {
        z-index: 1 !important;
        opacity: ${auraAlpha};
        background:
          radial-gradient(65% 52% at 52% 96%, ${pal.glowA} 0%, transparent 70%),
          radial-gradient(48% 42% at 22% 16%, ${pal.glowB} 0%, transparent 72%),
          radial-gradient(42% 38% at 86% 24%, ${pal.glowC} 0%, transparent 72%);
      }
      #${IDS.rippleCanvas} { z-index: 2 !important; }
      #${IDS.waterCanvas}  { z-index: 3 !important; }
      #${IDS.frostVeil} {
        z-index: 4 !important;
        backdrop-filter: blur(var(--op-bg-frost)) saturate(128%) !important;
        -webkit-backdrop-filter: blur(var(--op-bg-frost)) saturate(128%) !important;
        background: radial-gradient(
          70% 60% at 50% 45%,
          rgba(${pal.surfaceRgb}, 0.04) 0%,
          rgba(${pal.isDark ? '6, 8, 14' : '236, 241, 250'}, ${pal.isDark ? 0.34 : 0.18}) 100%
        ) !important;
      }

      /* 宿主大背景全透明以透出极光水波与壁纸 */
      html, body {
        background-color: ${pal.pageBg} !important;
        color: ${pal.textColor};
        scroll-behavior: ${cfg.scrollBottomMotion === 'smooth' ? 'smooth' : 'auto'};
      }
      #root {
        position: relative !important;
        z-index: 5 !important;
        background: transparent !important;
      }
      .bg-surface,
      .main-surface,
      .browser-main-surface,
      [data-app-shell-main-surface="default"],
      main,
      [role="main"],
      [data-testid="conversation-turns"] {
        background-color: transparent !important;
        background-image: none !important;
      }

      ${sidebarCss}
      ${fontCss}

      /* 全界面毛玻璃卡片与圆角 */
      [class*="ComposerSurface"],
      form[data-type="unified-composer"] > div,
      [data-user-message-bubble],
      [data-codex-approval-surface],
      [data-local-conversation-final-assistant],
      pre,
      [role="dialog"]:not(#${IDS.drawer}),
      [role="menu"] {
        background: var(--op-glass-panel) !important;
        backdrop-filter: blur(var(--op-glass-blur)) saturate(155%) !important;
        -webkit-backdrop-filter: blur(var(--op-glass-blur)) saturate(155%) !important;
        border: 1px solid ${borderCol} !important;
        box-shadow: 0 10px 30px rgba(0, 0, 0, ${pal.isDark ? '0.34' : '0.11'}), inset 0 1px 0 rgba(255, 255, 255, ${pal.isDark ? '0.08' : '0.45'}) !important;
        transition: border-color .18s ease, box-shadow .22s ease, background-color .18s ease !important;
      }
      /* 彻底消除输入框内部按钮行的实体灰色横条，保持真毛玻璃透亮 */
      [class*="ComposerSurface"],
      [class*="ComposerLayoutRoot"],
      form[data-type="unified-composer"] {
        --composer-layout-surface-background: transparent !important;
      }
      [class*="ComposerSurface"] [class*="bg-(--composer-layout-surface-background)"],
      [class*="ComposerLayoutRoot"] [class*="bg-(--composer-layout-surface-background)"],
      [class*="ComposerLayoutFooter"] [class*="bg-(--composer-layout-surface-background)"] {
        background: transparent !important;
        background-color: transparent !important;
      }
      /* 适配 ChatGPT Work 右侧「输出 / 来源」等次级浮层面板，清除实底灰卡 */
      .bg-surface-elevated-secondary:not(#${IDS.drawer}):not(#${IDS.telemetryCard}):not(#${IDS.ctxMenu}) {
        background: var(--op-glass-panel) !important;
        background-color: var(--op-glass-panel) !important;
        backdrop-filter: blur(var(--op-glass-blur)) saturate(145%) !important;
        -webkit-backdrop-filter: blur(var(--op-glass-blur)) saturate(145%) !important;
        border-color: ${borderCol} !important;
      }
      [class*="ComposerSurface"],
      [data-user-message-bubble] {
        border-radius: ${rComp}px !important;
      }
      [data-local-conversation-final-assistant] {
        border-radius: ${rCard}px !important;
        padding: 14px 18px !important;
        margin-block: 6px !important;
      }
      pre {
        border-radius: ${Math.max(6, rCard - 4)}px !important;
      }

      /* prism-rim-canvas 300Hz 鼠标靠近闪光挂载容器 */
      [data-ag-cs-prism-box="1"] { position: relative !important; }
      [data-ag-cs-prism-box="1"] > .ag-cs-prism-rim-cv {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        box-sizing: border-box !important;
        border-radius: inherit !important;
        pointer-events: none !important;
        z-index: 7 !important;
        opacity: 1 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        transition: opacity .22s ease !important;
      }

      /* 1:1 交互式四宠+迷你蟹群舞台（含 11 种栖息地环境道具） */
      #${IDS.mascotStage}.ag-cs-crab.ag-cs-dual-stage,
      .ag-cs-crab.ag-cs-dual-stage {
        position: fixed !important;
        z-index: 9990 !important;
        height: 84px !important;
        pointer-events: none !important;
        user-select: none !important;
        overflow: visible !important;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor {
        position: absolute !important;
        inset: auto auto 0 0 !important;
        width: 96px !important;
        height: 84px !important;
        pointer-events: auto !important;
        cursor: grab !important;
        touch-action: none !important;
        transition: transform .22s cubic-bezier(.22,1,.36,1);
        outline: 0 !important;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor:focus,
      #${IDS.mascotStage} .ag-v2-mascot-actor:focus-visible {
        outline: none !important; box-shadow: none !important;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor::after {
        content: ""; position: absolute; left: 50%; bottom: 5px; width: 44px; height: 8px;
        transform: translateX(-50%); border-radius: 999px;
        background: radial-gradient(50% 50% at 50% 50%, #0000007A, #0000002E 58%, #0000);
        pointer-events: none; z-index: 0;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor:active,
      #${IDS.mascotStage} .ag-v2-mascot-actor[data-direct="1"] {
        transition: none !important; will-change: transform;
      }
      #${IDS.mascotStage} .ag-v2-mascot-actor[data-dragging="1"],
      #${IDS.mascotStage} .ag-v2-mascot-actor:active {
        cursor: grabbing !important;
      }
      #${IDS.mascotStage} .ag-v2-mascot-canvas {
        position: relative !important; z-index: 1 !important;
        width: 96px !important; height: 84px !important;
        display: block !important; image-rendering: pixelated !important; pointer-events: none !important;
      }
      #${IDS.mascotStage} .ag-v2-mini-pile {
        position: absolute !important; left: 12px !important; bottom: 1px !important;
        height: 32px !important; display: none; align-items: flex-end !important;
        pointer-events: none !important; z-index: 20 !important;
      }
      #${IDS.mascotStage} .ag-v2-mini-crab-canvas {
        position: absolute !important; inset: auto auto 0 0 !important;
        width: 40px !important; height: 32px !important;
        image-rendering: pixelated !important; pointer-events: auto !important;
        cursor: grab !important; transition: transform .1s linear;
      }
      #${IDS.mascotStage} .ag-v2-mini-crab-canvas[data-direct="1"],
      #${IDS.mascotStage} .ag-v2-mini-crab-canvas:active {
        transition: none !important; will-change: transform; cursor: grabbing !important;
      }

      /* 右下角 GPU 物理液体上下文容量瓶挂件 */
      #${IDS.vialWrap} {
        position: fixed !important;
        right: 14px !important;
        bottom: 66px !important;
        z-index: 2147482990 !important;
        width: 50px !important;
        height: 114px !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        border-radius: 16px !important;
        background: rgba(${pal.panelRgb}, 0.42) !important;
        border: 1px solid rgba(255, 255, 255, 0.14) !important;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35), 0 0 18px ${pal.glowA} !important;
        backdrop-filter: blur(12px) !important;
        cursor: pointer !important;
        transition: transform .18s ease, box-shadow .18s ease !important;
      }
      #${IDS.vialWrap}:hover {
        transform: translateY(-2px) scale(1.04) !important;
        box-shadow: 0 14px 30px rgba(0, 0, 0, 0.48), 0 0 24px ${pal.glowB} !important;
      }
      #${IDS.vialCanvas} {
        width: 48px !important;
        height: 110px !important;
        display: block !important;
        pointer-events: none !important;
      }
      #${IDS.vialTip} {
        position: absolute;
        right: 58px;
        bottom: 12px;
        padding: 5px 9px;
        border-radius: 9px;
        white-space: nowrap;
        font-size: 11px;
        color: #f8fafc;
        background: rgba(13, 16, 26, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
        opacity: 0;
        pointer-events: none;
        transition: opacity .16s ease;
      }
      #${IDS.vialWrap}:hover #${IDS.vialTip} { opacity: 1; }

      /* 黑曜石毛玻璃自定义右键菜单 */
      #${IDS.ctxMenu} {
        position: fixed !important;
        z-index: 2147483005 !important;
        min-width: 196px !important;
        padding: 6px !important;
        border-radius: 12px !important;
        background: rgba(14, 17, 27, 0.94) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.65), 0 0 22px ${pal.glowA} !important;
        backdrop-filter: blur(22px) saturate(160%) !important;
        color: #f1f5f9 !important;
        font-family: system-ui, -apple-system, "Segoe UI", sans-serif !important;
        font-size: 12.5px !important;
        display: none;
      }
      #${IDS.ctxMenu}.op-open { display: block !important; }
      #${IDS.ctxMenu} .op-ctx-item {
        display: flex; align-items: center; justify-content: space-between;
        width: 100%; padding: 6px 10px; border-radius: 8px;
        border: none; background: transparent; color: #e2e8f0;
        font-size: 12.5px; text-align: left; cursor: pointer;
        transition: background-color .12s ease, color .12s ease;
      }
      #${IDS.ctxMenu} .op-ctx-item:hover {
        background: linear-gradient(90deg, ${pal.accent}44, ${pal.accent2}33);
        color: #fff;
      }
      #${IDS.ctxMenu} .op-ctx-sep {
        height: 1px; margin: 4px 6px; background: rgba(255,255,255,0.1);
      }

      /* 输入框底部实时遥测状态条与毛玻璃详情卡（对齐 Antigravity Prism Telemetry） */
      #${IDS.telemetryBar} {
        position: relative !important;
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
        height: 24px !important;
        margin: 2px 12px 6px !important;
        padding: 0 2px !important;
        font-family: Inter, system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-size: 11px !important;
        line-height: 16px !important;
        font-variant-numeric: tabular-nums !important;
        color: ${pal.isDark ? 'rgba(218, 226, 240, 0.84)' : 'rgba(30, 41, 59, 0.86)'} !important;
        user-select: none !important;
        z-index: 25 !important;
      }
      #${IDS.telemetryBar} .op-tel-left {
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
        min-width: 0 !important;
        flex-shrink: 1 !important;
      }
      #${IDS.telemetryBar} .op-tel-model-btn {
        display: inline-flex !important;
        align-items: center !important;
        gap: 5px !important;
        height: 21px !important;
        padding: 0 7px !important;
        border-radius: 999px !important;
        border: 1px solid ${pal.isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)'} !important;
        background: ${pal.isDark ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.045)'} !important;
        color: ${pal.isDark ? '#e2e8f0' : '#0f172a'} !important;
        font: inherit !important;
        font-size: 11px !important;
        font-weight: 500 !important;
        cursor: pointer !important;
        white-space: nowrap !important;
        max-width: 240px !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        transition: background .15s ease, border-color .15s ease !important;
      }
      #${IDS.telemetryBar} .op-tel-model-btn:hover {
        background: ${pal.isDark ? 'rgba(255,255,255,0.095)' : 'rgba(15,23,42,0.08)'} !important;
        border-color: ${pal.accent}88 !important;
      }
      #${IDS.telemetryBar} .op-tel-chips {
        display: inline-flex !important;
        align-items: center !important;
        gap: 0 !important;
        flex-shrink: 0 !important;
      }
      #${IDS.telemetryBar} .op-tel-chip {
        position: relative !important;
        display: inline-flex !important;
        align-items: center !important;
        gap: 4px !important;
        height: 22px !important;
        padding: 0 6px !important;
        border-radius: 6px !important;
        border: none !important;
        background: transparent !important;
        color: ${pal.isDark ? 'rgba(218, 226, 240, 0.85)' : '#1e293b'} !important;
        font: inherit !important;
        font-size: 11px !important;
        cursor: pointer !important;
        white-space: nowrap !important;
        transition: background .15s ease, color .15s ease !important;
      }
      #${IDS.telemetryBar} .op-tel-chip + .op-tel-chip {
        margin-left: 8px !important;
      }
      #${IDS.telemetryBar} .op-tel-chip:hover,
      #${IDS.telemetryBar} .op-tel-chip[aria-expanded="true"] {
        background: ${pal.isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)'} !important;
        color: ${pal.isDark ? '#ffffff' : '#020617'} !important;
      }
      #${IDS.telemetryBar} .op-tel-chip + .op-tel-chip::before {
        content: "·";
        position: absolute;
        left: -5px;
        top: 50%;
        transform: translateY(-50%);
        opacity: 0.34;
        pointer-events: none;
      }
      #${IDS.telemetryBar} .op-tel-chip strong {
        font-weight: 600 !important;
        color: ${pal.isDark ? '#f8fafc' : '#0f172a'} !important;
      }
      #${IDS.telemetryBar} .op-tel-chip .op-tel-dim {
        opacity: 0.62 !important;
        font-size: 10.5px !important;
      }
      #${IDS.telemetryBar} .op-tel-chip[data-warn="1"] strong { color: #f59e0b !important; }
      #${IDS.telemetryBar} .op-tel-chip[data-warn="2"] strong { color: #f87171 !important; }
      #${IDS.telemetryBar}[data-narrow="1"] .op-tel-chip[data-card="week"] { display: none !important; }
      #${IDS.telemetryBar}[data-compact="1"] .op-tel-chip[data-card="speed"] { display: none !important; }
      #${IDS.telemetryBar} .op-tel-ring {
        position: relative !important;
        display: inline-block !important;
        width: 11px !important;
        height: 11px !important;
        border-radius: 50% !important;
        background: conic-gradient(${pal.accent2} var(--op-used-angle, 24deg), rgba(148,163,184,0.28) 0) !important;
        flex-shrink: 0 !important;
        box-shadow: 0 0 8px ${pal.accent2}44 !important;
      }
      #${IDS.telemetryBar} .op-tel-ring::after {
        content: "";
        position: absolute;
        inset: 2.3px;
        border-radius: 50%;
        background: ${pal.isDark ? '#141720' : '#f8fafc'};
      }
      #${IDS.telemetryCard} {
        position: fixed !important;
        right: 18px;
        bottom: 84px;
        width: min(304px, calc(100vw - 28px)) !important;
        padding: 12px 13px !important;
        border-radius: 12px !important;
        border: 1px solid ${pal.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)'} !important;
        background: ${pal.isDark ? `rgba(${pal.panelRgb}, 0.96)` : 'rgba(255,255,255,0.96)'} !important;
        color: ${pal.isDark ? '#eef1f7' : '#0f172a'} !important;
        font-family: Inter, system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", sans-serif !important;
        font-variant-numeric: tabular-nums !important;
        box-shadow: 0 18px 42px rgba(0,0,0,0.48), 0 0 22px ${pal.glowA} !important;
        backdrop-filter: blur(22px) saturate(160%) !important;
        z-index: 2147483020 !important;
      }
      #${IDS.telemetryCard}[hidden] { display: none !important; }
      #${IDS.telemetryCard} .op-tel-head {
        display: flex; align-items: center; justify-content: space-between;
        font-size: 11px; font-weight: 600; opacity: 0.78; margin-bottom: 6px;
      }
      #${IDS.telemetryCard} .op-tel-summary {
        display: block; font-size: 13px; font-weight: 600; margin-bottom: 2px;
      }
      #${IDS.telemetryCard} .op-tel-tokens {
        margin: 0 0 8px; font-size: 11px; opacity: 0.72;
      }
      #${IDS.telemetryCard} .op-tel-track {
        height: 5px; border-radius: 999px; background: rgba(148,163,184,0.22); overflow: hidden; margin-bottom: 10px;
      }
      #${IDS.telemetryCard} .op-tel-track > i {
        display: block; height: 100%; border-radius: 999px;
        background: linear-gradient(90deg, ${pal.accent}, ${pal.accent2});
      }
      #${IDS.telemetryCard} .op-tel-dl {
        display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; margin: 6px 0 8px; font-size: 11px;
      }
      #${IDS.telemetryCard} .op-tel-dl dt { opacity: 0.62; }
      #${IDS.telemetryCard} .op-tel-dl dd { margin: 0; text-align: right; font-weight: 500; }
      #${IDS.telemetryCard} .op-tel-dl dd[data-warn="1"] { color: #f59e0b; }
      #${IDS.telemetryCard} .op-tel-dl dd[data-warn="2"] { color: #f87171; }
      #${IDS.telemetryCard} .op-tel-foot {
        margin: 4px 0 0; font-size: 10px; opacity: 0.56;
      }

      /* 模型菜单原生推理滑块「写实水晶裂纹棱镜」光学覆层 */
      [data-model-picker-power-slider].op-effort-skinned [class*="Root-"] {
        border-radius: 999px !important;
        box-shadow: 0 0 18px ${pal.accent}52, 0 0 0 1px rgba(255,255,255,0.10) !important;
        transition: box-shadow .18s ease !important;
      }
      [data-model-picker-power-slider].op-effort-skinned [class*="Root-"]:hover {
        box-shadow: 0 0 22px ${pal.accent2}66, 0 0 0 1px rgba(255,255,255,0.18) !important;
      }
      [data-model-picker-power-slider].op-effort-skinned [class*="Track-"] {
        position: relative !important;
        overflow: hidden !important;
        height: 28px !important;
        border-radius: 999px !important;
        background: rgba(15, 18, 28, 0.90) !important;
        box-shadow: inset 0 1px 3px rgba(0,0,0,0.45) !important;
      }
      [data-model-picker-power-slider].op-effort-skinned [class*="Range-"] {
        background: transparent !important;
        opacity: 0 !important;
      }
      [data-model-picker-power-slider].op-effort-skinned [class*="TickRail-"] {
        position: relative !important;
        z-index: 2 !important;
        pointer-events: none !important;
      }
      [data-model-picker-power-slider].op-effort-skinned [class*="ThumbRail-"] {
        z-index: 3 !important;
      }
      [data-model-picker-power-slider].op-effort-skinned [class*="Thumb-"] {
        width: 24px !important;
        height: 24px !important;
        border-radius: 50% !important;
        background: radial-gradient(circle at 35% 30%, #4b5563, #1e2433 72%) !important;
        border: 1px solid rgba(255,255,255,0.34) !important;
        box-shadow: 0 2px 10px rgba(0,0,0,0.62), inset 0 1px 1.5px rgba(255,255,255,0.28) !important;
      }
      .op-effort-crystal-cv {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        border-radius: 999px !important;
        pointer-events: none !important;
        z-index: 1 !important;
      }
      .op-effort-menu-lbl {
        display: inline-flex !important;
        align-items: center !important;
        height: 100% !important;
        font-size: 11.5px !important;
        font-weight: 600 !important;
        color: ${pal.isDark ? '#e2e8f0' : '#0f172a'} !important;
        opacity: 0.88 !important;
        margin-right: auto !important;
        padding-left: 6px !important;
        pointer-events: none !important;
        white-space: nowrap !important;
      }

      ${controlUiCss}
    `;
  }

  /**
   * 同步底层壁纸与壁纸压暗遮罩层
   */
  async function syncWallpaperLayer() {
    let layer = document.getElementById(IDS.wpLayer);
    let dim = document.getElementById(IDS.wpDim);
    if (!layer) {
      layer = document.createElement('div');
      layer.id = IDS.wpLayer;
      document.body.prepend(layer);
    }
    if (!dim) {
      dim = document.createElement('div');
      dim.id = IDS.wpDim;
      layer.after ? layer.after(dim) : document.body.prepend(dim);
    }
    if (!cfg.enabled) {
      layer.style.display = 'none';
      dim.style.display = 'none';
      return;
    }
    layer.style.display = 'block';

    const rec = await idbGetWallpaper();
    if (!rec || !rec.blob) {
      if (currentWallpaperUrl) {
        try { URL.revokeObjectURL(currentWallpaperUrl); } catch {}
        currentWallpaperUrl = '';
      }
      layer.innerHTML = '';
      dim.style.display = 'none';
      return;
    }

    dim.style.display = 'block';
    if (currentWallpaperUrl) {
      try { URL.revokeObjectURL(currentWallpaperUrl); } catch {}
    }

    const mime = String(rec.mime || rec.blob.type || '');
    const isVideo = mime.startsWith('video/');
    let srcUrl = rec.dataUrl || '';
    if (!srcUrl) {
      srcUrl = URL.createObjectURL(rec.blob);
      currentWallpaperUrl = srcUrl;
    }

    layer.innerHTML = '';
    if (isVideo) {
      const vid = document.createElement('video');
      vid.src = srcUrl;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      layer.appendChild(vid);
      vid.play?.().catch(() => {});
    } else {
      const img = document.createElement('img');
      img.src = srcUrl;
      img.onerror = () => {
        if (!rec.dataUrl && rec.blob) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') img.src = reader.result;
          };
          reader.readAsDataURL(rec.blob);
        }
      };
      layer.appendChild(img);
    }
  }

  /**
   * 挂载背景毛玻璃纱层
   */
  function syncFrostVeil() {
    let veil = document.getElementById(IDS.frostVeil);
    if (!cfg.enabled) {
      veil?.remove?.();
      return;
    }
    if (!veil) {
      veil = document.createElement('div');
      veil.id = IDS.frostVeil;
      veil.setAttribute('aria-hidden', 'true');
      const rootEl = document.getElementById('root');
      if (rootEl && rootEl.parentNode === document.body) {
        document.body.insertBefore(veil, rootEl);
      } else {
        document.body.appendChild(veil);
      }
    }
  }

  /**
   * 挂载霓虹地平线极光画布（同时负责驱动物理液位瓶的连续动画步进，节省额外 RAF 开销）
   */
  function mountAuraAndVialLoop() {
    let canvas = document.getElementById(IDS.auraCanvas);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = IDS.auraCanvas;
      document.body.prepend(canvas);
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
        auraHandle = rc.mountBrandHorizonGlow(canvas, { dark: getActivePalette().isDark });
      } catch {
        try {
          auraHandle = rc.mountBrandHorizonGlow(canvas, { dark: getActivePalette().isDark, prefer2D: true });
        } catch {
          auraHandle = null;
        }
      }
    }

    syncSize();
    const onResize = () => syncSize();
    G.addEventListener('resize', onResize);
    cleanups.push(() => G.removeEventListener('resize', onResize));

    let lastVialTs = performance.now();
    const drawLoop = (now) => {
      if (destroyed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastVialTs) / 1000));
      lastVialTs = now;

      if (cfg.enabled && !document.hidden) {
        const pal = getActivePalette();
        const amp = Math.min(1, Math.max(0, (Number(cfg.auraIntensity) || 100) / 100));
        const auraMul = cfg.darkAura === 'subtle' ? 0.55 : cfg.darkAura === 'balanced' ? 0.78 : 1.0;

        if (auraHandle && typeof auraHandle.draw === 'function' && amp > 0.01 && cfg.motionLevel !== 'off') {
          const isStr = mascotStreamingState;
          try {
            auraHandle.draw(now, {
              dark: pal.isDark,
              strength: (isStr ? 1 : 0.94) * auraMul,
              reach: isStr ? 0.86 : 0.72,
              prism: cfg.darkAuraStyle === 'prism' ? 0.98 : isStr ? 1.0 : 0.88,
              surge: isStr ? 0.42 : 0.16,
              speed: (isStr ? 1.75 : 1.0) * (cfg.motionLevel === 'subtle' ? 0.5 : 1),
              continuous: true,
              spectrum: cfg.darkAuraStyle === 'prism' ? 'prism' : pal.spectrum,
              ambientIntensity: amp * auraMul,
            });
          } catch {
            // 忽略单帧渲染错误
          }
        }

        // 同步步进右下角 GPU 物理液体瓶（有动效或未静止时运行）
        if (cfg.vialEnabled && vialHandle && typeof vialHandle.step === 'function') {
          try {
            if (!vialHandle.isSettled?.() || mascotStreamingState) {
              vialHandle.step(dtSec);
            }
          } catch {}
        }
      }
      auraRaf = requestAnimationFrame(drawLoop);
    };
    auraRaf = requestAnimationFrame(drawLoop);
  }

  /**
   * 挂载右下角 GPU 物理液体上下文瓶（vial-core.js）
   */
  function syncVialWidget() {
    try { vialHandle?.dispose?.(); } catch {}
    vialHandle = null;
    document.getElementById(IDS.vialWrap)?.remove?.();

    if (!cfg.enabled || !cfg.vialEnabled) return;
    const vc = G.__agVialCore;
    if (!vc || typeof vc.mountPhysicalWaterVial !== 'function') return;

    const wrap = document.createElement('div');
    wrap.id = IDS.vialWrap;
    wrap.title = '点击摇晃物理液位瓶 / 查看对话文本容量';

    const cv = document.createElement('canvas');
    cv.id = IDS.vialCanvas;
    wrap.appendChild(cv);

    const tip = document.createElement('div');
    tip.id = IDS.vialTip;
    tip.textContent = '上下文容器准备中…';
    wrap.appendChild(tip);

    document.body.appendChild(wrap);

    const refreshTip = () => {
      const m = computeConversationContextMetrics();
      const kStr = m.tokens >= 1000 ? `${(m.tokens / 1000).toFixed(1)}K` : String(m.tokens);
      tip.textContent = `当前对话约 ${kStr} / 128K tok · ${m.turns} 条消息 · 点击摇晃`;
    };
    refreshTip();

    const onClick = (e) => {
      e.stopPropagation();
      refreshTip();
      try {
        vialHandle?.impulse?.(2.2);
        vialHandle?.spawnDroplet?.();
        vialHandle?.wake?.();
      } catch {}
    };
    wrap.addEventListener('click', onClick);
    wrap.addEventListener('pointerenter', refreshTip);
    cleanups.push(() => {
      wrap.removeEventListener('click', onClick);
      wrap.removeEventListener('pointerenter', refreshTip);
    });

    try {
      vialHandle = vc.mountPhysicalWaterVial(cv, {
        fill: vialStats.fill,
        maxTokens: 128000,
        reduceMotion: cfg.motionLevel === 'off',
        getState: () => {
          const pal = getActivePalette();
          return {
            isDark: pal.isDark,
            lightPreset: pal.lightPreset,
            accentTone: resolveAccentTone(),
            camp: 'gemini',
            fill: vialStats.fill,
            maxTokens: 128000,
            critical: vialStats.fill >= 0.85,
            hoveredSlice: -1,
            streaming: mascotStreamingState,
            ratios: [0.08, Math.min(0.65, vialStats.fill * 0.72), 0.12],
          };
        },
      });
      vialHandle?.step?.(0.016);
    } catch {
      vialHandle = null;
    }
  }

  /**
   * 向 2D 液态水波光环层注入滑过/点击/发送爆发波纹
   */
  function emitWaterRings(x, y, mode = 'move') {
    if (!cfg.enabled || !cfg.waterRingEnabled || cfg.motionLevel === 'off') return;
    const pal = getActivePalette();
    if (mode === 'liftoff') {
      for (let i = 0; i < 4; i++) {
        waterRings.push({
          x, y,
          r: 12 + i * 10,
          maxR: 340 - i * 35,
          speed: 0.12 - i * 0.012,
          alpha: 0.62 - i * 0.1,
          lineWidth: 2.6 - i * 0.35,
          color: pal.rippleColors[i % pal.rippleColors.length],
        });
      }
      return;
    }
    if (mode === 'click') {
      for (let i = 0; i < 3; i++) {
        waterRings.push({
          x, y,
          r: 6 + i * 6,
          maxR: 210 - i * 26,
          speed: 0.105 - i * 0.014,
          alpha: 0.56 - i * 0.12,
          lineWidth: 2.2 - i * 0.35,
          color: pal.rippleColors[i % pal.rippleColors.length],
        });
      }
      return;
    }
    if (waterRings.length < 36) {
      waterRings.push({
        x, y,
        r: 4,
        maxR: 72,
        speed: 0.085,
        alpha: 0.24,
        lineWidth: 1.5,
        color: pal.rippleColors[waterRings.length % pal.rippleColors.length],
      });
    }
  }

  /**
   * 挂载正版 WebGL2 流体字符波场 + 2D 液态水波光环 + 发送脉冲
   */
  function mountRippleAndWaterCanvases() {
    let canvas = document.getElementById(IDS.rippleCanvas);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = IDS.rippleCanvas;
      document.body.prepend(canvas);
    }

    let waterCv = document.getElementById(IDS.waterCanvas);
    if (!waterCv) {
      waterCv = document.createElement('canvas');
      waterCv.id = IDS.waterCanvas;
      canvas.after ? canvas.after(waterCv) : document.body.prepend(waterCv);
    }

    const rc = G.__agCsRippleCore;
    const CW = rc?.RIPPLE?.cellWidth || 7;
    const CH = rc?.RIPPLE?.cellHeight || 15;
    let useNativeCore = false;
    let dpr = Math.min(2, G.devicePixelRatio || 1);
    let cols = 0;
    let rows = 0;
    let lastFrameTs = performance.now();
    let lastMoveTs = 0;
    let prevMoveX = null;
    let prevMoveY = null;
    let lastMoveMs = 0;
    const ptrAura = { x: 0, y: 0, radius: 245, strength: 0, active: false };

    const rebuildField = () => {
      dpr = Math.min(2, G.devicePixelRatio || 1);
      const w = Math.max(1, G.innerWidth || 1280);
      const h = Math.max(1, G.innerHeight || 800);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      waterCv.width = Math.round(w * dpr);
      waterCv.height = Math.round(h * dpr);
      cols = Math.max(8, Math.ceil(w / CW));
      rows = Math.max(8, Math.ceil(h / CH));

      if (rc && typeof rc.createWaveField === 'function' && typeof rc.createGlyphField === 'function') {
        try {
          waveField = rc.createWaveField(cols, rows);
          if (glyphField && typeof glyphField.resize === 'function') {
            glyphField.resize(cols, rows, waveField, dpr);
          } else {
            glyphField = rc.createGlyphField(canvas, cols, rows, waveField, { prefer2D: false });
          }
          useNativeCore = !!(glyphField && glyphField.mode !== 'none');
        } catch {
          useNativeCore = false;
        }
      }
    };

    rebuildField();
    G.addEventListener('resize', rebuildField);
    cleanups.push(() => G.removeEventListener('resize', rebuildField));

    const onMove = (e) => {
      if (!cfg.enabled || cfg.motionLevel === 'off') return;
      const now = performance.now();
      const x = Number(e.clientX);
      const y = Number(e.clientY);
      lastPointerPos = { x, y };

      ptrAura.x = x;
      ptrAura.y = y;
      ptrAura.active = true;
      lastMoveTs = now;

      if (cfg.rippleEnabled && waveField) {
        if (prevMoveX !== null && prevMoveY !== null) {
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
      }
      prevMoveX = x;
      prevMoveY = y;
      lastMoveMs = now;

      if (now - lastWaterMoveTs >= 28) {
        lastWaterMoveTs = now;
        emitWaterRings(x, y, 'move');
      }
      effortSliderState.ptrX = x;
      effortSliderState.ptrY = y;
      try { effortSliderState.inst?.setPointerClient?.(x, y); } catch {}
      try { prismRimCtl?.onPointerMove?.(e); } catch {}
    };

    const onDown = (e) => {
      if (!cfg.enabled || cfg.motionLevel === 'off') return;
      if (typeof e.button === 'number' && e.button !== 0) return;
      const x = Number(e.clientX);
      const y = Number(e.clientY);
      lastPointerPos = { x, y };
      ptrAura.x = x;
      ptrAura.y = y;
      ptrAura.active = true;
      lastMoveTs = performance.now();

      if (cfg.rippleEnabled && waveField && typeof waveField.disturb === 'function') {
        try {
          waveField.disturb(Math.floor(x / CW), Math.floor(y / CH), {
            amplitudeScale: 1.25,
            radiusScale: 1.2,
          });
          glyphField?.invalidate?.();
        } catch {}
      }
      emitWaterRings(x, y, 'click');

      try {
        const stEl = document.getElementById(IDS.mascotStage);
        if (mascotHandle && stEl) {
          const r = stEl.getBoundingClientRect();
          mascotHandle.notify?.('ripple', { x: x - r.left });
        }
      } catch {}
    };

    const triggerLiftoffFromComposer = () => {
      if (!cfg.enabled || !cfg.liftoffBurstEnabled || cfg.motionLevel === 'off') return;
      const comp = findVisibleComposerSurface();
      const r = comp?.getBoundingClientRect?.();
      const cx = r && r.width > 10 ? r.left + r.width * 0.5 : (G.innerWidth || 1280) * 0.5;
      const cy = r && r.height > 10 ? r.top + r.height * 0.5 : (G.innerHeight || 800) * 0.8;
      if (cfg.rippleEnabled && glyphField && typeof glyphField.triggerLiftoffBurst === 'function') {
        try {
          const nx = Math.min(0.95, Math.max(0.05, cx / (G.innerWidth || 1280)));
          const ny = Math.min(0.95, Math.max(0.05, cy / (G.innerHeight || 800)));
          glyphField.triggerLiftoffBurst(nx, ny);
          glyphField.invalidate?.();
        } catch {}
      }
      if (cfg.rippleEnabled && waveField && typeof waveField.disturb === 'function') {
        try {
          waveField.disturb(Math.floor(cx / CW), Math.floor(cy / CH), {
            amplitudeScale: 1.45,
            radiusScale: 1.4,
          });
        } catch {}
      }
      emitWaterRings(cx, cy, 'liftoff');
      try {
        mascotHandle?.notify?.('send', {});
        vialHandle?.impulse?.(1.8);
        vialHandle?.spawnDroplet?.();
      } catch {}
    };

    const onKeyDown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing) {
        if (e.target?.closest?.('.ProseMirror, form[data-type="unified-composer"]')) {
          triggerLiftoffFromComposer();
        }
      }
    };

    // 输入实时联动：打字时宠物同步点头/记笔记，输入问号感叹号触发萌趣表情
    const onInput = (e) => {
      if (!cfg.enabled || !mascotHandle || cfg.mascot === 'off') return;
      const ed = e.target?.closest?.('.ProseMirror');
      if (!ed) return;
      const now = performance.now();
      if (now - lastTypingAt < 110) return;
      lastTypingAt = now;
      try {
        mascotHandle.onUserType?.(ed.textContent || '');
      } catch {}
    };

    const onSendBtnClick = (e) => {
      if (e.target?.closest?.('button[data-testid="send-button"], button[aria-label*="发送"], button[aria-label*="Send"]')) {
        triggerLiftoffFromComposer();
      }
    };

    G.addEventListener('pointermove', onMove, { passive: true, capture: true });
    G.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    document.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
    document.addEventListener('input', onInput, { passive: true, capture: true });
    document.addEventListener('click', onSendBtnClick, { passive: true, capture: true });
    cleanups.push(() => {
      G.removeEventListener('pointermove', onMove, { capture: true });
      G.removeEventListener('pointerdown', onDown, { capture: true });
      document.removeEventListener('keydown', onKeyDown, { capture: true });
      document.removeEventListener('input', onInput, { capture: true });
      document.removeEventListener('click', onSendBtnClick, { capture: true });
    });

    const loop = (now) => {
      if (destroyed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
      lastFrameTs = now;

      const pal = getActivePalette();
      const amp = Math.min(1, Math.max(0, (Number(cfg.auraIntensity) || 100) / 100));

      if (!cfg.enabled || !cfg.rippleEnabled || cfg.motionLevel === 'off' || document.hidden) {
        if (!useNativeCore) {
          canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        }
      } else {
        if (waveField && typeof waveField.advance === 'function') {
          try { waveField.advance(dtSec, 12); } catch {}
        }
        if (ptrAura.active) {
          const age = now - lastMoveTs;
          if (age > 1200) {
            ptrAura.active = false;
            ptrAura.strength = 0;
          } else {
            const fade = age <= 750 ? 1 : (1200 - age) / 450;
            ptrAura.strength = amp * fade;
          }
        }
        if (useNativeCore && glyphField && typeof glyphField.draw === 'function') {
          try {
            glyphField.draw(now, {
              ink: pal.inkRgb,
              wave: pal.waveRgb,
              dark: pal.isDark,
              conv: false,
              alphaScale: 1,
              nebulaLiftScale: 1,
              auraLiftScale: 1,
              prismStrength: amp,
              ambientIntensity: amp,
              spectrum: cfg.accentTone !== 'follow' ? cfg.accentTone : pal.spectrum,
              aura: ptrAura,
              auraPhase: now * 0.0006,
            }, false);
          } catch {
            useNativeCore = false;
          }
        }
      }

      const wCtx = waterCv.getContext('2d');
      if (wCtx) {
        wCtx.clearRect(0, 0, waterCv.width, waterCv.height);
        if (cfg.enabled && cfg.waterRingEnabled && cfg.motionLevel !== 'off' && !document.hidden) {
          wCtx.save();
          wCtx.scale(dpr, dpr);

          if (ptrAura.active && ptrAura.strength > 0.02 && lastPointerPos.x >= 0) {
            const g = wCtx.createRadialGradient(lastPointerPos.x, lastPointerPos.y, 0, lastPointerPos.x, lastPointerPos.y, 64);
            g.addColorStop(0, `rgba(${pal.rippleColors[0].join(',')}, ${(0.11 * ptrAura.strength).toFixed(3)})`);
            g.addColorStop(0.55, `rgba(${pal.rippleColors[1].join(',')}, ${(0.045 * ptrAura.strength).toFixed(3)})`);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            wCtx.fillStyle = g;
            wCtx.beginPath();
            wCtx.arc(lastPointerPos.x, lastPointerPos.y, 64, 0, Math.PI * 2);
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
        }
      }

      rippleRaf = requestAnimationFrame(loop);
    };
    rippleRaf = requestAnimationFrame(loop);
  }

  /**
   * 扫描页面交互表面并挂载 300Hz prism-rim-canvas 闪光控制器
   */
  function syncPrismBoxes() {
    if (!cfg.enabled || !cfg.hoverFlashEnabled || cfg.motionLevel === 'off' || cfg.motionLevel === 'subtle') {
      document.querySelectorAll('[data-ag-cs-prism-box="1"]').forEach((el) => {
        el.removeAttribute('data-ag-cs-prism-box');
        el.removeAttribute('data-ag-cs-prism-mirror');
        el.classList.remove('surface-composer-card');
      });
      return;
    }

    const mark = (el, mirror = false, composer = false) => {
      if (!el || !el.isConnected) return;
      if (el.getAttribute('data-ag-cs-prism-box') !== '1') el.setAttribute('data-ag-cs-prism-box', '1');
      if (mirror) {
        if (el.getAttribute('data-ag-cs-prism-mirror') !== '1') el.setAttribute('data-ag-cs-prism-mirror', '1');
      } else if (el.hasAttribute('data-ag-cs-prism-mirror')) {
        el.removeAttribute('data-ag-cs-prism-mirror');
      }
      if (composer && !el.classList.contains('surface-composer-card')) el.classList.add('surface-composer-card');
    };

    document.querySelectorAll('[class*="ComposerSurface"], form[data-type="unified-composer"] > div').forEach((el) => {
      if (isVisibleRectEl(el, 120, 32)) mark(el, false, true);
    });
    document.querySelectorAll('[data-user-message-bubble], [data-local-conversation-final-assistant]').forEach((el) => {
      if (isVisibleRectEl(el, 40, 20)) mark(el, false, false);
    });
    document.querySelectorAll('[data-codex-approval-surface], pre, [role="dialog"]:not(#op-chatgpt-drawer)').forEach((el) => {
      if (isVisibleRectEl(el, 60, 24)) mark(el, true, false);
    });

    try { prismRimCtl?.mountNewBoxes?.(); } catch {}
  }

  function syncPrismRimController() {
    try { prismRimCtl?.teardown?.(); } catch {}
    prismRimCtl = null;

    syncPrismBoxes();
    if (!cfg.enabled || !cfg.hoverFlashEnabled || cfg.motionLevel === 'off' || cfg.motionLevel === 'subtle') return;

    const rimMod = G.__agPrismRimCanvas;
    if (!rimMod || typeof rimMod.createPrismRimCanvasController !== 'function') return;

    try {
      prismRimCtl = rimMod.createPrismRimCanvasController({
        isDestroyed: () => destroyed,
        isDarkTheme: () => getActivePalette().isDark,
        motionReduced: () => !cfg.enabled || !cfg.hoverFlashEnabled || cfg.motionLevel === 'off' || cfg.motionLevel === 'subtle',
        getMinFrameGapMs: () => 0,
        getAmbientIntensity: () => Math.min(1, Math.max(0, (Number(cfg.auraIntensity) || 100) / 100)),
        getAccentTone: () => resolveAccentTone(),
        canMountRealCanvas: (el) => !!(el && el.isConnected),
        setAttrIfChanged: (el, k, v) => {
          if (el && el.getAttribute?.(k) !== String(v)) el.setAttribute(k, String(v));
        },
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

  /**
   * 查找当前最显著的可见输入框表面
   */
  function findVisibleComposerSurface() {
    const candidates = document.querySelectorAll('[class*="ComposerSurface"], form[data-type="unified-composer"] > div');
    let best = null;
    let bestArea = 0;
    for (const el of candidates) {
      if (!isVisibleRectEl(el, 120, 30)) continue;
      const r = el.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    }
    return best;
  }

  function positionMascotStage() {
    const stage = document.getElementById(IDS.mascotStage);
    if (!stage || !cfg.enabled || cfg.mascot === 'off') return;
    const comp = findVisibleComposerSurface();
    if (comp) {
      const r = comp.getBoundingClientRect();
      stage.style.left = `${Math.round(r.left)}px`;
      stage.style.top = `${Math.round(r.top - 84 + 9)}px`;
      stage.style.width = `${Math.max(300, Math.round(r.width))}px`;
      stage.style.right = 'auto';
      stage.style.bottom = 'auto';
    } else {
      stage.style.left = 'auto';
      stage.style.top = 'auto';
      stage.style.right = '76px';
      stage.style.bottom = '8px';
      stage.style.width = '460px';
    }
  }

  function buildMascotState() {
    const spec = normalizeMascotSpec(cfg.mascot);
    return {
      camp: 'gemini',
      mascot: spec,
      streaming: mascotStreamingState,
      streamTier: mascotStreamingState ? 3 : 2,
      hasError: false,
      yieldMode: 'normal',
      leapOffsetY: 0,
      popoverRightWidth: telemetryState.cardOpen ? 316 : 0,
      leftReserveWidth: 0,
      rightReserveWidth: 0,
      miniPileEnabled: /minis$|\+m$/.test(spec),
      orchestrator: false,
      reducedMotion: cfg.motionLevel === 'off',
    };
  }

  /**
   * 挂载 1:1 交互式四宠+迷你蟹群+12种栖息地道具舞台
   */
  function syncMascotStage() {
    if (mascotPosTimer) {
      clearInterval(mascotPosTimer);
      mascotPosTimer = 0;
    }
    try { mascotStageRo?.disconnect?.(); } catch {}
    mascotStageRo = null;
    try { mascotHandle?.dispose?.(); } catch {}
    mascotHandle = null;

    let stage = document.getElementById(IDS.mascotStage);
    if (!stage) {
      stage = document.createElement('div');
      stage.id = IDS.mascotStage;
      stage.className = 'ag-cs-crab ag-cs-dual-stage';
      stage.setAttribute('data-ag-owned', '1');
      document.body.appendChild(stage);
    } else {
      stage.className = 'ag-cs-crab ag-cs-dual-stage';
    }
    stage.innerHTML = '';

    const spec = normalizeMascotSpec(cfg.mascot);
    if (!cfg.enabled || spec === 'off') {
      stage.style.display = 'none';
      return;
    }
    stage.style.display = 'block';
    positionMascotStage();

    const rig = G.__agDualMascotRig;
    if (rig && typeof rig.mountDualMascotStage === 'function') {
      try {
        mascotHandle = rig.mountDualMascotStage(stage, buildMascotState());
        mascotHandle?.setHabitatPreview?.(cfg.habitatMode || 'auto');
        mascotHandle?.resume?.();
      } catch {
        mascotHandle = null;
      }
    }

    let observedTarget = findVisibleComposerSurface();
    if (typeof ResizeObserver === 'function') {
      mascotStageRo = new ResizeObserver(() => positionMascotStage());
      if (observedTarget) try { mascotStageRo.observe(observedTarget); } catch {}
      if (document.body) try { mascotStageRo.observe(document.body); } catch {}
    }

    mascotPosTimer = setInterval(() => {
      if (destroyed || !cfg.enabled || normalizeMascotSpec(cfg.mascot) === 'off') return;
      const curTarget = findVisibleComposerSurface();
      if (curTarget !== observedTarget) {
        if (observedTarget) try { mascotStageRo?.unobserve?.(observedTarget); } catch {}
        observedTarget = curTarget;
        if (observedTarget) try { mascotStageRo?.observe?.(observedTarget); } catch {}
      }
      positionMascotStage();
      // 若页面重回可见但宠物画布曾因休眠被清空（width===0），立即主动唤醒重绘
      if (!document.hidden && mascotHandle) {
        const zeroCv = stage.querySelector('.ag-v2-mascot-canvas');
        if (zeroCv && zeroCv.width === 0) {
          try { mascotHandle.resume?.(); } catch {}
        }
      }
      const nextStr = detectStreaming();
      if (nextStr !== mascotStreamingState) {
        mascotStreamingState = nextStr;
        try { mascotHandle?.setState?.(buildMascotState()); } catch {}
      }
    }, 280);

    const onWakeStage = () => {
      if (!destroyed && !document.hidden && cfg.enabled && normalizeMascotSpec(cfg.mascot) !== 'off') {
        positionMascotStage();
        try {
          mascotHandle?.resume?.();
          vialHandle?.wake?.();
          prismRimCtl?.rescanNow?.();
        } catch {}
      }
    };
    document.addEventListener('visibilitychange', onWakeStage);
    G.addEventListener('focus', onWakeStage);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onWakeStage);
      G.removeEventListener('focus', onWakeStage);
    });
  }

  /**
   * 喂食/戳戳全员宠物的便捷动作
   */
  function triggerMascotAction(type, food = 'donut') {
    if (!mascotHandle) return;
    const ids = ['clawd', 'cat', 'dragon', 'whale'];
    for (const id of ids) {
      try {
        if (type === 'feed') mascotHandle.feed?.(id, food);
        else mascotHandle.poke?.(id);
      } catch {}
    }
  }

  /**
   * 挂载黑曜石毛玻璃自定义右键菜单（支持「顺便问一句」引用、复制、喂宠、上下滚动）
   * 每次重挂前先注销旧事件监听，防止多次切换配置造成监听泄漏
   */
  function mountContextMenu() {
    if (typeof ctxMenuCleanup === 'function') {
      try { ctxMenuCleanup(); } catch {}
      ctxMenuCleanup = null;
    }
    document.getElementById(IDS.ctxMenu)?.remove?.();
    if (!cfg.enabled || !cfg.contextMenuEnabled) return;

    const menu = document.createElement('div');
    menu.id = IDS.ctxMenu;
    document.body.appendChild(menu);

    const hide = () => {
      menu.classList.remove('op-open');
    };

    const insertQuoteToComposer = (quoteText) => {
      const ed = document.querySelector('.ProseMirror');
      if (!ed || !quoteText) return;
      const lines = quoteText.split(/\r?\n/).map((l) => `> ${l}`).join('\n') + '\n\n';
      ed.focus();
      try {
        document.execCommand('insertText', false, lines);
      } catch {
        ed.textContent = (ed.textContent || '') + lines;
        ed.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };

    const scrollConversation = (toBottom) => {
      const main = document.querySelector('main') || document.scrollingElement || document.documentElement;
      const scrollers = [main, ...Array.from(document.querySelectorAll('main div'))].filter(
        (el) => el && el.scrollHeight > el.clientHeight + 60
      );
      const target = scrollers[scrollers.length - 1] || main;
      if (!target) return;
      target.scrollTo({ top: toBottom ? target.scrollHeight : 0, behavior: 'smooth' });
    };

    const onContext = (e) => {
      if (!cfg.enabled || !cfg.contextMenuEnabled || e.shiftKey) return;
      // 输入框内部保留系统原生拼写/粘贴右键菜单，对话与空白区展示 Obsidian Prism 增强菜单
      if (e.target?.closest?.('.ProseMirror, input, textarea, select')) return;
      if (e.target?.closest?.(`#${IDS.drawer}, #${IDS.fab}, #${IDS.vialWrap}`)) return;

      e.preventDefault();
      activeContextSelection = String(G.getSelection?.()?.toString?.() || '').trim();
      const hasSel = activeContextSelection.length > 0;

      menu.innerHTML = `
        ${hasSel ? `
          <button type="button" class="op-ctx-item" data-op-ctx="copy"><span>复制选中内容</span><span>⌘C</span></button>
          <button type="button" class="op-ctx-item" data-op-ctx="btw"><span>顺便问一句（引用到输入框）</span><span>💬</span></button>
          <div class="op-ctx-sep"></div>
        ` : ''}
        <button type="button" class="op-ctx-item" data-op-ctx="feed-donut"><span>喂全员宠物吃甜甜圈</span><span>🍩</span></button>
        <button type="button" class="op-ctx-item" data-op-ctx="poke-all"><span>戳一戳桌面宠物</span><span>✨</span></button>
        <div class="op-ctx-sep"></div>
        <button type="button" class="op-ctx-item" data-op-ctx="scroll-top"><span>回到对话顶部</span><span>↑</span></button>
        <button type="button" class="op-ctx-item" data-op-ctx="scroll-bottom"><span>平滑滚到底部</span><span>↓</span></button>
        <div class="op-ctx-sep"></div>
        <button type="button" class="op-ctx-item" data-op-ctx="open-panel"><span>打开 Obsidian Prism 控制中心</span><span>💎</span></button>
      `;

      menu.classList.add('op-open');
      const mw = 216;
      const mh = menu.offsetHeight || 220;
      const left = Math.min((G.innerWidth || 1280) - mw - 10, Math.max(8, e.clientX));
      const top = Math.min((G.innerHeight || 800) - mh - 10, Math.max(8, e.clientY));
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;

      if (cfg.springMotionEnabled) {
        try {
          G.__agMotionEngine?.spring?.(
            menu,
            [
              { opacity: 0, transform: 'scale(0.92)' },
              { opacity: 1, transform: 'scale(1)' },
            ],
            { preset: 'snappy', motionTier: cfg.motionLevel || 'ultra' }
          );
        } catch {}
      }
    };

    const onMenuClick = async (e) => {
      const item = e.target?.closest?.('[data-op-ctx]');
      if (!item) return;
      const act = item.getAttribute('data-op-ctx');
      hide();
      if (act === 'copy' && activeContextSelection) {
        try { await navigator.clipboard.writeText(activeContextSelection); } catch {}
      } else if (act === 'btw' && activeContextSelection) {
        insertQuoteToComposer(activeContextSelection);
      } else if (act === 'feed-donut') {
        triggerMascotAction('feed', 'donut');
      } else if (act === 'poke-all') {
        triggerMascotAction('poke');
      } else if (act === 'scroll-top') {
        scrollConversation(false);
      } else if (act === 'scroll-bottom') {
        scrollConversation(true);
      } else if (act === 'open-panel') {
        controlUiHandle?.openPanel?.();
      }
    };

    const onGlobalDown = (e) => {
      if (!menu.contains(e.target)) hide();
    };

    document.addEventListener('contextmenu', onContext);
    document.addEventListener('pointerdown', onGlobalDown, { passive: true });
    menu.addEventListener('click', onMenuClick);
    ctxMenuCleanup = () => {
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('pointerdown', onGlobalDown);
      menu.removeEventListener('click', onMenuClick);
      try { menu.remove(); } catch {}
    };
  }

  /**
   * 挂载原版 motion-engine 弹簧微交互
   */
  function syncMotionEngine() {
    try { motionBinding?.unbind?.(); } catch {}
    motionBinding = null;

    if (!cfg.enabled || !cfg.springMotionEnabled || cfg.motionLevel === 'off') return;
    const me = G.__agMotionEngine;
    if (me && typeof me.bindMicroInteractions === 'function') {
      try {
        motionBinding = me.bindMicroInteractions(document, { motionTier: cfg.motionLevel || 'ultra' });
      } catch {
        motionBinding = null;
      }
    }
  }

  /**
   * 定位并缓存 ChatGPT 内部 React Query 客户端（只读访问配额与模型元数据，绝不劫持网络请求）
   */
  function findReactQueryClient() {
    if (cachedQueryClient && typeof cachedQueryClient.getQueryCache === 'function') {
      return cachedQueryClient;
    }
    try {
      const rootEl = document.getElementById('root') || document.body?.firstElementChild;
      if (!rootEl) return null;
      const rfk = Object.keys(rootEl).find((k) => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
      if (!rfk || !rootEl[rfk]) return null;
      const seen = new Set();
      const stack = [rootEl[rfk]];
      for (let steps = 0; stack.length && steps < 520; steps++) {
        const n = stack.pop();
        if (!n || seen.has(n)) continue;
        seen.add(n);
        const c = n.memoizedProps?.client || n.memoizedProps?.value?.client;
        if (c && typeof c.getQueryCache === 'function') {
          cachedQueryClient = c;
          return c;
        }
        if (n.child) stack.push(n.child);
        if (n.sibling) stack.push(n.sibling);
      }
    } catch {}
    return null;
  }

  function formatResetEta(resetAtSec) {
    const targetMs = Number(resetAtSec) > 1e11 ? Number(resetAtSec) : Number(resetAtSec) * 1000;
    const diffSec = Math.round((targetMs - Date.now()) / 1000);
    if (!Number.isFinite(diffSec) || diffSec <= 0) return '';
    const d = Math.floor(diffSec / 86400);
    const h = Math.floor((diffSec % 86400) / 3600);
    const m = Math.max(1, Math.floor((diffSec % 3600) / 60));
    if (d > 0) return `${d}d${h}h`;
    if (h > 0) return `${h}h${m}m`;
    return `${m}m`;
  }

  function formatTokCompact(n) {
    if (!Number.isFinite(n) || n < 0) return '—';
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
    return String(Math.round(n));
  }

  /**
   * 定位当前真正可见的模型/推理等级触发按钮（跳过后台非活动模式下 0x0 隐藏的重复节点）
   */
  function findVisibleEffortButton() {
    const comp = findVisibleComposerSurface();
    if (comp) {
      for (const b of comp.querySelectorAll('button[data-selected-reasoning-effort]')) {
        if (isVisibleRectEl(b, 12, 12)) return b;
      }
    }
    let best = null;
    let bestArea = 0;
    for (const b of document.querySelectorAll('button[data-selected-reasoning-effort]')) {
      try {
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        if (r && r.width > 12 && r.height > 12 && cs.display !== 'none' && cs.visibility !== 'hidden') {
          const area = r.width * r.height;
          if (area > bestArea) {
            best = b;
            bestArea = area;
          }
        }
      } catch {}
    }
    if (best) return best;
    if (comp) {
      for (const b of comp.querySelectorAll('button[aria-haspopup="menu"]')) {
        if (isVisibleRectEl(b, 12, 12)) return b;
      }
    }
    return document.querySelector('button[data-selected-reasoning-effort]');
  }

  /**
   * 安全读取 ChatGPT 实时运行态数据（当前模型、推理档位、5h/周配额与模型上下文上限）
   */
  function readChatGptRuntimeData(force = false) {
    const now = Date.now();
    if (!force && runtimeDataCache.data && now - runtimeDataCache.at < 900) {
      return runtimeDataCache.data;
    }

    const res = {
      modelLabel: 'ChatGPT',
      slug: '',
      effortLabel: '',
      effortKey: '',
      powerIndex: -1,
      maxTokens: 128000,
      planType: '',
      five: null,
      week: null,
    };

    try {
      const btn = findVisibleEffortButton();
      if (btn) {
        res.effortKey = btn.getAttribute('data-selected-reasoning-effort') || '';
        const fk = Object.keys(btn).find((k) => k.startsWith('__reactFiber'));
        let f = fk ? btn[fk] : null;
        for (let i = 0; i < 30 && f; i++) {
          const cand = f.memoizedProps?.selectedLabelCandidate;
          if (cand && typeof cand === 'object') {
            if (cand.modelLabel) res.modelLabel = String(cand.modelLabel);
            if (cand.model) res.slug = String(cand.model);
            if (cand.sliderLabel) res.effortLabel = String(cand.sliderLabel);
            if (cand.reasoningEffort) res.effortKey = String(cand.reasoningEffort);
            if (Number.isFinite(cand.powerSettingIndex)) res.powerIndex = cand.powerSettingIndex;
            break;
          }
          f = f.return;
        }
        if (!res.effortLabel) {
          const firstLine = (btn.innerText || '').trim().split(/\r?\n/)[0] || res.effortKey;
          if (firstLine) res.effortLabel = firstLine;
        }
      }

      const qc = findReactQueryClient();
      const queries = qc?.getQueryCache?.().getAll?.() || [];
      const rlQ = queries.find((q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'rate-limit-status' && q.state?.data);
      const mQ = queries.find((q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'chatgpt-models' && q.queryKey.length === 1 && q.state?.data);

      const rl = rlQ?.state?.data;
      if (rl && typeof rl === 'object') {
        if (rl.plan_type) res.planType = String(rl.plan_type).toUpperCase();
        const parseWin = (w) => {
          if (!w || typeof w !== 'object' || !Number.isFinite(Number(w.used_percent))) return null;
          const rem = Math.max(0, Math.min(100, Math.round(100 - Number(w.used_percent))));
          return { rem, eta: formatResetEta(w.reset_at) };
        };
        res.five = parseWin(rl.rate_limit?.primary_window);
        res.week = parseWin(rl.rate_limit?.secondary_window);
      }

      const md = mQ?.state?.data;
      if (md && typeof md === 'object') {
        const slug = res.slug || md.defaultModelSlug || '';
        if (!res.slug && slug) res.slug = slug;
        const cfgMap = md.modelConfigBySlug || {};
        const mc = cfgMap[slug] || cfgMap[`${slug}-thinking`] || cfgMap[md.defaultModelSlug];
        if (mc) {
          if (Number(mc.maxTokens) > 0) res.maxTokens = Number(mc.maxTokens);
          if (res.modelLabel === 'ChatGPT' && mc.title) res.modelLabel = String(mc.title);
        }
      }
    } catch {}

    runtimeDataCache = { at: now, data: res };
    return res;
  }

  /**
   * 采样最新助手输出字符增速，实时计算吞吐 tok/s 与首字延迟 TTFT
   */
  function sampleTelemetrySpeed() {
    const convKey = `${location.pathname || ''}|${location.search || ''}`;
    if (convKey !== telemetryState.convKey) {
      telemetryState.convKey = convKey;
      telemetryState.streaming = false;
      telemetryState.tps = 0;
      telemetryState.latestTps = 0;
      telemetryState.ttftSeconds = 0;
      telemetryState.rounds = 0;
    }

    const isStr = detectStreaming();
    const bubbles = document.querySelectorAll('[data-local-conversation-final-assistant]');
    const lastBubble = bubbles.length ? bubbles[bubbles.length - 1] : null;
    const curChars = lastBubble ? (lastBubble.textContent || '').length : 0;
    const now = performance.now();

    if (isStr && !telemetryState.streaming) {
      telemetryState.streaming = true;
      telemetryState.streamStartMs = now;
      telemetryState.firstTokenMs = 0;
      telemetryState.baseChars = curChars;
      telemetryState.lastChars = curChars;
      telemetryState.lastSampleMs = now;
      telemetryState.tps = 0;
      telemetryState.rounds += 1;
    } else if (isStr && telemetryState.streaming) {
      const totalDelta = Math.max(0, curChars - telemetryState.baseChars);
      if (totalDelta > 0 && !telemetryState.firstTokenMs) {
        telemetryState.firstTokenMs = now;
        telemetryState.ttftSeconds = Math.max(0.05, (now - telemetryState.streamStartMs) / 1000);
      }
      const elapsedSec = (now - (telemetryState.firstTokenMs || telemetryState.streamStartMs)) / 1000;
      if (elapsedSec > 0.2 && totalDelta > 0) {
        const instTps = (totalDelta * 0.52) / elapsedSec;
        telemetryState.tps = telemetryState.tps > 0 ? telemetryState.tps * 0.65 + instTps * 0.35 : instTps;
        telemetryState.latestTps = telemetryState.tps;
      }
      telemetryState.lastChars = curChars;
      telemetryState.lastSampleMs = now;
    } else if (!isStr && telemetryState.streaming) {
      telemetryState.streaming = false;
      if (telemetryState.tps > 0) telemetryState.latestTps = telemetryState.tps;
    }
  }

  /**
   * 将遥测详情卡片精确定位在整个输入框发光边框正上方（避免遮挡发送按钮与被桌宠穿插）
   */
  function positionTelemetryCard() {
    const card = telemetryState.cardEl || document.getElementById(IDS.telemetryCard);
    if (!card || card.hidden) return;
    const comp = findVisibleComposerSurface();
    const vw = Math.max(360, G.innerWidth || 1280);
    const vh = Math.max(320, G.innerHeight || 800);
    if (comp) {
      const r = comp.getBoundingClientRect();
      const right = Math.max(12, Math.round(vw - r.right));
      const bottom = Math.max(12, Math.round(vh - r.top + 10));
      card.style.setProperty('right', `${right}px`, 'important');
      card.style.setProperty('bottom', `${bottom}px`, 'important');
      card.style.setProperty('left', 'auto', 'important');
      card.style.setProperty('top', 'auto', 'important');
    } else {
      card.style.setProperty('right', '18px', 'important');
      card.style.setProperty('bottom', '84px', 'important');
    }
  }

  /**
   * 创建并更新输入框底部的实时遥测状态条与顶层毛玻璃详情卡片
   */
  function syncTelemetryHud() {
    const existing = document.getElementById(IDS.telemetryBar);
    if (!cfg.enabled || !cfg.telemetryHudEnabled) {
      teardownTelemetryHud();
      return;
    }

    const comp = findVisibleComposerSurface();
    if (!comp) {
      if (existing) existing.style.display = 'none';
      if (telemetryState.cardEl) telemetryState.cardEl.hidden = true;
      return;
    }

    const bodyContainer = comp.querySelector('[class*="ComposerLayoutBody-"]') || comp;
    let bar = existing;
    let card = document.getElementById(IDS.telemetryCard);
    if (!card) {
      card = document.createElement('section');
      card.id = IDS.telemetryCard;
      card.setAttribute('data-ag-owned', '1');
      card.hidden = true;
      card.innerHTML = `
        <div class="op-tel-head"><span>上下文窗口</span><span data-tel="plan">—</span></div>
        <strong class="op-tel-summary" data-tel="summary">已用 0% · 剩余 100%</strong>
        <p class="op-tel-tokens" data-tel="tokens">0 / 128K tok</p>
        <div class="op-tel-track"><i data-tel="fill" style="width:2%"></i></div>
        <dl class="op-tel-dl">
          <dt>当前模型</dt><dd data-tel="d-model">—</dd>
          <dt>5h 配额</dt><dd data-tel="d-five">—</dd>
          <dt>周配额</dt><dd data-tel="d-week">—</dd>
          <dt>吞吐速率</dt><dd data-tel="d-speed">—</dd>
          <dt>本地对话</dt><dd data-tel="d-turns">—</dd>
        </dl>
        <p class="op-tel-foot">配额实时同步自 ChatGPT · 速率与上下文为本机估算</p>
      `;
      document.body.appendChild(card);
    }
    telemetryState.cardEl = card;

    const setCardOpen = (open, pin = false) => {
      clearTimeout(telemetryState.hoverTimer);
      clearTimeout(telemetryState.leaveTimer);
      const nextOpen = Boolean(open);
      card.hidden = !nextOpen;
      telemetryState.cardOpen = nextOpen;
      if (!nextOpen) telemetryState.cardPinned = false;
      else if (pin) telemetryState.cardPinned = true;
      bar?.querySelectorAll('.op-tel-chip').forEach((c) => c.setAttribute('aria-expanded', nextOpen ? 'true' : 'false'));
      try { mascotHandle?.setState?.(buildMascotState()); } catch {}
      if (nextOpen) {
        // 展开瞬间立即同步全部明细数值并按当前输入框上沿精确定位
        positionTelemetryCard();
        syncTelemetryHud();
      }
    };

    if (!bar) {
      bar = document.createElement('div');
      bar.id = IDS.telemetryBar;
      bar.setAttribute('data-ag-owned', '1');
      bar.innerHTML = `
        <div class="op-tel-left">
          <button type="button" class="op-tel-model-btn" title="点击打开模型与推理等级切换">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 1.5Q13 11 22.5 12Q13 13 12 22.5Q11 13 1.5 12Q11 11 12 1.5Z" fill="currentColor"/></svg>
            <span class="op-tel-model-txt">ChatGPT</span>
          </button>
        </div>
        <div class="op-tel-chips">
          <button type="button" class="op-tel-chip" data-card="five" aria-expanded="false" hidden><span class="op-tel-dim">5h</span><strong data-tel="five">—</strong></button>
          <button type="button" class="op-tel-chip" data-card="week" aria-expanded="false" hidden><span class="op-tel-dim">周</span><strong data-tel="week">—</strong></button>
          <button type="button" class="op-tel-chip" data-card="speed" aria-expanded="false"><strong data-tel="tps">—</strong><span class="op-tel-dim">tok/s</span></button>
          <button type="button" class="op-tel-chip" data-card="context" aria-expanded="false"><span class="op-tel-ring" data-tel="ring"></span><strong data-tel="ctx">0%</strong></button>
        </div>
      `;

      const modelBtn = bar.querySelector('.op-tel-model-btn');
      modelBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nativeBtn = findVisibleEffortButton();
        if (nativeBtn) {
          const r = nativeBtn.getBoundingClientRect();
          const cx = Math.round(r.left + r.width * 0.5);
          const cy = Math.round(r.top + r.height * 0.5);
          const evBase = { bubbles: true, cancelable: true, view: G, button: 0, clientX: cx, clientY: cy };
          nativeBtn.dispatchEvent(new PointerEvent('pointerdown', { ...evBase, buttons: 1, pointerId: 1, isPrimary: true, pointerType: 'mouse' }));
          nativeBtn.dispatchEvent(new MouseEvent('mousedown', { ...evBase, buttons: 1 }));
          nativeBtn.dispatchEvent(new PointerEvent('pointerup', { ...evBase, buttons: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' }));
          nativeBtn.dispatchEvent(new MouseEvent('mouseup', { ...evBase, buttons: 0 }));
          nativeBtn.click();
          setTimeout(() => {
            if (destroyed) return;
            const opened = nativeBtn.getAttribute('aria-expanded') === 'true' || document.querySelector('[role="menu"][data-state="open"]');
            if (!opened) {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'M', code: 'KeyM', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
              document.dispatchEvent(new KeyboardEvent('keyup', { key: 'M', code: 'KeyM', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
            }
            syncEffortSliderInMenu();
          }, 60);
        }
      });

      bar.querySelectorAll('.op-tel-chip').forEach((chip) => {
        chip.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const willOpen = card.hidden || !telemetryState.cardPinned;
          setCardOpen(willOpen, willOpen);
        });
        chip.addEventListener('pointerenter', () => {
          if (telemetryState.cardPinned) return;
          clearTimeout(telemetryState.leaveTimer);
          clearTimeout(telemetryState.hoverTimer);
          telemetryState.hoverTimer = setTimeout(() => setCardOpen(true, false), 160);
        });
        chip.addEventListener('pointerleave', () => {
          if (telemetryState.cardPinned) return;
          clearTimeout(telemetryState.hoverTimer);
          telemetryState.leaveTimer = setTimeout(() => setCardOpen(false, false), 320);
        });
      });

      card.addEventListener('pointerenter', () => clearTimeout(telemetryState.leaveTimer));
      card.addEventListener('pointerleave', () => {
        if (telemetryState.cardPinned) return;
        telemetryState.leaveTimer = setTimeout(() => setCardOpen(false, false), 260);
      });

      if (!telemetryState.docClickBound) {
        telemetryState.docClickHandler = (ev) => {
          const hitBar = telemetryState.barEl?.contains?.(ev.target);
          const hitCard = telemetryState.cardEl?.contains?.(ev.target);
          if (!hitBar && !hitCard && telemetryState.cardEl && !telemetryState.cardEl.hidden) {
            telemetryState.cardEl.hidden = true;
            telemetryState.cardOpen = false;
            telemetryState.cardPinned = false;
            telemetryState.barEl?.querySelectorAll('.op-tel-chip')?.forEach((c) => c.setAttribute('aria-expanded', 'false'));
            try { mascotHandle?.setState?.(buildMascotState()); } catch {}
          }
        };
        document.addEventListener('pointerdown', telemetryState.docClickHandler, true);
        telemetryState.docClickBound = true;
      }
    }

    if (bar.parentElement !== bodyContainer) {
      bodyContainer.appendChild(bar);
    }
    bar.style.display = '';
    telemetryState.barEl = bar;

    const compW = Math.round(comp.getBoundingClientRect().width || 700);
    bar.setAttribute('data-narrow', compW < 540 ? '1' : '0');
    bar.setAttribute('data-compact', compW < 420 ? '1' : '0');

    const rt = readChatGptRuntimeData();
    const metrics = computeConversationContextMetrics();
    const q = (sel) => bar.querySelector(sel);
    const qc = (sel) => card.querySelector(sel);

    const mText = rt.effortLabel ? `${rt.modelLabel} · ${rt.effortLabel}` : rt.modelLabel;
    const mTxtEl = q('.op-tel-model-txt');
    if (mTxtEl && mTxtEl.textContent !== mText) mTxtEl.textContent = mText;

    const warnAttr = (rem) => (rem <= 15 ? '2' : rem <= 35 ? '1' : '');
    const setQuota = (chipSel, valSel, detailSel, qObj) => {
      const chip = q(chipSel);
      const valEl = q(valSel);
      const detEl = qc(detailSel);
      if (!qObj) {
        if (chip) chip.hidden = true;
        if (detEl) detEl.textContent = '—';
        return;
      }
      if (chip) {
        chip.hidden = false;
        const w = warnAttr(qObj.rem);
        if (w) chip.setAttribute('data-warn', w); else chip.removeAttribute('data-warn');
      }
      if (valEl) valEl.textContent = `${qObj.rem}%`;
      if (detEl) {
        detEl.textContent = qObj.eta ? `${qObj.rem}% · ${qObj.eta}` : `${qObj.rem}%`;
        const w = warnAttr(qObj.rem);
        if (w) detEl.setAttribute('data-warn', w); else detEl.removeAttribute('data-warn');
      }
    };
    setQuota('[data-card="five"]', '[data-tel="five"]', '[data-tel="d-five"]', rt.five);
    setQuota('[data-card="week"]', '[data-tel="week"]', '[data-tel="d-week"]', rt.week);

    const activeTps = telemetryState.streaming ? telemetryState.tps : telemetryState.latestTps;
    const tpsStr = activeTps > 0 ? activeTps.toFixed(1) : '—';
    const tpsEl = q('[data-tel="tps"]');
    if (tpsEl && tpsEl.textContent !== tpsStr) tpsEl.textContent = tpsStr;

    const pct = Math.min(100, Math.max(0, Math.round((metrics.ratio || 0) * 100)));
    const ctxEl = q('[data-tel="ctx"]');
    if (ctxEl) ctxEl.textContent = `${pct}%`;
    const ringEl = q('[data-tel="ring"]');
    ringEl?.style?.setProperty('--op-used-angle', `${Math.max(12, Math.round((pct / 100) * 360))}deg`);

    if (!card.hidden) {
      positionTelemetryCard();
      const planEl = qc('[data-tel="plan"]');
      if (planEl) planEl.textContent = rt.planType || 'ChatGPT';
      const sumEl = qc('[data-tel="summary"]');
      if (sumEl) sumEl.textContent = `已用 ${pct}% · 剩余 ${Math.max(0, 100 - pct)}%`;
      const tokEl = qc('[data-tel="tokens"]');
      if (tokEl) tokEl.textContent = `${formatTokCompact(metrics.tokens)} / ${formatTokCompact(metrics.maxTokens)} tok`;
      const fillEl = qc('[data-tel="fill"]');
      if (fillEl) fillEl.style.width = `${Math.max(2, pct)}%`;
      const dMod = qc('[data-tel="d-model"]');
      if (dMod) dMod.textContent = mText;
      const dSpd = qc('[data-tel="d-speed"]');
      if (dSpd) {
        const sPart = activeTps > 0 ? `${activeTps.toFixed(1)} tok/s` : '待采样';
        const ttftPart = telemetryState.ttftSeconds > 0 ? ` · TTFT ${telemetryState.ttftSeconds.toFixed(2)}s` : '';
        dSpd.textContent = sPart + ttftPart;
      }
      const dTrn = qc('[data-tel="d-turns"]');
      if (dTrn) dTrn.textContent = `${metrics.turns} 条消息 · 约 ${formatTokCompact(metrics.tokens)} tok`;
    }
  }

  function startTelemetrySampler() {
    if (telemetryState.timer) clearInterval(telemetryState.timer);
    telemetryState.timer = setInterval(() => {
      if (destroyed) return;
      if (cfg.enabled && cfg.telemetryHudEnabled) {
        sampleTelemetrySpeed();
        syncTelemetryHud();
      }
    }, 280);
  }

  function teardownTelemetryHud() {
    if (telemetryState.timer) {
      clearInterval(telemetryState.timer);
      telemetryState.timer = 0;
    }
    clearTimeout(telemetryState.hoverTimer);
    clearTimeout(telemetryState.leaveTimer);
    if (telemetryState.docClickBound && telemetryState.docClickHandler) {
      document.removeEventListener('pointerdown', telemetryState.docClickHandler, true);
      telemetryState.docClickBound = false;
      telemetryState.docClickHandler = null;
    }
    try { document.getElementById(IDS.telemetryBar)?.remove?.(); } catch {}
    try { document.getElementById(IDS.telemetryCard)?.remove?.(); } catch {}
    telemetryState.barEl = null;
    telemetryState.cardEl = null;
    telemetryState.cardOpen = false;
    telemetryState.cardPinned = false;
  }

  /**
   * 卸载并清理模型菜单内挂载的水晶裂纹棱镜滑块渲染器与观察器
   */
  function teardownEffortSlider() {
    if (effortSliderState.raf) {
      cancelAnimationFrame(effortSliderState.raf);
      effortSliderState.raf = 0;
    }
    try { effortSliderState.obs?.disconnect?.(); } catch {}
    effortSliderState.obs = null;
    if (typeof effortSliderState.cleanup === 'function') {
      try { effortSliderState.cleanup(); } catch {}
      effortSliderState.cleanup = null;
    }
    try { effortSliderState.inst?.dispose?.(); } catch {}
    effortSliderState.inst = null;
    if (effortSliderState.sliderWrap) {
      try {
        effortSliderState.sliderWrap.classList.remove('op-effort-skinned');
        effortSliderState.sliderWrap.closest?.('[role="menu"]')?.querySelectorAll?.('.op-effort-menu-lbl')?.forEach((el) => el.remove());
      } catch {}
    }
    try { effortSliderState.canvasEl?.remove?.(); } catch {}
    effortSliderState.sliderWrap = null;
    effortSliderState.trackEl = null;
    effortSliderState.canvasEl = null;
    effortSliderState.lastFill = -1;
    effortSliderState.lastValNow = '';
  }

  /**
   * 挂载模型菜单「推理等级」写实水晶裂纹棱镜滑块覆层（无损复用 ChatGPT 原生 Radix Slider 状态与拖动事件）
   */
  function syncEffortSliderInMenu() {
    if (!cfg.enabled || !cfg.effortSliderEnabled) {
      teardownEffortSlider();
      return;
    }

    const sliderWrap = document.querySelector('[role="menu"][data-state="open"] [data-model-picker-power-slider]');
    if (!sliderWrap || !sliderWrap.isConnected) {
      if (effortSliderState.sliderWrap) teardownEffortSlider();
      return;
    }

    const track = sliderWrap.querySelector('[class*="Track-"]');
    const roleSlider = sliderWrap.querySelector('[role="slider"]');
    if (!track || !roleSlider) return;

    // 菜单左侧补充「推理等级」标题提示（保留原版右侧切模型按钮完整可点）
    const viewControls = sliderWrap.closest('[class*="ViewPanel-"]')?.querySelector('[class*="ViewControls-"][data-effort-header="true"]');
    if (viewControls && !viewControls.querySelector('.op-effort-menu-lbl')) {
      const lbl = document.createElement('span');
      lbl.className = 'op-effort-menu-lbl';
      lbl.setAttribute('data-ag-owned', '1');
      lbl.textContent = '推理等级';
      viewControls.prepend(lbl);
    }

    if (effortSliderState.trackEl === track && effortSliderState.inst && effortSliderState.canvasEl?.isConnected) {
      return;
    }

    teardownEffortSlider();
    sliderWrap.classList.add('op-effort-skinned');
    effortSliderState.sliderWrap = sliderWrap;
    effortSliderState.trackEl = track;

    const cv = document.createElement('canvas');
    cv.className = 'op-effort-crystal-cv';
    cv.setAttribute('aria-hidden', 'true');
    cv.setAttribute('data-ag-owned', '1');
    track.prepend(cv);
    effortSliderState.canvasEl = cv;

    const readFillRatio = () => {
      try {
        const tr = track.getBoundingClientRect();
        const th = roleSlider.getBoundingClientRect();
        if (tr.width > 12 && th.width > 4) {
          const cx = th.left + th.width * 0.5;
          return Math.max(0.05, Math.min(0.98, (cx - tr.left) / tr.width));
        }
        const vmin = Number(roleSlider.getAttribute('aria-valuemin') || 0);
        const vmax = Number(roleSlider.getAttribute('aria-valuemax') || 2);
        const vnow = Number(roleSlider.getAttribute('aria-valuenow') || 2);
        const span = Math.max(1, vmax - vmin);
        const norm = Math.max(0, Math.min(1, (vnow - vmin) / span));
        const w = tr.width || 240;
        return Math.max(0.05, Math.min(0.98, (14 + (w - 28) * norm) / w));
      } catch {
        return 0.72;
      }
    };

    const core = G.__agCrystalPrismCore;
    if (!core || typeof core.mountCrystalPrismBar !== 'function') return;

    try {
      effortSliderState.inst = core.mountCrystalPrismBar(cv, {
        reduceMotion: cfg.motionLevel === 'off',
        getState: () => {
          const pal = getActivePalette();
          return {
            isDark: pal.isDark,
            prismStrength: 1,
            accentTone: resolveAccentTone(),
            ambientIntensity: Math.min(1, Math.max(0.25, (Number(cfg.auraIntensity) || 100) / 100)),
            reduceMotion: cfg.motionLevel === 'off',
            hideLock: true,
            fillRatio: readFillRatio(),
          };
        },
      });
    } catch {
      effortSliderState.inst = null;
      return;
    }

    if (!effortSliderState.inst) return;
    effortSliderState.lastValNow = roleSlider.getAttribute('aria-valuenow') || '';
    try { effortSliderState.inst.wake?.(); } catch {}

    const stepLoop = (now) => {
      effortSliderState.raf = 0;
      if (destroyed || !effortSliderState.inst || !cv.isConnected || !sliderWrap.isConnected) {
        teardownEffortSlider();
        return;
      }
      const dt = effortSliderState.lastMs > 0 ? Math.min(0.05, Math.max(0.002, (now - effortSliderState.lastMs) / 1000)) : 0.016;
      effortSliderState.lastMs = now;
      if (effortSliderState.ptrX > -1000) {
        try { effortSliderState.inst.setPointerClient?.(effortSliderState.ptrX, effortSliderState.ptrY); } catch {}
      }
      try { effortSliderState.inst.step?.(dt); } catch {}
      if (!document.hidden && cfg.motionLevel !== 'off') {
        effortSliderState.raf = requestAnimationFrame(stepLoop);
      }
    };
    effortSliderState.lastMs = performance.now();
    effortSliderState.raf = requestAnimationFrame(stepLoop);

    const onMenuPtrMove = (ev) => {
      effortSliderState.ptrX = ev.clientX;
      effortSliderState.ptrY = ev.clientY;
      try { effortSliderState.inst?.setPointerClient?.(ev.clientX, ev.clientY); } catch {}
      if (!effortSliderState.raf) {
        effortSliderState.lastMs = performance.now();
        effortSliderState.raf = requestAnimationFrame(stepLoop);
      }
    };
    sliderWrap.addEventListener('pointermove', onMenuPtrMove, { passive: true });
    sliderWrap.addEventListener('pointerdown', onMenuPtrMove, { passive: true });
    effortSliderState.cleanup = () => {
      sliderWrap.removeEventListener('pointermove', onMenuPtrMove);
      sliderWrap.removeEventListener('pointerdown', onMenuPtrMove);
    };

    // 监听档位变更：唤醒水晶扫光并联动桌宠切换特效 + 刷新底部模型胶囊文字
    if (typeof MutationObserver === 'function') {
      effortSliderState.obs = new MutationObserver(() => {
        const curVal = roleSlider.getAttribute('aria-valuenow') || '';
        if (curVal !== effortSliderState.lastValNow) {
          effortSliderState.lastValNow = curVal;
          try { effortSliderState.inst?.wake?.(); } catch {}
          try {
            const tier = curVal === '2' ? 'high' : curVal === '1' ? 'medium' : 'low';
            mascotHandle?.notify?.('effort-tier', { tier });
          } catch {}
          setTimeout(() => {
            runtimeDataCache.at = 0;
            syncTelemetryHud();
          }, 40);
        }
      });
      effortSliderState.obs.observe(roleSlider, { attributes: true, attributeFilter: ['aria-valuenow'] });
    }
  }

  /**
   * 统一节流 DOM 观察器：
   * 1) 无论皮肤是否启用，始终守护 #op-chatgpt-style 与常驻 Prism DIY 控制入口不被 React 销毁；
   * 2) 仅在 cfg.enabled 开启时扫描气泡/弹窗并同步宠物、液位瓶、底部遥测与水晶推理滑块。
   */
  function startDomObserver() {
    boxSyncObserver?.disconnect?.();
    if (boxSyncTimer) clearTimeout(boxSyncTimer);
    boxSyncObserver = null;
    boxSyncTimer = 0;

    const scheduleScan = () => {
      if (boxSyncScheduled || destroyed) return;
      boxSyncScheduled = true;
      setTimeout(() => {
        boxSyncScheduled = false;
        if (destroyed) return;
        // 常驻自愈：确保样式与 Prism DIY 入口始终挂在页面上
        if (!document.getElementById(IDS.style)) ensureStyle();
        if (!document.getElementById(IDS.fab) || !document.getElementById(IDS.drawer)) {
          mountControlUi();
        }
        if (cfg.enabled) {
          syncPrismBoxes();
          positionMascotStage();
          computeConversationContextMetrics();
          syncTelemetryHud();
          syncEffortSliderInMenu();
        }
      }, 90);
    };

    if (typeof MutationObserver === 'function' && document.body) {
      boxSyncObserver = new MutationObserver((mutations) => {
        if (destroyed) return;
        let needScan = false;
        let checkEffortNow = false;
        const me = cfg.enabled && cfg.springMotionEnabled && cfg.motionLevel !== 'off' ? G.__agMotionEngine : null;
        for (const m of mutations) {
          if (m.type === 'attributes') {
            if (m.attributeName === 'data-state' || m.attributeName === 'data-active') {
              checkEffortNow = true;
            }
            continue;
          }
          if (m.type === 'childList') {
            for (const removed of m.removedNodes || []) {
              if (removed?.id === IDS.fab || removed?.id === IDS.drawer || removed?.id === IDS.style || removed?.id === IDS.telemetryBar) {
                needScan = true;
              }
              if (removed?.querySelector?.('[data-model-picker-power-slider]')) {
                checkEffortNow = true;
              }
            }
          }
          if (m.type !== 'childList' || !m.addedNodes?.length) continue;
          for (const node of m.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.id?.startsWith?.('op-chatgpt-') || node.classList?.contains?.('ag-cs-prism-rim-cv') || node.classList?.contains?.('op-effort-crystal-cv')) continue;
            if (node.matches?.('[role="menu"], [data-model-picker-power-slider]') || node.querySelector?.('[data-model-picker-power-slider]')) {
              checkEffortNow = true;
            }
            needScan = true;
            if (me && typeof me.spring === 'function') {
              const targetCard = node.matches?.('[data-user-message-bubble], [data-local-conversation-final-assistant]')
                ? node
                : node.querySelector?.('[data-user-message-bubble], [data-local-conversation-final-assistant]');
              if (targetCard && (!animatedNodes || !animatedNodes.has(targetCard))) {
                animatedNodes?.add(targetCard);
                try {
                  me.spring(
                    targetCard,
                    [
                      { opacity: 0, transform: 'translateY(10px) scale(0.985)' },
                      { opacity: 1, transform: 'translateY(0) scale(1)' },
                    ],
                    { preset: 'snappy', motionTier: cfg.motionLevel || 'ultra' }
                  );
                } catch {}
              }
            }
          }
        }
        if (checkEffortNow && cfg.enabled) {
          queueMicrotask(() => { if (!destroyed) syncEffortSliderInMenu(); });
        }
        if (needScan) scheduleScan();
      });
      boxSyncObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-state', 'data-active'],
      });
    }

    // 用户点击模型/推理切换按钮后多阶段快速探测，确保菜单动画一帧内即刻挂载水晶滑块
    const onEffortTriggerKick = (e) => {
      if (!cfg.enabled || !cfg.effortSliderEnabled) return;
      if (e.target?.closest?.('button[data-selected-reasoning-effort], .op-tel-model-btn, [data-model-picker-view-toggle]')) {
        queueMicrotask(() => { if (!destroyed) syncEffortSliderInMenu(); });
        for (const ms of [25, 80, 160, 320]) {
          setTimeout(() => { if (!destroyed) syncEffortSliderInMenu(); }, ms);
        }
      }
    };
    document.addEventListener('pointerdown', onEffortTriggerKick, true);
    document.addEventListener('click', onEffortTriggerKick, true);
    cleanups.push(() => {
      document.removeEventListener('pointerdown', onEffortTriggerKick, true);
      document.removeEventListener('click', onEffortTriggerKick, true);
    });

    boxSyncTimer = setInterval(() => {
      if (destroyed) return;
      if (!document.getElementById(IDS.style)) ensureStyle();
      if (!document.getElementById(IDS.fab) || !document.getElementById(IDS.drawer)) {
        mountControlUi();
      }
      if (cfg.enabled) {
        syncPrismBoxes();
        computeConversationContextMetrics();
        syncTelemetryHud();
        syncEffortSliderInMenu();
      }
    }, 1500);
  }

  function syncSmoothCaret() {
    try { smoothCaretCtl?.teardown?.(); } catch {}
    smoothCaretCtl = null;
    if (!cfg.enabled || !cfg.smoothCaret) return;
    const sc = G.__agPrismSmoothCaret;
    if (sc && typeof sc.createSmoothCaretController === 'function') {
      try {
        smoothCaretCtl = sc.createSmoothCaretController(document);
        smoothCaretCtl?.sync?.(false, true, false);
      } catch {
        smoothCaretCtl = null;
      }
    }
  }

  /**
   * 停止选角预览 Canvas 动画（在切换标签或收起抽屉时清理，防止泄露）
   */
  function stopCastPreviewLoop() {
    if (stagePreviewTimer) {
      clearInterval(stagePreviewTimer);
      stagePreviewTimer = 0;
    }
  }

  /**
   * 启动「宠物工坊」中 5 枚动态像素 Canvas 预览动画（展示螃蟹/猫咪/GPT火龙/DeepSeek鲸鱼/迷你蟹）
   */
  function startCastPreviewLoop(drawer) {
    stopCastPreviewLoop();
    if (!drawerOpen || activeTab !== 'mascots') return;
    const art = G.__agDualMascotRig?.mascotArt;
    if (!art) return;

    const canvases = Array.from(drawer.querySelectorAll('.op-cast-cv'));
    if (!canvases.length) return;

    let tick = 0;
    const drawAll = () => {
      if (destroyed || !drawerOpen || activeTab !== 'mascots') {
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
          if (sp === 'minis') {
            art.drawMiniCrab(ctx, 'cowboy', tick % 2 ? 'walk0' : 'walk1', 5, 6, 2);
          } else {
            const kind = sp === 'c' ? 'clawd' : sp === 'k' ? 'cat' : sp === 'd' ? 'dragon' : 'whale';
            art.drawMainActor(ctx, kind, 'walk', tick, 4, 2, 2, {});
          }
        } catch {}
      }
    };
    drawAll();
    stagePreviewTimer = setInterval(drawAll, 160);
  }

  /**
   * 挂载常驻可拖拽的「Prism DIY」入口胶囊按钮与四标签页中文控制中心
   * 支持：边缘自由拖拽并记忆坐标、Alt+P 一键唤起/收起、Esc/点空白收起、React 卸载自愈
   */
  function mountControlUi() {
    if (controlUiHandle && document.getElementById(IDS.fab) && document.getElementById(IDS.drawer)) {
      controlUiHandle.syncFabBadge?.();
      return controlUiHandle;
    }

    document.getElementById(IDS.fab)?.remove?.();
    document.getElementById(IDS.drawer)?.remove?.();

    const fab = document.createElement('button');
    fab.id = IDS.fab;
    fab.type = 'button';
    fab.title = 'Prism DIY 控制中心（可拖拽 · 快捷键 Alt+P）';
    fab.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><line x1="12" y1="22" x2="12" y2="8.5"/><polyline points="22 8.5 12 8.5 2 8.5"/></svg><span class="op-fab-lbl">Prism DIY</span>`;
    document.body.appendChild(fab);

    const drawer = document.createElement('div');
    drawer.id = IDS.drawer;
    document.body.appendChild(drawer);

    // 同步按钮文字与状态样式（皮肤关闭时展示「Prism DIY · 已关」，提醒并确保用户随时点回）
    const syncFabBadge = () => {
      const lbl = fab.querySelector('.op-fab-lbl');
      if (lbl) lbl.textContent = cfg.enabled ? 'Prism DIY' : 'Prism DIY · 已关';
      fab.classList.toggle('is-disabled', !cfg.enabled);
      fab.classList.toggle('is-open', drawerOpen);
    };

    // 读取并应用保存的按钮坐标（自动钳位到当前视口范围内，防止拖出屏幕）
    const applyFabPosition = (rawPos, save = false) => {
      const vw = Math.max(320, G.innerWidth || 1280);
      const vh = Math.max(240, G.innerHeight || 800);
      if (rawPos && Number.isFinite(rawPos.left) && Number.isFinite(rawPos.top)) {
        const fw = fab.offsetWidth || 112;
        const fh = fab.offsetHeight || 36;
        const left = Math.round(Math.max(8, Math.min(vw - fw - 8, rawPos.left)));
        const top = Math.round(Math.max(8, Math.min(vh - fh - 8, rawPos.top)));
        fab.style.setProperty('left', `${left}px`, 'important');
        fab.style.setProperty('top', `${top}px`, 'important');
        fab.style.setProperty('right', 'auto', 'important');
        fab.style.setProperty('bottom', 'auto', 'important');
        if (save) {
          try { localStorage.setItem(FAB_POS_KEY, JSON.stringify({ left, top })); } catch {}
        }
      } else {
        fab.style.removeProperty('left');
        fab.style.removeProperty('top');
        fab.style.setProperty('right', '18px', 'important');
        fab.style.setProperty('bottom', '16px', 'important');
      }
    };

    try {
      const savedPosRaw = localStorage.getItem(FAB_POS_KEY);
      if (savedPosRaw) applyFabPosition(JSON.parse(savedPosRaw), false);
      else applyFabPosition(null, false);
    } catch {
      applyFabPosition(null, false);
    }

    // 无论 FAB 被拖到窗口哪一侧，智能定位抽屉使其始终完整落在屏幕内
    const positionDrawer = () => {
      const vw = Math.max(400, G.innerWidth || 1280);
      const vh = Math.max(320, G.innerHeight || 800);
      const rect = fab.getBoundingClientRect();
      const dw = Math.min(376, vw - 24);
      const dh = Math.min(drawer.offsetHeight || 480, Math.round(vh * 0.82));
      let left = rect.right - dw;
      if (left < 12) left = rect.left;
      left = Math.max(12, Math.min(vw - dw - 12, left));
      let top = rect.top - dh - 10;
      if (top < 12) top = rect.bottom + 10;
      top = Math.max(12, Math.min(vh - dh - 12, top));
      drawer.style.setProperty('left', `${Math.round(left)}px`, 'important');
      drawer.style.setProperty('top', `${Math.round(top)}px`, 'important');
      drawer.style.setProperty('right', 'auto', 'important');
      drawer.style.setProperty('bottom', 'auto', 'important');
    };

    syncFabBadge();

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
      const roster = readRoster();
      const castMeta = [
        { key: 'c', label: '小螃蟹' },
        { key: 'k', label: '小猫咪' },
        { key: 'd', label: 'GPT 火龙' },
        { key: 'w', label: '鲸鱼' },
        { key: 'minis', label: '迷你蟹群' },
      ];

      let bodyHtml = '';
      if (activeTab === 'appearance') {
        bodyHtml = `
          <div class="op-preset-bar">
            <button type="button" data-op-scene="ultra">✨ 极致视觉</button>
            <button type="button" data-op-scene="focus">🎯 专注模式</button>
            <button type="button" data-op-scene="eco">🔋 轻量省电</button>
          </div>
          ${rowChk('enabled', '启用 Obsidian Prism 皮肤引擎')}
          <div class="op-row">
            <label>明暗光学配色</label>
            <select data-op-key="palette">
              ${Object.entries(PALETTES).map(([k, v]) => `<option value="${k}" ${cfg.palette === k ? 'selected' : ''}>${v.name}</option>`).join('')}
            </select>
          </div>
          <div class="op-row">
            <label>极光色彩风格</label>
            <select data-op-key="darkAuraStyle">
              <option value="neon" ${cfg.darkAuraStyle === 'neon' ? 'selected' : ''}>Neon 霓虹</option>
              <option value="prism" ${cfg.darkAuraStyle === 'prism' ? 'selected' : ''}>Prism 全彩棱镜</option>
            </select>
          </div>
          <div class="op-row">
            <label>极光亮度档位</label>
            <select data-op-key="darkAura">
              <option value="vivid" ${cfg.darkAura === 'vivid' ? 'selected' : ''}>炫彩 Vivid</option>
              <option value="balanced" ${cfg.darkAura === 'balanced' ? 'selected' : ''}>均衡 Balanced</option>
              <option value="subtle" ${cfg.darkAura === 'subtle' ? 'selected' : ''}>柔和 Subtle</option>
            </select>
          </div>
          <div class="op-row">
            <label>交互高光色调</label>
            <select data-op-key="accentTone">
              <option value="follow" ${cfg.accentTone === 'follow' ? 'selected' : ''}>跟随当前配色</option>
              <option value="cobalt" ${cfg.accentTone === 'cobalt' ? 'selected' : ''}>钴蓝流光</option>
              <option value="iris" ${cfg.accentTone === 'iris' ? 'selected' : ''}>鸢尾紫极光</option>
              <option value="amber" ${cfg.accentTone === 'amber' ? 'selected' : ''}>暖金琥珀</option>
              <option value="mono" ${cfg.accentTone === 'mono' ? 'selected' : ''}>极简银白</option>
            </select>
          </div>
          <div class="op-row">
            <label>容器圆角风格</label>
            <select data-op-key="cornerStyle">
              <option value="balanced" ${cfg.cornerStyle === 'balanced' ? 'selected' : ''}>均衡标准</option>
              <option value="soft" ${cfg.cornerStyle === 'soft' ? 'selected' : ''}>大圆角柔润</option>
              <option value="sharp" ${cfg.cornerStyle === 'sharp' ? 'selected' : ''}>利落微圆角</option>
            </select>
          </div>
          ${rowRange('bgFrostBlur', '背景毛玻璃柔化', 0, 20, 'px')}
          ${rowRange('glassOpacity', '卡片毛玻璃浓度', 22, 92, '%')}
          ${rowRange('glassBlur', '卡片毛玻璃模糊度', 0, 32, 'px')}
        `;
      } else if (activeTab === 'motion') {
        bodyHtml = `
          <div class="op-row">
            <label>全局动效等级</label>
            <select data-op-key="motionLevel">
              <option value="ultra" ${cfg.motionLevel === 'ultra' ? 'selected' : ''}>Ultra 满血高帧</option>
              <option value="standard" ${cfg.motionLevel === 'standard' ? 'selected' : ''}>Standard 标准</option>
              <option value="subtle" ${cfg.motionLevel === 'subtle' ? 'selected' : ''}>Subtle 轻量</option>
              <option value="off" ${cfg.motionLevel === 'off' ? 'selected' : ''}>Off 纯静</option>
            </select>
          </div>
          ${rowRange('auraIntensity', '霓虹极光与字符波场强度', 0, 100, '%')}
          ${rowChk('rippleEnabled', '流体字符波场水波')}
          ${rowChk('waterRingEnabled', '2D 液态水波光环')}
          ${rowChk('liftoffBurstEnabled', '发送消息起飞脉冲')}
          ${rowChk('hoverFlashEnabled', '对话框 300Hz 靠近闪光')}
          ${rowChk('prismRimEnabled', '输入框常驻流光边框')}
          ${rowChk('springMotionEnabled', '物理弹簧微交互与入场')}
          ${rowChk('streamFadeEnabled', '流式回复文字渐显')}
          ${rowChk('smoothCaret', '输入平滑跟随光标')}
          ${rowChk('vialEnabled', '右下角 GPU 物理液位瓶')}
          ${rowChk('effortSliderEnabled', '模型菜单水晶棱镜推理滑块')}
          ${rowChk('telemetryHudEnabled', '底部配额 / 速率 / 上下文状态条')}
          ${rowChk('contextMenuEnabled', '黑曜石玻璃右键菜单')}
        `;
      } else if (activeTab === 'mascots') {
        bodyHtml = `
          <div style="font-size:11.5px;color:#94a3b8;margin-bottom:4px;">点击下方槽位单独开关各只宠物（最多 4 只主宠 + 迷你蟹群）：</div>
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
            <button type="button" data-op-mascot-preset="r:d1">只要火龙</button>
            <button type="button" data-op-mascot-preset="r:w1">只要鲸鱼</button>
            <button type="button" data-op-mascot-preset="off">全部隐藏</button>
          </div>
          <div class="op-btn-row" style="margin-top:8px;">
            <button type="button" style="flex:1" data-op-mascot-act="feed-donut">🍩 喂甜甜圈</button>
            <button type="button" style="flex:1" data-op-mascot-act="feed-coffee">☕ 喂咖啡</button>
            <button type="button" style="flex:1" data-op-mascot-act="poke">✨ 集体戳一戳</button>
          </div>
          <div class="op-row" style="margin-top:10px;">
            <label>桌面栖息地道具</label>
            <select data-op-key="habitatMode">
              ${Object.entries(HABITAT_LABELS).map(([k, v]) => `<option value="${k}" ${cfg.habitatMode === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
          <div class="op-hint">小火龙、小鲸鱼、小螃蟹、小猫咪全都支持：左键单击戳跳、拖起来甩飞弹跳、打字同步点头记笔记，输“？”会歪头、“！”会惊喜跳起来！</div>
        `;
      } else {
        bodyHtml = `
          <div class="op-row">
            <label>对话正文排版字体</label>
            <select data-op-key="chatFont">
              <option value="default" ${cfg.chatFont === 'default' ? 'selected' : ''}>默认官方字体</option>
              <option value="system-sans" ${cfg.chatFont === 'system-sans' ? 'selected' : ''}>系统无衬线 UI</option>
              <option value="noto-sans" ${cfg.chatFont === 'noto-sans' ? 'selected' : ''}>思源黑体</option>
              <option value="inter" ${cfg.chatFont === 'inter' ? 'selected' : ''}>Inter 现代体</option>
              <option value="harmony" ${cfg.chatFont === 'harmony' ? 'selected' : ''}>鸿蒙黑体</option>
              <option value="custom" ${cfg.chatFont === 'custom' ? 'selected' : ''}>自定义字体名…</option>
            </select>
          </div>
          ${cfg.chatFont === 'custom' ? `<div class="op-row"><label>自定义正文字体</label><input type="text" style="width:150px" placeholder="如 PingFang SC" value="${cfg.chatFontCustom || ''}" data-op-key="chatFontCustom"></div>` : ''}
          <div class="op-row">
            <label>代码块等宽字体</label>
            <select data-op-key="codeFont">
              <option value="default" ${cfg.codeFont === 'default' ? 'selected' : ''}>默认等宽</option>
              <option value="jetbrains" ${cfg.codeFont === 'jetbrains' ? 'selected' : ''}>JetBrains Mono</option>
              <option value="cascadia" ${cfg.codeFont === 'cascadia' ? 'selected' : ''}>Cascadia Code</option>
              <option value="sfmono" ${cfg.codeFont === 'sfmono' ? 'selected' : ''}>SF Mono</option>
              <option value="custom" ${cfg.codeFont === 'custom' ? 'selected' : ''}>自定义字体名…</option>
            </select>
          </div>
          ${cfg.codeFont === 'custom' ? `<div class="op-row"><label>自定义代码字体</label><input type="text" style="width:150px" placeholder="如 Fira Code" value="${cfg.codeFontCustom || ''}" data-op-key="codeFontCustom"></div>` : ''}
          ${rowChk('codeLigatures', '启用编程代码连字')}
          ${rowChk('sidebarRestyle', '左侧栏毛玻璃美化')}
          ${rowChk('sidebarCompact', '左侧栏紧凑行高')}
          ${rowRange('wallpaperOpacity', '自定义壁纸透明度', 0, 100, '%')}
          ${rowRange('wallpaperBlur', '自定义壁纸模糊', 0, 20, 'px')}
          ${rowRange('wallpaperDim', '自定义壁纸压暗', 0, 80, '%')}
          <div class="op-btn-row">
            <button type="button" class="op-btn-primary" data-op-act="pick-wp">上传图片/视频壁纸</button>
            <button type="button" data-op-act="clear-wp">清除壁纸</button>
          </div>
          <div class="op-btn-row">
            <button type="button" style="flex:1" data-op-act="reset">全部恢复默认参数</button>
          </div>
          <!-- 内置开源协议与上游光学引擎致谢卡片（GPL-3.0 合规署名） -->
          <div style="margin-top:8px;padding:9px 10px;border-radius:10px;background:rgba(15,23,42,0.52);border:1px solid rgba(148,163,184,0.22);">
            <div style="font-size:11.5px;font-weight:700;color:#e2e8f0;margin-bottom:4px;">关于与开源致谢 · GPL-3.0</div>
            <div style="font-size:10.5px;line-height:1.55;color:#94a3b8;">
              独立社区衍生项目（非官方分支），核心光学与桌宠引擎衍生自 <a href="https://github.com/RMvdesi/obsidian-prism" target="_blank" rel="noopener noreferrer" style="color:#67e8f9;text-decoration:underline;">RMvdesi/obsidian-prism</a>，同步致谢 <code style="color:#cbd5e1;">0DNANCY</code>、<code style="color:#cbd5e1;">ATtacK030130</code>、<code style="color:#cbd5e1;">LLYSH-HANNARI</code>、<code style="color:#cbd5e1;">yiheng8023</code>、<code style="color:#cbd5e1;">wp3171216237</code> 等上游社区开源贡献者（详见随包 <code style="color:#cbd5e1;">THIRD_PARTY_NOTICES.md</code>）。
            </div>
          </div>
        `;
      }

      drawer.innerHTML = `
        <div class="op-hdr">
          <span class="op-title">Obsidian Prism · ChatGPT <small style="opacity:.65;font-weight:400">(Alt+P)</small></span>
          <button type="button" data-op-act="close">收起</button>
        </div>
        <div class="op-tabs">
          <button type="button" class="op-tab ${activeTab === 'appearance' ? 'is-active' : ''}" data-op-tab="appearance">外观</button>
          <button type="button" class="op-tab ${activeTab === 'motion' ? 'is-active' : ''}" data-op-tab="motion">动效</button>
          <button type="button" class="op-tab ${activeTab === 'mascots' ? 'is-active' : ''}" data-op-tab="mascots">宠物工坊</button>
          <button type="button" class="op-tab ${activeTab === 'typography' ? 'is-active' : ''}" data-op-tab="typography">字体壁纸</button>
        </div>
        ${bodyHtml}
        <input type="file" id="op-wp-file-input" accept="image/*,video/mp4,video/webm" style="display:none">
      `;

      if (drawerOpen && activeTab === 'mascots') {
        startCastPreviewLoop(drawer);
      }
    };

    renderDrawer();

    // 各子模块分别 try/catch 隔离，防止某一个视觉模块报错阻塞面板关闭或按钮点击
    const safeRun = (fn) => {
      try { fn(); } catch {}
    };

    const applyAndRefreshAll = () => {
      safeRun(syncRootAttributes);
      safeRun(ensureStyle);
      safeRun(syncFabBadge);
      safeRun(syncFrostVeil);
      safeRun(syncMascotStage);
      safeRun(syncPrismRimController);
      safeRun(syncMotionEngine);
      safeRun(syncSmoothCaret);
      safeRun(syncVialWidget);
      safeRun(syncTelemetryHud);
      safeRun(syncEffortSliderInMenu);
      safeRun(mountContextMenu);
      safeRun(syncWallpaperLayer);
    };

    // 统一面板状态机：每次切换前清理未完成 WAAPI 动画与残留行内样式，杜绝卡死状态
    const setDrawerOpen = (nextOpen) => {
      const target = Boolean(nextOpen);
      try {
        drawer.getAnimations?.().forEach((anim) => anim.cancel());
      } catch {}
      drawer.style.opacity = '';
      drawer.style.transform = '';

      drawerOpen = target;
      drawer.classList.toggle('op-open', drawerOpen);
      syncFabBadge();

      if (drawerOpen) {
        renderDrawer();
        positionDrawer();
        if (activeTab === 'mascots') startCastPreviewLoop(drawer);
        if (cfg.enabled && cfg.springMotionEnabled) {
          try {
            G.__agMotionEngine?.spring?.(
              drawer,
              [
                { opacity: 0, transform: 'translateY(10px) scale(0.96)' },
                { opacity: 1, transform: 'translateY(0) scale(1)' },
              ],
              { preset: 'snappy', motionTier: cfg.motionLevel || 'ultra' }
            );
          } catch {}
        }
      } else {
        stopCastPreviewLoop();
      }
    };

    // 边缘拖拽 + 防误触点击（移动 >= 5px 识别为拖拽；< 5px 识别为点击开关）
    let dragState = null;
    let suppressNextClick = false;
    const onFabPointerDown = (e) => {
      if (e.button !== 0) return;
      const rect = fab.getBoundingClientRect();
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        moved: false,
      };
      try { fab.setPointerCapture?.(e.pointerId); } catch {}
    };
    const onFabPointerMove = (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) >= 5) {
        dragState.moved = true;
        fab.classList.add('is-dragging');
      }
      if (dragState.moved) {
        applyFabPosition({ left: dragState.origLeft + dx, top: dragState.origTop + dy }, false);
        if (drawerOpen) positionDrawer();
      }
    };
    const onFabPointerEnd = (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const wasMoved = dragState.moved;
      try { fab.releasePointerCapture?.(e.pointerId); } catch {}
      fab.classList.remove('is-dragging');
      if (wasMoved) {
        suppressNextClick = true;
        const rect = fab.getBoundingClientRect();
        applyFabPosition({ left: rect.left, top: rect.top }, true);
        if (drawerOpen) positionDrawer();
        setTimeout(() => { suppressNextClick = false; }, 60);
      }
      dragState = null;
    };
    const onFabClick = (e) => {
      e.stopPropagation();
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      setDrawerOpen(!drawerOpen);
    };

    fab.addEventListener('pointerdown', onFabPointerDown);
    fab.addEventListener('pointermove', onFabPointerMove);
    fab.addEventListener('pointerup', onFabPointerEnd);
    fab.addEventListener('pointercancel', onFabPointerEnd);
    fab.addEventListener('click', onFabClick);

    const onWindowResize = () => {
      try {
        const saved = localStorage.getItem(FAB_POS_KEY);
        if (saved) applyFabPosition(JSON.parse(saved), true);
      } catch {}
      if (drawerOpen) positionDrawer();
    };
    const onDocPointerDown = (e) => {
      if (!drawerOpen) return;
      if (drawer.contains(e.target) || fab.contains(e.target)) return;
      setDrawerOpen(false);
    };
    const onDocKeyDown = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyP' || String(e.key).toLowerCase() === 'p')) {
        e.preventDefault();
        setDrawerOpen(!drawerOpen);
        return;
      }
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    G.addEventListener('resize', onWindowResize);
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeyDown);
    cleanups.push(() => {
      fab.removeEventListener('pointerdown', onFabPointerDown);
      fab.removeEventListener('pointermove', onFabPointerMove);
      fab.removeEventListener('pointerup', onFabPointerEnd);
      fab.removeEventListener('pointercancel', onFabPointerEnd);
      fab.removeEventListener('click', onFabClick);
      G.removeEventListener('resize', onWindowResize);
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('keydown', onDocKeyDown);
    });

    const onDrawerInput = (e) => {
      const target = e.target;
      const key = target?.getAttribute?.('data-op-key');
      if (!key) return;
      const val = target.type === 'checkbox' ? Boolean(target.checked) : target.type === 'range' ? Number(target.value) : target.value;
      cfg[key] = val;
      saveConfig(cfg);

      if (key === 'habitatMode') {
        try { mascotHandle?.setHabitatPreview?.(val); } catch {}
        return;
      }

      syncRootAttributes();
      ensureStyle();
      syncFrostVeil();

      if (key === 'chatFont' || key === 'codeFont') renderDrawer();
      if (key === 'enabled') applyAndRefreshAll();
      else {
        if (key === 'motionLevel' || key === 'hoverFlashEnabled' || key === 'palette' || key === 'accentTone' || key === 'auraIntensity') {
          syncPrismRimController();
        }
        if (key === 'motionLevel' || key === 'springMotionEnabled') syncMotionEngine();
        if (key === 'smoothCaret') syncSmoothCaret();
        if (key === 'vialEnabled') syncVialWidget();
        if (key === 'telemetryHudEnabled') {
          if (cfg.telemetryHudEnabled) {
            startTelemetrySampler();
            syncTelemetryHud();
          } else {
            teardownTelemetryHud();
          }
        }
        if (key === 'effortSliderEnabled') syncEffortSliderInMenu();
        if (key === 'contextMenuEnabled') mountContextMenu();
        if (key === 'palette') vialHandle?.wake?.();
      }
      if (target.type === 'range') {
        const valSpan = target.previousElementSibling?.querySelector('.op-val');
        if (valSpan) valSpan.textContent = key.includes('Blur') ? `${val}px` : `${val}%`;
      }
    };
    drawer.addEventListener('input', onDrawerInput);
    drawer.addEventListener('change', onDrawerInput);

    const onDrawerClick = async (e) => {
      const tabBtn = e.target?.closest?.('[data-op-tab]');
      if (tabBtn) {
        activeTab = tabBtn.getAttribute('data-op-tab') || 'appearance';
        renderDrawer();
        return;
      }

      const sceneBtn = e.target?.closest?.('[data-op-scene]');
      if (sceneBtn) {
        const sc = sceneBtn.getAttribute('data-op-scene');
        if (sc === 'ultra') {
          Object.assign(cfg, {
            enabled: true, motionLevel: 'ultra', rippleEnabled: true, waterRingEnabled: true,
            liftoffBurstEnabled: true, hoverFlashEnabled: true, prismRimEnabled: true, springMotionEnabled: true,
            streamFadeEnabled: true, smoothCaret: true, vialEnabled: true, mascot: cfg.mascot === 'off' ? 'quad-minis' : cfg.mascot,
          });
        } else if (sc === 'focus') {
          Object.assign(cfg, {
            enabled: true, motionLevel: 'subtle', rippleEnabled: false, waterRingEnabled: false,
            liftoffBurstEnabled: false, hoverFlashEnabled: true, prismRimEnabled: false, springMotionEnabled: false,
            streamFadeEnabled: false, vialEnabled: true, mascot: 'off',
          });
        } else if (sc === 'eco') {
          Object.assign(cfg, {
            enabled: true, motionLevel: 'off', rippleEnabled: false, waterRingEnabled: false,
            liftoffBurstEnabled: false, hoverFlashEnabled: false, prismRimEnabled: false, springMotionEnabled: false,
            streamFadeEnabled: false, vialEnabled: false, mascot: 'off',
          });
        }
        saveConfig(cfg);
        applyAndRefreshAll();
        renderDrawer();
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
        return;
      }

      const mPreBtn = e.target?.closest?.('[data-op-mascot-preset]');
      if (mPreBtn) {
        cfg.mascot = normalizeMascotSpec(mPreBtn.getAttribute('data-op-mascot-preset'));
        saveConfig(cfg);
        syncMascotStage();
        renderDrawer();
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

      const act = e.target?.closest?.('[data-op-act]')?.getAttribute?.('data-op-act');
      if (!act) return;
      if (act === 'close') {
        setDrawerOpen(false);
      } else if (act === 'pick-wp') {
        const fi = drawer.querySelector('#op-wp-file-input');
        if (fi) {
          fi.onchange = async () => {
            const file = fi.files?.[0];
            if (!file) return;
            const rec = { blob: file, mime: file.type || 'image/png', name: file.name || 'wallpaper' };
            if (!rec.mime.startsWith('video/') && file.size < 8 * 1024 * 1024) {
              rec.dataUrl = await new Promise((res) => {
                const fr = new FileReader();
                fr.onload = () => res(typeof fr.result === 'string' ? fr.result : '');
                fr.onerror = () => res('');
                fr.readAsDataURL(file);
              });
            }
            await idbSaveWallpaper(rec);
            await syncWallpaperLayer();
          };
          fi.click();
        }
      } else if (act === 'clear-wp') {
        await idbClearWallpaper();
        await syncWallpaperLayer();
      } else if (act === 'reset') {
        cfg = { ...DEFAULT_CONFIG };
        saveConfig(cfg);
        applyAndRefreshAll();
        renderDrawer();
      }
    };
    drawer.addEventListener('click', onDrawerClick);
    cleanups.push(() => {
      drawer.removeEventListener('input', onDrawerInput);
      drawer.removeEventListener('change', onDrawerInput);
      drawer.removeEventListener('click', onDrawerClick);
    });

    controlUiHandle = {
      openPanel: () => setDrawerOpen(true),
      closePanel: () => setDrawerOpen(false),
      togglePanel: () => setDrawerOpen(!drawerOpen),
      syncFabBadge,
    };
    return controlUiHandle;
  }

  /**
   * 完整卸载清理，确保随时还原干净官方界面或热重装零泄漏
   */
  function teardown() {
    destroyed = true;
    controlUiHandle = null;
    stopCastPreviewLoop();
    if (typeof ctxMenuCleanup === 'function') {
      try { ctxMenuCleanup(); } catch {}
      ctxMenuCleanup = null;
    }
    if (auraRaf) cancelAnimationFrame(auraRaf);
    if (rippleRaf) cancelAnimationFrame(rippleRaf);
    if (mascotPosTimer) clearInterval(mascotPosTimer);
    if (boxSyncTimer) clearInterval(boxSyncTimer);
    try { mascotStageRo?.disconnect?.(); } catch {}
    try { boxSyncObserver?.disconnect?.(); } catch {}
    try { auraHandle?.dispose?.(); } catch {}
    try { glyphField?.dispose?.(); } catch {}
    try { mascotHandle?.dispose?.(); } catch {}
    try { vialHandle?.dispose?.(); } catch {}
    try { prismRimCtl?.teardown?.(); } catch {}
    try { motionBinding?.unbind?.(); } catch {}
    try { smoothCaretCtl?.teardown?.(); } catch {}
    try { teardownTelemetryHud(); } catch {}
    try { teardownEffortSlider(); } catch {}
    if (currentWallpaperUrl) {
      try { URL.revokeObjectURL(currentWallpaperUrl); } catch {}
      currentWallpaperUrl = '';
    }
    while (cleanups.length) {
      try { cleanups.pop()(); } catch {}
    }
    document.querySelectorAll('[data-ag-cs-prism-box="1"]').forEach((el) => {
      el.removeAttribute('data-ag-cs-prism-box');
      el.removeAttribute('data-ag-cs-prism-mirror');
      el.classList.remove('surface-composer-card');
    });
    const html = document.documentElement;
    if (html) {
      for (const a of ['data-ag-cs-style', 'data-ag-cs-ignore-rm', 'data-ag-cs-motion', 'data-ag-cs-ambient', 'data-ag-cs-palette', 'data-ag-cs-light-preset', 'data-ag-cs-accent', 'data-ag-cs-dark-aura-style']) {
        html.removeAttribute(a);
      }
    }
    for (const id of Object.values(IDS)) {
      try { document.getElementById(id)?.remove?.(); } catch {}
    }
  }

  function boot() {
    if (!document.body) {
      setTimeout(boot, 50);
      return;
    }
    syncRootAttributes();
    ensureStyle();
    syncWallpaperLayer();
    mountAuraAndVialLoop();
    mountRippleAndWaterCanvases();
    syncFrostVeil();
    computeConversationContextMetrics();
    syncVialWidget();
    syncMascotStage();
    syncPrismRimController();
    syncMotionEngine();
    syncSmoothCaret();
    mountContextMenu();
    startDomObserver();
    startTelemetrySampler();
    syncTelemetryHud();
    syncEffortSliderInMenu();
    mountControlUi();
  }

  boot();

  G.__opChatgptPrismCtl = {
    version: '3.1.0',
    getConfig: () => ({ ...cfg }),
    resync: () => {
      if (cfg.enabled) {
        syncPrismBoxes();
        positionMascotStage();
        computeConversationContextMetrics();
        prismRimCtl?.rescanNow?.();
      }
      controlUiHandle?.syncFabBadge?.();
    },
    openPanel: () => controlUiHandle?.openPanel?.(),
    closePanel: () => controlUiHandle?.closePanel?.(),
    togglePanel: () => controlUiHandle?.togglePanel?.(),
    emitWaterRings,
    triggerMascotAction,
    teardown,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

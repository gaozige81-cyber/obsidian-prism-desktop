using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace ObsidianPrismGlobal
{
    /// <summary>
    /// 前端上报的可交互热区矩形（物理像素坐标，相对于叠层窗体左上角）
    /// </summary>
    public class HitRect
    {
        public double x { get; set; }
        public double y { get; set; }
        public double w { get; set; }
        public double h { get; set; }
        public string kind { get; set; }
    }

    /// <summary>
    /// 宿主侧持久化的全局规则与系统配置（保存于 state\host-config.json）
    /// </summary>
    public class HostConfig
    {
        public bool paused { get; set; }
        public bool autoSkipNativePrism { get; set; }
        public bool autoHideFullscreen { get; set; }
        public bool desktopUnderIcons { get; set; }
        public bool glassEnabled { get; set; }
        public int glassOpacity { get; set; }
        public string revealWallpaperFile { get; set; }
        public string revealWallpaperName { get; set; }
        public List<string> excludedApps { get; set; }
        public List<string> rimOnlyApps { get; set; }

        public HostConfig()
        {
            paused = false;
            autoSkipNativePrism = true;
            autoHideFullscreen = true;
            desktopUnderIcons = true;
            glassEnabled = false;
            glassOpacity = 93;
            revealWallpaperFile = "";
            revealWallpaperName = "";
            excludedApps = new List<string>();
            rimOnlyApps = new List<string>();
        }
    }

    /// <summary>
    /// Obsidian Prism Global 全桌面透明动效宿主窗体：
    /// 1. 覆盖主屏 WorkingArea（避开任务栏），通过 DWM 无边框拓展实现真正 8-bit Alpha 透明叠层；
    /// 2. 10ms 高频追踪系统前台活动窗口、壳层/桌面状态、全屏独占隐身、原生 Prism 避让与应用规则；
    /// 3. 空白区域 100% 鼠标穿透，光标悬停宠物/液位瓶/Prism DIY 浮标/抽屉时瞬时解锁交互；
    /// 4. 穿透模式下同步广播移动、左键与右键坐标，支持全局热键 Ctrl+Alt+P / Ctrl+Alt+O 与系统遥测。
    /// </summary>
    public class GlobalOverlayForm : Form
    {
        // Win32 窗口扩展样式与消息常量
        private const int GWL_EXSTYLE = -20;
        private const int GWL_STYLE = -16;
        private const int WS_CAPTION = 0x00C00000;
        private const int WS_CHILD = 0x40000000;
        private const int WS_CLIPSIBLINGS = 0x04000000;
        private const int WS_CLIPCHILDREN = 0x02000000;
        private const int WS_VISIBLE = 0x10000000;
        private const int WS_POPUP = unchecked((int)0x80000000);
        private const int WS_THICKFRAME = 0x00040000;
        private const int WS_MINIMIZEBOX = 0x00020000;
        private const int WS_MAXIMIZEBOX = 0x00010000;
        private const int WS_SYSMENU = 0x00080000;
        private const int WS_EX_TRANSPARENT = 0x00000020;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_LAYERED = 0x00080000;
        private const int WS_EX_APPWINDOW = 0x00040000;
        private const int WS_EX_NOACTIVATE = 0x08000000;
        private const int WS_EX_NOREDIRECTIONBITMAP = 0x00200000;
        private const uint LWA_ALPHA = 0x00000002;
        private const uint SMTO_NORMAL = 0x0000;
        private const uint GA_ROOT = 2;

        private const uint SPI_SETDESKWALLPAPER = 0x0014;
        private const uint SPIF_UPDATEINIFILE = 0x01;
        private const uint SPIF_SENDCHANGE = 0x02;

        private const int GW_HWNDNEXT = 2;
        private const int GW_HWNDPREV = 3;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOZORDER = 0x0004;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_FRAMECHANGED = 0x0020;
        private const uint SWP_SHOWWINDOW = 0x0040;
        private const int SW_HIDE = 0;
        private const int SW_SHOWNOACTIVATE = 4;

        private const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
        private const int DWMWA_CLOAKED = 14;
        private const int VK_LBUTTON = 0x01;
        private const int VK_RBUTTON = 0x02;

        // 全局快捷键常量：Ctrl + Alt + P（开关面板）、Ctrl + Alt + K（暂停/恢复特效，避免与输入法/桌面冲突）
        private const int WM_HOTKEY = 0x0312;
        private const int HOTKEY_TOGGLE_DRAWER = 1;
        private const int HOTKEY_TOGGLE_PAUSE = 2;
        private const uint MOD_ALT = 0x0001;
        private const uint MOD_CONTROL = 0x0002;
        private const uint MOD_NOREPEAT = 0x4000;
        private const uint VK_K = 0x4B;
        private const uint VK_P = 0x50;

        private const string AUTOSTART_REG_PATH = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string AUTOSTART_VALUE_NAME = "ObsidianPrismGlobal";

        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

        // 壳层与桌面/动态壁纸/输入法进程名（不套窗口边框、不启用实验性窗口半透、不触发全屏隐身，保留桌宠与水波）
        private static readonly HashSet<string> SHELL_PROCESSES = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "explorer", "progman", "workerw", "shellexperiencehost",
            "startmenuexperiencehost", "searchhost", "searchapp",
            "screenclippinghost", "lockapp", "taskswitching", "applicationframehost",
            "shellhost", "widgets", "widgetboard",
            "wallpaper32", "wallpaper64", "webwallpaper32", "ui32",
            "wallpaperservice32", "desktopwindowxaml",
            "wetype_renderer", "wetype_update", "wetype_server", "wetype_service",
            "ChsIME", "TextInputHost", "ctfmon"
        };

        // 临时性系统壳层/快捷设置/通知/输入法进程名（获焦时不覆盖上一个真实活动窗口，防止网易云等应用出现多余框或宠物错位）
        private static readonly HashSet<string> TRANSIENT_SHELL_PROCESSES = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "ShellHost", "ShellExperienceHost", "StartMenuExperienceHost",
            "SearchHost", "SearchApp", "Widgets", "WidgetBoard",
            "LockApp", "ScreenClippingHost", "TextInputHost", "ChsIME", "ctfmon",
            "wetype_renderer", "wetype_update", "wetype_server", "wetype_service"
        };

        // 临时性系统壳层/浮层窗口类名（获焦时同样不覆盖真实活动窗口）
        private static readonly HashSet<string> TRANSIENT_SHELL_CLASSES = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Shell_TrayWnd", "Shell_SecondaryTrayWnd",
            "NotifyIconOverflowWindow", "TopLevelWindowForOverflowXamlIsland",
            "Windows.UI.Core.CoreWindow", "Xaml_WindowedPopupClass",
            "XamlExplorerHostIslandWindow", "ControlCenterWindow",
            "TaskListThumbnailWnd", "MultitaskingViewFrame", "ForegroundStaging", "#32768"
        };

        // 常见输入法进程名（用于判断光标是否在输入法选词框或状态栏上，支持自选点击水波过滤）
        private static readonly HashSet<string> IME_PROCESSES = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "wetype_renderer", "wetype_update", "wetype_server", "wetype_service",
            "ChsIME", "TextInputHost", "ctfmon", "InputApp",
            "SogouCloud", "SGTool", "SogouPY", "BaiduIME", "QQPY", "iFlyIME", "WeaselServer"
        };

        // 壳层窗口类名（即便属于 explorer.exe 的文件夹窗口也能与桌面/任务栏区分开）
        private static readonly HashSet<string> SHELL_WINDOW_CLASSES = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd",
            "SHELLDLL_DefView", "SysListView32", "FolderView",
            "NotifyIconOverflowWindow", "TopLevelWindowForOverflowXamlIsland",
            "Windows.UI.Core.CoreWindow", "MultitaskingViewFrame", "TaskListThumbnailWnd"
        };

        // 已原生运行 Obsidian Prism 的应用进程名（默认自动避让防止双重宠物与波场叠加）
        private static readonly HashSet<string> NATIVE_PRISM_PROCESSES = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "antigravity", "chatgpt"
        };

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT
        {
            public int X;
            public int Y;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MARGINS
        {
            public int cxLeftWidth;
            public int cxRightWidth;
            public int cyTopHeight;
            public int cyBottomHeight;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        private struct MEMORYSTATUSEX
        {
            public uint dwLength;
            public uint dwMemoryLoad;
            public ulong ullTotalPhys;
            public ulong ullAvailPhys;
            public ulong ullTotalPageFile;
            public ulong ullAvailPageFile;
            public ulong ullTotalVirtual;
            public ulong ullAvailVirtual;
            public ulong ullAvailExtendedVirtual;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct FILETIME
        {
            public uint dwLowDateTime;
            public uint dwHighDateTime;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct LASTINPUTINFO
        {
            public uint cbSize;
            public uint dwTime;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct GUITHREADINFO
        {
            public int cbSize;
            public int flags;
            public IntPtr hwndActive;
            public IntPtr hwndFocus;
            public IntPtr hwndCapture;
            public IntPtr hwndMenuOwner;
            public IntPtr hwndMoveSize;
            public IntPtr hwndCaret;
            public RECT rcCaret;
        }

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsZoomed(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        private static extern IntPtr GetWindow(IntPtr hWnd, int uCmd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll")]
        private static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        [DllImport("user32.dll")]
        private static extern bool GetCursorPos(out POINT lpPoint);

        [DllImport("user32.dll")]
        private static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll")]
        private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll")]
        private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);

        [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool SystemParametersInfo(uint uiAction, uint uiParam, string pvParam, uint fWinIni);

        [DllImport("user32.dll")]
        private static extern IntPtr WindowFromPoint(POINT pt);

        [DllImport("user32.dll")]
        private static extern IntPtr GetAncestor(IntPtr hwnd, uint gaFlags);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindowEx(IntPtr hwndParent, IntPtr hwndChildAfter, string lpszClass, string lpszWindow);

        [DllImport("user32.dll")]
        private static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

        [DllImport("user32.dll")]
        private static extern IntPtr GetParent(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

        [DllImport("user32.dll")]
        private static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);

        [DllImport("user32.dll")]
        private static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);

        [DllImport("dwmapi.dll")]
        private static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref MARGINS pMarInset);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool GlobalMemoryStatusEx(ref MEMORYSTATUSEX lpBuffer);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetSystemTimes(out FILETIME lpIdleTime, out FILETIME lpKernelTime, out FILETIME lpUserTime);

        private readonly uint _selfPid;
        private readonly string _baseDir;
        private readonly string _stateDir;
        private readonly string _userDataDir;
        private readonly string _logPath;
        private readonly string _hostCfgPath;
        private readonly string _origWallpaperBackupPath;
        private readonly string _blackWallpaperPath;
        private readonly WebView2 _webView;
        private readonly System.Windows.Forms.Timer _syncTimer;
        private readonly NotifyIcon _trayIcon;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();

        // 托盘菜单项
        private readonly ToolStripMenuItem _menuPause;
        private readonly ToolStripMenuItem _menuAutoSkipNative;
        private readonly ToolStripMenuItem _menuAutoHideFs;
        private readonly ToolStripMenuItem _menuDesktopUnderIcons;
        private readonly ToolStripMenuItem _menuCycleAppRule;
        private readonly ToolStripMenuItem _menuGlassToggle;
        private readonly ToolStripMenuItem _menuAutostart;

        private CoreWebView2Environment _sharedEnv = null;
        private DesktopBackdropForm _backdropForm = null;
        private string _cachedBackdropConfigJson = "";
        private bool _prevCursorOnDesktop = false;
        private long _lastBackdropZCheckTicks = 0;
        private long _pendingReattachTicks = 0;

        private readonly List<HitRect> _hitRegions = new List<HitRect>();
        private readonly Dictionary<uint, string> _pidNameCache = new Dictionary<uint, string>();
        private readonly Dictionary<IntPtr, bool> _layeredHadOriginalFlag = new Dictionary<IntPtr, bool>();
        private readonly object _hitLock = new object();

        private HostConfig _hostCfg = new HostConfig();
        private bool _dragging = false;
        private bool _drawerOpen = false;
        private bool _passThroughActive = true;
        private bool _allowActivateActive = false;
        private bool _overlayVisible = true;
        private bool _webReady = false;
        private bool _suspendedFullscreen = false;
        private bool _modalDialogOpen = false;
        private long _revealVersionTicks = DateTime.UtcNow.Ticks;

        private bool _lastBackdropMaximizedCover = false;
        private int _windowPollTick = 0;
        private IntPtr _prevTickFgHwnd = IntPtr.Zero;
        private bool _cachedIsShellWindow = true;
        private bool _cachedHasBox = false;
        private bool _cachedMaximized = false;
        private bool _cachedFullscreen = false;
        private int _cachedRelX = 0;
        private int _cachedRelY = 0;
        private int _cachedRelW = 0;
        private int _cachedRelH = 0;
        private string _cachedProcName = "desktop";
        private string _cachedTitle = "Windows 桌面";
        private bool _cachedCursorOnDesktop = false;

        // 上一个真实外部前台窗口句柄（操作自身控制中心时保持记忆）
        private IntPtr _lastRealFgHwnd = IntPtr.Zero;
        private string _lastWindowJsonSig = "";
        private string _currentProcName = "desktop";
        private string _currentTitle = "桌面";
        private string _currentRule = "full";
        private IntPtr _glassTargetHwnd = IntPtr.Zero;

        private int _lastPtrX = -9999;
        private int _lastPtrY = -9999;
        private bool _prevLButtonDown = false;
        private bool _prevRButtonDown = false;
        private long _lastPidCacheClearTicks = 0;
        private long _lastTopmostCheckTicks = 0;
        private long _lastTelemetryTicks = 0;

        // 输入法命中检测缓存与隐私安全的打字脉搏状态（仅计数按下键数，不记录任何按键值）
        private bool _lastPointOnIme = false;
        private long _lastImeCheckTicks = 0;
        private int _prevHeldKeyCount = 0;
        private uint _prevLastInputTick = 0;
        private long _lastTypingEmitTicks = 0;
        private int _typingBeatIndex = 0;

        // CPU 利用率采样基线
        private ulong _prevIdleTime = 0;
        private ulong _prevKernelTime = 0;
        private ulong _prevUserTime = 0;
        private bool _hasCpuBaseline = false;

        // 宠物挡住关键可点击控件时的 UIA 异步检测与幽灵穿透状态
        private bool _petGhostEnabled = true;
        private bool _petGhostOn = false;
        private volatile bool _uiaExiting = false;
        private readonly AutoResetEvent _uiaEvent = new AutoResetEvent(false);
        private readonly object _uiaLock = new object();
        private bool _uiaHasReq = false;
        private int _uiaReqX = 0;
        private int _uiaReqY = 0;
        private IntPtr _uiaReqHwnd = IntPtr.Zero;
        private long _uiaReqTicks = 0;
        private int _uiaResX = -9999;
        private int _uiaResY = -9999;
        private IntPtr _uiaResHwnd = IntPtr.Zero;
        private bool _uiaResIsControl = false;
        private long _uiaResTicks = 0;
        private long _lastUiaLogTicks = 0;
        private readonly Thread _uiaThread;

        public GlobalOverlayForm(string baseDir) : this(baseDir, baseDir)
        {
        }

        public GlobalOverlayForm(string baseDir, string dataRoot)
        {
            _selfPid = (uint)Process.GetCurrentProcess().Id;
            _baseDir = baseDir;
            string effectiveDataRoot = string.IsNullOrEmpty(dataRoot) ? baseDir : dataRoot;
            _stateDir = Path.Combine(effectiveDataRoot, "state");
            _userDataDir = Path.Combine(effectiveDataRoot, "userdata");
            _logPath = Path.Combine(_stateDir, "global-prism.log");
            _hostCfgPath = Path.Combine(_stateDir, "host-config.json");
            _origWallpaperBackupPath = Path.Combine(_stateDir, "orig-wallpaper.txt");
            _blackWallpaperPath = Path.Combine(_baseDir, @"assets\obsidian-black-wallpaper.png");

            Directory.CreateDirectory(_stateDir);
            Directory.CreateDirectory(_userDataDir);

            LoadHostConfig();

            Rectangle workArea = Screen.PrimaryScreen.WorkingArea;
            this.Text = "Obsidian Prism Global";
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.StartPosition = FormStartPosition.Manual;
            this.Bounds = workArea;
            // WinForms 顶级窗口不能直接设 Alpha<255 背景色，配合 OnPaintBackground 清零 + DWM 玻璃延伸实现全通道透明
            this.BackColor = Color.Black;
            this.SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint, true);

            _webView = new WebView2();
            _webView.Dock = DockStyle.Fill;
            _webView.DefaultBackgroundColor = Color.Transparent;
            this.Controls.Add(_webView);

            // 初始化系统托盘菜单
            ToolStripMenuItem menuOpenDrawer = new ToolStripMenuItem("打开 / 收起控制中心 (Ctrl+Alt+P)");
            menuOpenDrawer.Click += (s, e) => SendCommandToWeb("{\"type\":\"toggleDrawer\"}");

            _menuPause = new ToolStripMenuItem("暂停全局 Prism 特效 (Ctrl+Alt+K)");
            _menuPause.Click += (s, e) => TogglePaused();

            _menuCycleAppRule = new ToolStripMenuItem("切换当前应用规则");
            _menuCycleAppRule.Click += (s, e) => CycleCurrentAppRule();

            ToolStripMenuItem menuPaletteRoot = new ToolStripMenuItem("快速切换配色方案");
            AddPaletteMenuItem(menuPaletteRoot, "黑曜石霓虹", "obsidian");
            AddPaletteMenuItem(menuPaletteRoot, "棱镜极光", "aurora");
            AddPaletteMenuItem(menuPaletteRoot, "钴蓝深空", "cobalt");
            AddPaletteMenuItem(menuPaletteRoot, "暖金琥珀", "amber");
            AddPaletteMenuItem(menuPaletteRoot, "翠绿极光", "emerald");

            _menuAutoSkipNative = new ToolStripMenuItem("自动避让 Antigravity / ChatGPT 原生 Prism");
            _menuAutoSkipNative.Click += (s, e) =>
            {
                _hostCfg.autoSkipNativePrism = !_hostCfg.autoSkipNativePrism;
                SaveHostConfig();
                SyncHostStateToWeb(true);
                UpdateTrayMenuState();
            };

            _menuAutoHideFs = new ToolStripMenuItem("全屏游戏 / 视频自动隐身");
            _menuAutoHideFs.Click += (s, e) =>
            {
                _hostCfg.autoHideFullscreen = !_hostCfg.autoHideFullscreen;
                SaveHostConfig();
                SyncHostStateToWeb(true);
                UpdateTrayMenuState();
            };

            _menuDesktopUnderIcons = new ToolStripMenuItem("桌面光带与水波置于文件下方（推荐）");
            _menuDesktopUnderIcons.Click += (s, e) =>
            {
                SetDesktopUnderIconsEnabled(!_hostCfg.desktopUnderIcons);
            };

            _menuGlassToggle = new ToolStripMenuItem("当前活动窗口柔和半透（实验性）");
            _menuGlassToggle.Click += (s, e) =>
            {
                _hostCfg.glassEnabled = !_hostCfg.glassEnabled;
                if (!_hostCfg.glassEnabled) RestoreAllWindowTranslucency();
                SaveHostConfig();
                SyncHostStateToWeb(true);
                UpdateTrayMenuState();
            };

            ToolStripMenuItem menuRestoreGlass = new ToolStripMenuItem("一键还原所有窗口不透明");
            menuRestoreGlass.Click += (s, e) => RestoreAllWindowTranslucency();

            _menuAutostart = new ToolStripMenuItem("开机自动启动 Obsidian Prism");
            _menuAutostart.Click += (s, e) =>
            {
                SetAutostartEnabled(!IsAutostartEnabled());
                SyncHostStateToWeb(true);
                UpdateTrayMenuState();
            };

            ToolStripMenuItem menuBlackWp = new ToolStripMenuItem("切换黑曜石纯黑壁纸（更衬托极光）");
            menuBlackWp.Click += (s, e) => ApplyBlackWallpaper();

            ToolStripMenuItem menuRestoreWp = new ToolStripMenuItem("还原原桌面壁纸");
            menuRestoreWp.Click += (s, e) => RestoreOriginalWallpaper();

            ToolStripMenuItem menuPickRevealWp = new ToolStripMenuItem("选择水波揭幕隐藏壁纸...");
            menuPickRevealWp.Click += (s, e) => PickRevealWallpaper();

            ToolStripMenuItem menuClearRevealWp = new ToolStripMenuItem("清除水波揭幕壁纸");
            menuClearRevealWp.Click += (s, e) => ClearRevealWallpaper();

            ToolStripMenuItem menuResetFab = new ToolStripMenuItem("重置 Prism DIY 按钮位置");
            menuResetFab.Click += (s, e) => SendCommandToWeb("{\"type\":\"resetFab\"}");

            ToolStripMenuItem menuReload = new ToolStripMenuItem("热重载前端透明引擎");
            menuReload.Click += (s, e) =>
            {
                if (_webView.CoreWebView2 != null) _webView.CoreWebView2.Reload();
            };

            ToolStripMenuItem menuExit = new ToolStripMenuItem("退出 Obsidian Prism Global");
            menuExit.Click += (s, e) =>
            {
                RestoreAllWindowTranslucency();
                if (_trayIcon != null) _trayIcon.Visible = false;
                Application.Exit();
            };

            ContextMenuStrip trayMenu = new ContextMenuStrip();
            trayMenu.Items.Add(menuOpenDrawer);
            trayMenu.Items.Add(_menuPause);
            trayMenu.Items.Add(_menuCycleAppRule);
            trayMenu.Items.Add(menuPaletteRoot);
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add(_menuAutoSkipNative);
            trayMenu.Items.Add(_menuAutoHideFs);
            trayMenu.Items.Add(_menuDesktopUnderIcons);
            trayMenu.Items.Add(_menuGlassToggle);
            trayMenu.Items.Add(menuRestoreGlass);
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add(menuBlackWp);
            trayMenu.Items.Add(menuRestoreWp);
            trayMenu.Items.Add(menuPickRevealWp);
            trayMenu.Items.Add(menuClearRevealWp);
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add(_menuAutostart);
            trayMenu.Items.Add(menuResetFab);
            trayMenu.Items.Add(menuReload);
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add(menuExit);

            _trayIcon = new NotifyIcon();
            _trayIcon.Text = "Obsidian Prism Global · 全桌面光学引擎";
            _trayIcon.ContextMenuStrip = trayMenu;
            string icoPath = Path.Combine(_baseDir, @"assets\prism.ico");
            if (File.Exists(icoPath))
            {
                try { _trayIcon.Icon = new Icon(icoPath); }
                catch { _trayIcon.Icon = SystemIcons.Application; }
            }
            else
            {
                _trayIcon.Icon = SystemIcons.Application;
            }
            _trayIcon.DoubleClick += (s, e) => SendCommandToWeb("{\"type\":\"toggleDrawer\"}");
            _trayIcon.Visible = true;
            UpdateTrayMenuState();

            // 60Hz 同步追踪前台窗口、鼠标穿透与全局波纹事件（兼顾跟手度与低 CPU 占用）
            _syncTimer = new System.Windows.Forms.Timer();
            _syncTimer.Interval = 16;
            _syncTimer.Tick += OnSyncTick;

            // 启动 UI Automation 后台线程（MTA），无阻塞探测宠物下方的原生应用按钮/输入框
            _uiaThread = new Thread(UiaWorkerLoop);
            _uiaThread.SetApartmentState(ApartmentState.MTA);
            _uiaThread.IsBackground = true;
            _uiaThread.Start();

            this.Load += OnFormLoad;
            this.FormClosing += (s, e) => CleanupOnExit();
            this.FormClosed += (s, e) => CleanupOnExit();
            SystemEvents.DisplaySettingsChanged += OnDisplaySettingsChanged;
            SystemEvents.SessionEnding += OnSessionEnding;
        }

        private void AddPaletteMenuItem(ToolStripMenuItem parent, string label, string paletteId)
        {
            ToolStripMenuItem item = new ToolStripMenuItem(label);
            item.Click += (s, e) =>
            {
                SendCommandToWeb(string.Format("{{\"type\":\"setPalette\",\"palette\":\"{0}\"}}", paletteId));
            };
            parent.DropDownItems.Add(item);
        }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                // 关键：WS_EX_TRANSPARENT 必须与 WS_EX_LAYERED 成对使用，点击才会在 Win32 命中测试中穿透给桌面与下层窗口
                cp.ExStyle |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST;
                return cp;
            }
        }

        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            // 使用纯透明清零背景，保障 DWM Alpha 混合下下方任意应用清晰无灰底
            e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0));
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try
            {
                // 必须显式设置 Alpha=255，否则带 WS_EX_LAYERED 的窗体默认处于全隐形状态
                SetLayeredWindowAttributes(this.Handle, 0, 255, LWA_ALPHA);
            }
            catch (Exception ex)
            {
                LogMessage("SetLayeredWindowAttributes 异常: " + ex.Message);
            }
            try
            {
                MARGINS m = new MARGINS();
                m.cxLeftWidth = -1;
                m.cxRightWidth = -1;
                m.cyTopHeight = -1;
                m.cyBottomHeight = -1;
                DwmExtendFrameIntoClientArea(this.Handle, ref m);
            }
            catch (Exception ex)
            {
                LogMessage("DwmExtendFrameIntoClientArea 异常: " + ex.Message);
            }

            try
            {
                bool ok1 = RegisterHotKey(this.Handle, HOTKEY_TOGGLE_DRAWER, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, VK_P);
                bool ok2 = RegisterHotKey(this.Handle, HOTKEY_TOGGLE_PAUSE, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, VK_K);
                LogMessage(string.Format("全局热键注册结果: Ctrl+Alt+P={0}, Ctrl+Alt+K={1}", ok1, ok2));
            }
            catch (Exception ex)
            {
                LogMessage("注册全局热键异常: " + ex.Message);
            }
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_HOTKEY)
            {
                int id = m.WParam.ToInt32();
                if (id == HOTKEY_TOGGLE_DRAWER)
                {
                    SendCommandToWeb("{\"type\":\"toggleDrawer\"}");
                }
                else if (id == HOTKEY_TOGGLE_PAUSE)
                {
                    TogglePaused();
                }
                return;
            }
            base.WndProc(ref m);
        }

        private void OnDisplaySettingsChanged(object sender, EventArgs e)
        {
            try
            {
                if (!this.IsDisposed && this.IsHandleCreated)
                {
                    this.BeginInvoke((Action)(() =>
                    {
                        Rectangle workArea = Screen.PrimaryScreen.WorkingArea;
                        this.Bounds = workArea;
                        SetWindowPos(this.Handle, HWND_TOPMOST, workArea.X, workArea.Y, workArea.Width, workArea.Height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
                        if (_backdropForm != null && !_backdropForm.IsDisposed)
                        {
                            _backdropForm.EnsureAttachedAndZOrder(true);
                        }
                    }));
                }
            }
            catch { }
        }

        private void OnSessionEnding(object sender, SessionEndingEventArgs e)
        {
            RestoreAllWindowTranslucency();
        }

        private void CleanupOnExit()
        {
            _uiaExiting = true;
            try { _uiaEvent.Set(); } catch { }
            try { if (_syncTimer != null) _syncTimer.Stop(); } catch { }
            try { DisposeBackdropForm(); } catch { }
            try { RestoreAllWindowTranslucency(); } catch { }
            try
            {
                if (this.IsHandleCreated)
                {
                    UnregisterHotKey(this.Handle, HOTKEY_TOGGLE_DRAWER);
                    UnregisterHotKey(this.Handle, HOTKEY_TOGGLE_PAUSE);
                }
            }
            catch { }
            try { SystemEvents.DisplaySettingsChanged -= OnDisplaySettingsChanged; } catch { }
            try { SystemEvents.SessionEnding -= OnSessionEnding; } catch { }
            try { if (_trayIcon != null) _trayIcon.Visible = false; } catch { }
        }

        private void LogMessage(string msg)
        {
            try
            {
                string line = string.Format("[{0}] {1}{2}", DateTime.Now.ToString("o"), msg, Environment.NewLine);
                File.AppendAllText(_logPath, line, Encoding.UTF8);
            }
            catch { }
        }

        private void LoadHostConfig()
        {
            try
            {
                if (File.Exists(_hostCfgPath))
                {
                    string raw = File.ReadAllText(_hostCfgPath, Encoding.UTF8);
                    HostConfig loaded = _json.Deserialize<HostConfig>(raw);
                    if (loaded != null)
                    {
                        if (loaded.excludedApps == null) loaded.excludedApps = new List<string>();
                        if (loaded.rimOnlyApps == null) loaded.rimOnlyApps = new List<string>();
                        if (loaded.glassOpacity < 72 || loaded.glassOpacity > 99) loaded.glassOpacity = 93;
                        bool needSaveMigrate = false;
                        if (raw.IndexOf("\"desktopUnderIcons\"", StringComparison.Ordinal) < 0)
                        {
                            // 升级旧版配置文件时默认启用“桌面文件置顶（光带水波在图标下层）”
                            loaded.desktopUnderIcons = true;
                            needSaveMigrate = true;
                        }
                        _hostCfg = loaded;
                        if (needSaveMigrate) SaveHostConfig();
                    }
                }
            }
            catch (Exception ex)
            {
                LogMessage("读取 host-config.json 失败: " + ex.Message);
            }
        }

        private void SaveHostConfig()
        {
            try
            {
                string raw = _json.Serialize(_hostCfg);
                File.WriteAllText(_hostCfgPath, raw, Encoding.UTF8);
            }
            catch (Exception ex)
            {
                LogMessage("保存 host-config.json 失败: " + ex.Message);
            }
        }

        private static bool IsAutostartEnabled()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(AUTOSTART_REG_PATH, false))
                {
                    if (key == null) return false;
                    object val = key.GetValue(AUTOSTART_VALUE_NAME);
                    return val != null && !string.IsNullOrEmpty(Convert.ToString(val));
                }
            }
            catch
            {
                return false;
            }
        }

        private void SetAutostartEnabled(bool enabled)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(AUTOSTART_REG_PATH))
                {
                    if (key == null) return;
                    if (enabled)
                    {
                        string exePath = Process.GetCurrentProcess().MainModule.FileName;
                        key.SetValue(AUTOSTART_VALUE_NAME, string.Format("\"{0}\"", exePath));
                    }
                    else
                    {
                        key.DeleteValue(AUTOSTART_VALUE_NAME, false);
                    }
                }
                LogMessage("开机自启已更新为: " + enabled);
            }
            catch (Exception ex)
            {
                LogMessage("更新开机自启失败: " + ex.Message);
            }
        }

        private void UpdateTrayMenuState()
        {
            _menuPause.Checked = _hostCfg.paused;
            _menuAutoSkipNative.Checked = _hostCfg.autoSkipNativePrism;
            _menuAutoHideFs.Checked = _hostCfg.autoHideFullscreen;
            _menuDesktopUnderIcons.Checked = _hostCfg.desktopUnderIcons;
            _menuGlassToggle.Checked = _hostCfg.glassEnabled;
            _menuAutostart.Checked = IsAutostartEnabled();
            _menuCycleAppRule.Text = string.Format("当前应用规则 ({0}): {1}",
                string.IsNullOrEmpty(_currentProcName) ? "未知" : _currentProcName,
                FormatRuleText(_currentRule));
        }

        private static string FormatRuleText(string rule)
        {
            if (rule == "skip") return "已屏蔽特效";
            if (rule == "rim-only") return "仅边框+水波";
            return "完整特效";
        }

        private async void OnFormLoad(object sender, EventArgs e)
        {
            await InitWebViewAsync();
            _syncTimer.Start();
        }

        private async System.Threading.Tasks.Task InitWebViewAsync()
        {
            try
            {
                LogMessage(string.Format("初始化 WebView2 环境: baseDir={0}, stateDir={1}, userDataDir={2}", _baseDir, _stateDir, _userDataDir));
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, _userDataDir, null);
                _sharedEnv = env;
                await _webView.EnsureCoreWebView2Async(env);

                CoreWebView2 core = _webView.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDevToolsEnabled = true;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsZoomControlEnabled = false;

                core.SetVirtualHostNameToFolderMapping(
                    "prism.global",
                    _baseDir,
                    CoreWebView2HostResourceAccessKind.Allow
                );
                // 单独映射可写状态目录，确保只读安装目录下回退到 LocalAppData 时也能正常访问揭幕壁纸
                core.SetVirtualHostNameToFolderMapping(
                    "prism.state",
                    _stateDir,
                    CoreWebView2HostResourceAccessKind.Allow
                );

                core.WebMessageReceived += OnWebMessageReceived;
                core.NavigationCompleted += (s, ev) =>
                {
                    _webReady = ev.IsSuccess;
                    LogMessage("全桌面透明引擎页面加载完成 success=" + ev.IsSuccess);
                    if (ev.IsSuccess)
                    {
                        SyncHostStateToWeb(true);
                        _lastWindowJsonSig = "";
                        if (_hostCfg.desktopUnderIcons)
                        {
                            this.BeginInvoke((Action)(() => EnsureBackdropCreatedAndAttached()));
                        }
                    }
                };

                _webView.Source = new Uri("https://prism.global/src/global-overlay.html");
            }
            catch (Exception ex)
            {
                LogMessage("WebView2 透明环境初始化失败: " + ex.ToString());
                MessageBox.Show("初始化 Obsidian Prism Global 失败：" + ex.Message, "Obsidian Prism Global", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Application.Exit();
            }
        }

        private void SendCommandToWeb(string jsonText)
        {
            try
            {
                if (_webReady && _webView.CoreWebView2 != null)
                {
                    _webView.CoreWebView2.PostWebMessageAsString(jsonText);
                }
            }
            catch { }
        }

        private void SyncHostStateToWeb(bool forceRefresh)
        {
            if (!_webReady) return;
            bool attachedNow = (_backdropForm != null && !_backdropForm.IsDisposed && _backdropForm.IsAttached);
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["type"] = "hostState";
            payload["paused"] = _hostCfg.paused;
            payload["suspendedFullscreen"] = _suspendedFullscreen;
            payload["autoSkipNativePrism"] = _hostCfg.autoSkipNativePrism;
            payload["autoHideFullscreen"] = _hostCfg.autoHideFullscreen;
            payload["desktopUnderIcons"] = _hostCfg.desktopUnderIcons;
            payload["backdropAttached"] = attachedNow;
            payload["glassEnabled"] = _hostCfg.glassEnabled;
            payload["glassOpacity"] = _hostCfg.glassOpacity;
            payload["autostart"] = IsAutostartEnabled();
            payload["excludedApps"] = _hostCfg.excludedApps;
            payload["rimOnlyApps"] = _hostCfg.rimOnlyApps;
            payload["currentProcess"] = _currentProcName;
            payload["currentTitle"] = _currentTitle;
            payload["currentRule"] = _currentRule;
            payload["revealWallpaperUrl"] = ResolveRevealWallpaperUrl();
            payload["revealWallpaperName"] = _hostCfg.revealWallpaperName ?? "";
            payload["forceRefresh"] = forceRefresh;
            string jsonMsg = _json.Serialize(payload);
            SendCommandToWeb(jsonMsg);
            SyncHostStateToBackdrop();
        }

        private void SyncHostStateToBackdrop()
        {
            if (_backdropForm == null || _backdropForm.IsDisposed || !_backdropForm.IsWebReady) return;
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["type"] = "hostState";
            payload["paused"] = _hostCfg.paused;
            payload["suspendedFullscreen"] = _suspendedFullscreen;
            payload["desktopUnderIcons"] = _hostCfg.desktopUnderIcons;
            payload["desktopRule"] = ResolveRuleForProcess("desktop");
            payload["maximizedCover"] = _lastBackdropMaximizedCover;
            payload["revealWallpaperUrl"] = ResolveRevealWallpaperUrl();
            _backdropForm.SendMessageToWeb(_json.Serialize(payload));
        }

        private void SetDesktopUnderIconsEnabled(bool enabled)
        {
            _hostCfg.desktopUnderIcons = enabled;
            SaveHostConfig();
            if (enabled)
            {
                EnsureBackdropCreatedAndAttached();
            }
            else
            {
                if (_backdropForm != null && !_backdropForm.IsDisposed)
                {
                    _backdropForm.SendMessageToWeb("{\"type\":\"clearEffects\"}");
                    _backdropForm.DetachAndHide();
                }
                _prevCursorOnDesktop = false;
            }
            UpdateTrayMenuState();
            SyncHostStateToWeb(true);
        }

        private void EnsureBackdropCreatedAndAttached()
        {
            if (!_hostCfg.desktopUnderIcons || _sharedEnv == null) return;
            try
            {
                if (_backdropForm == null || _backdropForm.IsDisposed)
                {
                    _backdropForm = new DesktopBackdropForm(_baseDir, _stateDir, (msg) => LogMessage(msg));
                    _backdropForm.WebReady += (s, ev) =>
                    {
                        try
                        {
                            SyncHostStateToBackdrop();
                            if (!string.IsNullOrEmpty(_cachedBackdropConfigJson))
                            {
                                _backdropForm.SendMessageToWeb(_cachedBackdropConfigJson);
                            }
                            SyncHostStateToWeb(false);
                        }
                        catch { }
                    };
                    _backdropForm.Show();
                    _backdropForm.AttachToDesktop();
                    _backdropForm.InitWebViewAsync(_sharedEnv);
                }
                else
                {
                    if (!_backdropForm.Visible) _backdropForm.Show();
                    _backdropForm.EnsureAttachedAndZOrder(true);
                    SyncHostStateToBackdrop();
                    if (!string.IsNullOrEmpty(_cachedBackdropConfigJson))
                    {
                        _backdropForm.SendMessageToWeb(_cachedBackdropConfigJson);
                    }
                    SyncHostStateToWeb(false);
                }
            }
            catch (Exception ex)
            {
                LogMessage("创建或挂载桌面下层底幕失败: " + ex.Message);
            }
        }

        private void DisposeBackdropForm()
        {
            if (_backdropForm == null) return;
            try
            {
                if (!_backdropForm.IsDisposed)
                {
                    _backdropForm.DetachAndHide();
                    _backdropForm.Close();
                    _backdropForm.Dispose();
                }
            }
            catch { }
            _backdropForm = null;
        }

        private void TogglePaused()
        {
            _hostCfg.paused = !_hostCfg.paused;
            if (_hostCfg.paused)
            {
                RestoreAllWindowTranslucency();
            }
            SaveHostConfig();
            UpdateTrayMenuState();
            SyncHostStateToWeb(true);
            LogMessage("全局总暂停状态切换为: " + _hostCfg.paused);
        }

        public void OpenOrTogglePanelFromWake()
        {
            if (_hostCfg.paused)
            {
                _hostCfg.paused = false;
                SaveHostConfig();
                UpdateTrayMenuState();
                SyncHostStateToWeb(true);
            }
            SendCommandToWeb("{\"type\":\"openDrawer\"}");
        }

        private void CycleCurrentAppRule()
        {
            if (string.IsNullOrEmpty(_currentProcName)) return;
            string cur = ResolveRuleForProcess(_currentProcName);
            string next = (cur == "full") ? "rim-only" : (cur == "rim-only") ? "skip" : "full";
            SetRuleForProcess(_currentProcName, next);
        }

        private void SetRuleForProcess(string proc, string rule)
        {
            if (string.IsNullOrEmpty(proc)) return;
            string clean = proc.Trim().ToLowerInvariant();
            RemoveCaseInsensitive(_hostCfg.excludedApps, clean);
            RemoveCaseInsensitive(_hostCfg.rimOnlyApps, clean);

            if (rule == "skip")
            {
                _hostCfg.excludedApps.Add(clean);
            }
            else if (rule == "rim-only")
            {
                _hostCfg.rimOnlyApps.Add(clean);
            }

            if (rule == "skip")
            {
                RestoreAllWindowTranslucency();
            }

            SaveHostConfig();
            _currentRule = ResolveRuleForProcess(_currentProcName);
            _lastWindowJsonSig = "";
            UpdateTrayMenuState();
            SyncHostStateToWeb(true);
        }

        private static void RemoveCaseInsensitive(List<string> list, string target)
        {
            for (int i = list.Count - 1; i >= 0; i--)
            {
                if (string.Equals(list[i], target, StringComparison.OrdinalIgnoreCase))
                {
                    list.RemoveAt(i);
                }
            }
        }

        private static bool ContainsCaseInsensitive(List<string> list, string target)
        {
            for (int i = 0; i < list.Count; i++)
            {
                if (string.Equals(list[i], target, StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
            }
            return false;
        }

        private string ResolveRuleForProcess(string proc)
        {
            if (string.IsNullOrEmpty(proc)) return "full";
            if (_hostCfg.autoSkipNativePrism && NATIVE_PRISM_PROCESSES.Contains(proc))
            {
                return "skip";
            }
            if (ContainsCaseInsensitive(_hostCfg.excludedApps, proc))
            {
                return "skip";
            }
            if (ContainsCaseInsensitive(_hostCfg.rimOnlyApps, proc))
            {
                return "rim-only";
            }
            return "full";
        }

        /// <summary>
        /// 接收前端 JS 上报的热区坐标、拖拽状态及宿主配置操作指令
        /// </summary>
        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                string raw = e.TryGetWebMessageAsString();
                if (string.IsNullOrEmpty(raw)) return;
                Dictionary<string, object> msg = _json.DeserializeObject(raw) as Dictionary<string, object>;
                if (msg == null || !msg.ContainsKey("type")) return;
                string type = Convert.ToString(msg["type"]);

                if (type == "hitRegions")
                {
                    bool dragging = msg.ContainsKey("dragging") && Convert.ToBoolean(msg["dragging"]);
                    bool drawerOpen = msg.ContainsKey("drawerOpen") && Convert.ToBoolean(msg["drawerOpen"]);
                    bool petGhost = !msg.ContainsKey("petGhost") || Convert.ToBoolean(msg["petGhost"]);
                    object[] arr = msg.ContainsKey("regions") ? (msg["regions"] as object[]) : null;

                    List<HitRect> nextList = new List<HitRect>();
                    if (arr != null)
                    {
                        for (int i = 0; i < arr.Length; i++)
                        {
                            Dictionary<string, object> item = arr[i] as Dictionary<string, object>;
                            if (item == null) continue;
                            HitRect hr = new HitRect();
                            hr.x = Convert.ToDouble(item["x"]);
                            hr.y = Convert.ToDouble(item["y"]);
                            hr.w = Convert.ToDouble(item["w"]);
                            hr.h = Convert.ToDouble(item["h"]);
                            hr.kind = item.ContainsKey("kind") ? Convert.ToString(item["kind"]) : "";
                            nextList.Add(hr);
                        }
                    }

                    lock (_hitLock)
                    {
                        _dragging = dragging;
                        _drawerOpen = drawerOpen;
                        _petGhostEnabled = petGhost;
                        _hitRegions.Clear();
                        _hitRegions.AddRange(nextList);
                    }
                }
                else if (type == "setPaused" && msg.ContainsKey("paused"))
                {
                    _hostCfg.paused = Convert.ToBoolean(msg["paused"]);
                    if (_hostCfg.paused) RestoreAllWindowTranslucency();
                    SaveHostConfig();
                    UpdateTrayMenuState();
                    SyncHostStateToWeb(true);
                }
                else if (type == "setHostOption")
                {
                    if (msg.ContainsKey("autoSkipNativePrism"))
                    {
                        _hostCfg.autoSkipNativePrism = Convert.ToBoolean(msg["autoSkipNativePrism"]);
                    }
                    if (msg.ContainsKey("autoHideFullscreen"))
                    {
                        _hostCfg.autoHideFullscreen = Convert.ToBoolean(msg["autoHideFullscreen"]);
                    }
                    if (msg.ContainsKey("desktopUnderIcons"))
                    {
                        _hostCfg.desktopUnderIcons = Convert.ToBoolean(msg["desktopUnderIcons"]);
                        if (_hostCfg.desktopUnderIcons)
                        {
                            this.BeginInvoke((Action)(() => EnsureBackdropCreatedAndAttached()));
                        }
                        else if (_backdropForm != null && !_backdropForm.IsDisposed)
                        {
                            _backdropForm.SendMessageToWeb("{\"type\":\"clearEffects\"}");
                            _backdropForm.DetachAndHide();
                            _prevCursorOnDesktop = false;
                        }
                    }
                    if (msg.ContainsKey("glassEnabled"))
                    {
                        _hostCfg.glassEnabled = Convert.ToBoolean(msg["glassEnabled"]);
                        if (!_hostCfg.glassEnabled) RestoreAllWindowTranslucency();
                    }
                    if (msg.ContainsKey("glassOpacity"))
                    {
                        int op = Convert.ToInt32(msg["glassOpacity"]);
                        if (op < 75) op = 75;
                        if (op > 99) op = 99;
                        _hostCfg.glassOpacity = op;
                        if (_hostCfg.glassEnabled && _glassTargetHwnd != IntPtr.Zero)
                        {
                            ApplyWindowTranslucency(_glassTargetHwnd, _hostCfg.glassOpacity);
                        }
                    }
                    if (msg.ContainsKey("autostart"))
                    {
                        SetAutostartEnabled(Convert.ToBoolean(msg["autostart"]));
                    }
                    SaveHostConfig();
                    _currentRule = ResolveRuleForProcess(_currentProcName);
                    _lastWindowJsonSig = "";
                    UpdateTrayMenuState();
                    SyncHostStateToWeb(true);
                }
                else if (type == "syncBackdropConfig" && msg.ContainsKey("config"))
                {
                    Dictionary<string, object> wrap = new Dictionary<string, object>();
                    wrap["type"] = "syncConfig";
                    wrap["config"] = msg["config"];
                    _cachedBackdropConfigJson = _json.Serialize(wrap);
                    if (_backdropForm != null && !_backdropForm.IsDisposed && _backdropForm.IsWebReady)
                    {
                        _backdropForm.SendMessageToWeb(_cachedBackdropConfigJson);
                    }
                }
                else if (type == "setAppRule" && msg.ContainsKey("process") && msg.ContainsKey("rule"))
                {
                    SetRuleForProcess(Convert.ToString(msg["process"]), Convert.ToString(msg["rule"]));
                }
                else if (type == "restoreGlass")
                {
                    _hostCfg.glassEnabled = false;
                    RestoreAllWindowTranslucency();
                    SaveHostConfig();
                    UpdateTrayMenuState();
                    SyncHostStateToWeb(true);
                }
                else if (type == "applyBlackWallpaper")
                {
                    ApplyBlackWallpaper();
                }
                else if (type == "restoreWallpaper")
                {
                    RestoreOriginalWallpaper();
                }
                else if (type == "pickRevealWallpaper")
                {
                    this.BeginInvoke((Action)(() => PickRevealWallpaper()));
                }
                else if (type == "clearRevealWallpaper")
                {
                    ClearRevealWallpaper();
                }
                else if (type == "openExternalUrl" && msg.ContainsKey("url"))
                {
                    // 仅允许通过系统默认浏览器打开 GitHub 白名单 https 链接，避免 WebView2 弹窗或任意协议注入
                    string extUrl = Convert.ToString(msg["url"]);
                    if (!string.IsNullOrEmpty(extUrl)
                        && extUrl.StartsWith("https://github.com/", StringComparison.OrdinalIgnoreCase)
                        && extUrl.IndexOfAny(new[] { ' ', '\t', '\r', '\n', '"', '\'' }) < 0)
                    {
                        try
                        {
                            Process.Start(new ProcessStartInfo(extUrl) { UseShellExecute = true });
                        }
                        catch { }
                    }
                }
                else if (type == "quitApp")
                {
                    DisposeBackdropForm();
                    RestoreAllWindowTranslucency();
                    if (_trayIcon != null) _trayIcon.Visible = false;
                    Application.Exit();
                }
            }
            catch { }
        }

        private string GetProcessNameCached(uint pid)
        {
            if (pid == 0) return "";
            long nowTicks = Environment.TickCount & 0x7FFFFFFF;
            if (Math.Abs(nowTicks - _lastPidCacheClearTicks) > 5000)
            {
                _pidNameCache.Clear();
                _lastPidCacheClearTicks = nowTicks;
            }

            string cached;
            if (_pidNameCache.TryGetValue(pid, out cached))
            {
                return cached;
            }

            string name = "";
            try
            {
                Process p = Process.GetProcessById((int)pid);
                name = p.ProcessName;
            }
            catch
            {
                name = "";
            }
            _pidNameCache[pid] = name;
            return name;
        }

        private static bool GetAccurateWindowRect(IntPtr hwnd, out RECT rect)
        {
            try
            {
                if (DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, Marshal.SizeOf(typeof(RECT))) == 0)
                {
                    if (rect.Right > rect.Left && rect.Bottom > rect.Top) return true;
                }
            }
            catch { }
            return GetWindowRect(hwnd, out rect);
        }

        private static string SafeGetWindowText(IntPtr hwnd)
        {
            try
            {
                StringBuilder sb = new StringBuilder(256);
                int len = GetWindowText(hwnd, sb, sb.Capacity);
                if (len <= 0) return "";
                return sb.ToString();
            }
            catch
            {
                return "";
            }
        }

        private static string SafeGetClassName(IntPtr hwnd)
        {
            try
            {
                StringBuilder sb = new StringBuilder(128);
                int len = GetClassName(hwnd, sb, sb.Capacity);
                if (len <= 0) return "";
                return sb.ToString();
            }
            catch
            {
                return "";
            }
        }

        private static bool IsFullscreenApp(IntPtr hwnd, RECT rect, bool isShellWindow)
        {
            if (isShellWindow) return false;
            try
            {
                Rectangle winBox = new Rectangle(rect.Left, rect.Top, rect.Right - rect.Left, rect.Bottom - rect.Top);
                Screen scr = Screen.FromRectangle(winBox);
                Rectangle mon = scr.Bounds;
                bool coversMonitor = Math.Abs(winBox.Left - mon.Left) <= 4
                    && Math.Abs(winBox.Top - mon.Top) <= 4
                    && Math.Abs(winBox.Right - mon.Right) <= 4
                    && Math.Abs(winBox.Bottom - mon.Bottom) <= 4;
                if (!coversMonitor) return false;

                int style = GetWindowLong(hwnd, GWL_STYLE);
                bool hasCaption = (style & WS_CAPTION) == WS_CAPTION;
                // 无标题栏全屏（游戏/播放器 F11）或底部已经越过任务栏工作区的全屏窗体均视为独占全屏
                return !hasCaption || winBox.Bottom > scr.WorkingArea.Bottom + 4;
            }
            catch
            {
                return false;
            }
        }

        /// <summary>
        /// 实验性公开 API 柔透效果：仅设置 WS_EX_LAYERED 与 Alpha，随时可无损还原
        /// </summary>
        private void ApplyWindowTranslucency(IntPtr targetHwnd, int opacityPct)
        {
            if (targetHwnd == IntPtr.Zero || !IsWindow(targetHwnd)) return;
            if (targetHwnd == _glassTargetHwnd && _layeredHadOriginalFlag.ContainsKey(targetHwnd))
            {
                try
                {
                    byte bA = (byte)Math.Max(180, Math.Min(254, (int)Math.Round(opacityPct * 2.55)));
                    SetLayeredWindowAttributes(targetHwnd, 0, bA, LWA_ALPHA);
                }
                catch { }
                return;
            }

            RestoreSingleWindowTranslucency(_glassTargetHwnd);
            _glassTargetHwnd = IntPtr.Zero;

            try
            {
                int ex = GetWindowLong(targetHwnd, GWL_EXSTYLE);
                bool hadLayered = (ex & WS_EX_LAYERED) != 0;
                if (!_layeredHadOriginalFlag.ContainsKey(targetHwnd))
                {
                    _layeredHadOriginalFlag[targetHwnd] = hadLayered;
                }
                if (!hadLayered)
                {
                    SetWindowLong(targetHwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED);
                }
                byte alpha = (byte)Math.Max(180, Math.Min(254, (int)Math.Round(opacityPct * 2.55)));
                if (SetLayeredWindowAttributes(targetHwnd, 0, alpha, LWA_ALPHA))
                {
                    _glassTargetHwnd = targetHwnd;
                }
                else
                {
                    RestoreSingleWindowTranslucency(targetHwnd);
                }
            }
            catch
            {
                RestoreSingleWindowTranslucency(targetHwnd);
            }
        }

        private void RestoreSingleWindowTranslucency(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            bool hadLayered = false;
            if (!_layeredHadOriginalFlag.TryGetValue(hwnd, out hadLayered)) return;
            _layeredHadOriginalFlag.Remove(hwnd);

            try
            {
                if (!IsWindow(hwnd)) return;
                SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
                if (!hadLayered)
                {
                    int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                    if ((ex & WS_EX_LAYERED) != 0)
                    {
                        SetWindowLong(hwnd, GWL_EXSTYLE, ex & ~WS_EX_LAYERED);
                    }
                }
            }
            catch { }
        }

        private void RestoreAllWindowTranslucency()
        {
            List<IntPtr> keys = new List<IntPtr>(_layeredHadOriginalFlag.Keys);
            for (int i = 0; i < keys.Count; i++)
            {
                RestoreSingleWindowTranslucency(keys[i]);
            }
            _glassTargetHwnd = IntPtr.Zero;
        }

        /// <summary>
        /// 备份当前 Windows 桌面壁纸路径并一键切换为内置黑曜石纯黑壁纸（仅在用户主动触发时执行）
        /// </summary>
        private void ApplyBlackWallpaper()
        {
            try
            {
                if (!File.Exists(_blackWallpaperPath))
                {
                    LogMessage("未找到黑曜石壁纸文件: " + _blackWallpaperPath);
                    return;
                }
                string currentWp = "";
                try
                {
                    using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"Control Panel\Desktop", false))
                    {
                        if (key != null) currentWp = Convert.ToString(key.GetValue("WallPaper") ?? "");
                    }
                }
                catch { }

                if (!File.Exists(_origWallpaperBackupPath) && !string.IsNullOrEmpty(currentWp)
                    && !string.Equals(currentWp, _blackWallpaperPath, StringComparison.OrdinalIgnoreCase))
                {
                    File.WriteAllText(_origWallpaperBackupPath, currentWp, Encoding.UTF8);
                }

                bool ok = SystemParametersInfo(SPI_SETDESKWALLPAPER, 0, _blackWallpaperPath, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE);
                LogMessage("切换黑曜石纯黑壁纸结果=" + ok);
                _pendingReattachTicks = (Environment.TickCount & 0x7FFFFFFF) + 600;
            }
            catch (Exception ex)
            {
                LogMessage("切换黑曜石纯黑壁纸失败: " + ex.Message);
            }
        }

        /// <summary>
        /// 从备份还原切换前的系统桌面壁纸
        /// </summary>
        private void RestoreOriginalWallpaper()
        {
            try
            {
                if (!File.Exists(_origWallpaperBackupPath))
                {
                    LogMessage("未找到原壁纸备份文件，跳过还原");
                    return;
                }
                string origWp = File.ReadAllText(_origWallpaperBackupPath, Encoding.UTF8).Trim();
                if (!string.IsNullOrEmpty(origWp) && File.Exists(origWp))
                {
                    bool ok = SystemParametersInfo(SPI_SETDESKWALLPAPER, 0, origWp, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE);
                    LogMessage("还原原桌面壁纸结果=" + ok + " path=" + origWp);
                    _pendingReattachTicks = (Environment.TickCount & 0x7FFFFFFF) + 600;
                }
            }
            catch (Exception ex)
            {
                LogMessage("还原原桌面壁纸失败: " + ex.Message);
            }
        }

        private string ResolveRevealWallpaperUrl()
        {
            if (string.IsNullOrEmpty(_hostCfg.revealWallpaperFile)) return "";
            string full = Path.Combine(_stateDir, _hostCfg.revealWallpaperFile);
            if (!File.Exists(full)) return "";
            return string.Format("https://prism.state/{0}?v={1}", _hostCfg.revealWallpaperFile, _revealVersionTicks);
        }

        private void DeleteOldRevealWallpapers()
        {
            try
            {
                string[] oldFiles = Directory.GetFiles(_stateDir, "reveal-wallpaper.*");
                for (int i = 0; i < oldFiles.Length; i++)
                {
                    File.Delete(oldFiles[i]);
                }
            }
            catch { }
        }

        /// <summary>
        /// 弹出原生文件对话框选择水波揭幕隐藏壁纸并拷贝至 state 目录供透明页无损渲染（含大图与 GIF）
        /// </summary>
        private void PickRevealWallpaper()
        {
            if (_modalDialogOpen) return;
            _modalDialogOpen = true;
            SetMousePassThrough(true, false);

            try
            {
                using (Form owner = new Form())
                {
                    owner.TopMost = true;
                    owner.ShowInTaskbar = false;
                    owner.FormBorderStyle = FormBorderStyle.None;
                    owner.StartPosition = FormStartPosition.CenterScreen;
                    owner.Size = new Size(1, 1);
                    owner.Opacity = 0;
                    owner.Show();

                    using (OpenFileDialog dlg = new OpenFileDialog())
                    {
                        dlg.Title = "选择水波揭幕隐藏壁纸（平时隐藏，点击水波时随波浮现）";
                        dlg.Filter = "图片文件 (*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif)|*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif|所有文件 (*.*)|*.*";
                        dlg.CheckFileExists = true;
                        if (dlg.ShowDialog(owner) == DialogResult.OK && !string.IsNullOrEmpty(dlg.FileName))
                        {
                            string ext = Path.GetExtension(dlg.FileName);
                            if (string.IsNullOrEmpty(ext)) ext = ".png";
                            ext = ext.ToLowerInvariant();
                            string targetName = "reveal-wallpaper" + ext;
                            string targetPath = Path.Combine(_stateDir, targetName);

                            DeleteOldRevealWallpapers();
                            File.Copy(dlg.FileName, targetPath, true);

                            _hostCfg.revealWallpaperFile = targetName;
                            _hostCfg.revealWallpaperName = Path.GetFileName(dlg.FileName);
                            _revealVersionTicks = DateTime.UtcNow.Ticks;
                            SaveHostConfig();
                            SyncHostStateToWeb(true);
                            LogMessage("已设置水波揭幕隐藏壁纸: " + _hostCfg.revealWallpaperName);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                LogMessage("选择水波揭幕壁纸失败: " + ex.Message);
            }
            finally
            {
                _modalDialogOpen = false;
            }
        }

        /// <summary>
        /// 清除自定义水波揭幕隐藏壁纸并退回内置星云棱镜秘境底图
        /// </summary>
        private void ClearRevealWallpaper()
        {
            DeleteOldRevealWallpapers();
            _hostCfg.revealWallpaperFile = "";
            _hostCfg.revealWallpaperName = "";
            _revealVersionTicks = DateTime.UtcNow.Ticks;
            SaveHostConfig();
            SyncHostStateToWeb(true);
            LogMessage("已清除自定义水波揭幕隐藏壁纸");
        }

        /// <summary>
        /// 按需更新穿透标志（必须始终保留 WS_EX_LAYERED 并刷新 Frame 缓存，防止桌面无法点击）
        /// </summary>
        private void SetMousePassThrough(bool passThrough, bool allowActivate)
        {
            if (!this.IsHandleCreated) return;
            if (passThrough == _passThroughActive && allowActivate == _allowActivateActive) return;

            int curStyle = GetWindowLong(this.Handle, GWL_EXSTYLE);
            int nextStyle = curStyle | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_TOPMOST;

            if (passThrough)
            {
                nextStyle |= WS_EX_TRANSPARENT | WS_EX_NOACTIVATE;
            }
            else
            {
                nextStyle &= ~WS_EX_TRANSPARENT;
                if (allowActivate) nextStyle &= ~WS_EX_NOACTIVATE;
                else nextStyle |= WS_EX_NOACTIVATE;
            }

            if (nextStyle != curStyle)
            {
                SetWindowLong(this.Handle, GWL_EXSTYLE, nextStyle);
                SetWindowPos(this.Handle, IntPtr.Zero, 0, 0, 0, 0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
            }
            _passThroughActive = passThrough;
            _allowActivateActive = allowActivate;
        }

        private void SetOverlayVisibility(bool visible)
        {
            if (!this.IsHandleCreated || visible == _overlayVisible) return;
            _overlayVisible = visible;
            if (visible)
            {
                Rectangle work = Screen.PrimaryScreen.WorkingArea;
                ShowWindow(this.Handle, SW_SHOWNOACTIVATE);
                SetWindowPos(this.Handle, HWND_TOPMOST, work.X, work.Y, work.Width, work.Height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
            }
            else
            {
                ShowWindow(this.Handle, SW_HIDE);
            }
        }

        private static ulong FileTimeToUInt64(FILETIME ft)
        {
            return ((ulong)ft.dwHighDateTime << 32) | ft.dwLowDateTime;
        }

        private void PushTelemetryIfDue(long nowTicks)
        {
            if (!_webReady || Math.Abs(nowTicks - _lastTelemetryTicks) < 2500) return;
            _lastTelemetryTicks = nowTicks;

            int memPct = 45;
            try
            {
                MEMORYSTATUSEX mem = new MEMORYSTATUSEX();
                mem.dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
                if (GlobalMemoryStatusEx(ref mem))
                {
                    memPct = (int)mem.dwMemoryLoad;
                }
            }
            catch { }

            int cpuPct = 12;
            try
            {
                FILETIME ftIdle, ftKernel, ftUser;
                if (GetSystemTimes(out ftIdle, out ftKernel, out ftUser))
                {
                    ulong idle = FileTimeToUInt64(ftIdle);
                    ulong kernel = FileTimeToUInt64(ftKernel);
                    ulong user = FileTimeToUInt64(ftUser);
                    if (_hasCpuBaseline)
                    {
                        ulong dIdle = idle - _prevIdleTime;
                        ulong dKernel = kernel - _prevKernelTime;
                        ulong dUser = user - _prevUserTime;
                        ulong total = dKernel + dUser;
                        if (total > 0)
                        {
                            double busy = (double)(total - dIdle) / (double)total;
                            cpuPct = Math.Max(0, Math.Min(100, (int)Math.Round(busy * 100.0)));
                        }
                    }
                    _prevIdleTime = idle;
                    _prevKernelTime = kernel;
                    _prevUserTime = user;
                    _hasCpuBaseline = true;
                }
            }
            catch { }

            bool activeInput = false;
            try
            {
                LASTINPUTINFO lii = new LASTINPUTINFO();
                lii.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
                if (GetLastInputInfo(ref lii))
                {
                    uint idleMs = unchecked((uint)Environment.TickCount - lii.dwTime);
                    activeInput = idleMs < 2000;
                }
            }
            catch { }

            string msg = string.Format(
                "{{\"type\":\"telemetry\",\"memPct\":{0},\"cpuPct\":{1},\"activeInput\":{2}}}",
                memPct, cpuPct, activeInput ? "true" : "false"
            );
            SendCommandToWeb(msg);
        }

        private void OnSyncTick(object sender, EventArgs e)
        {
            if (!this.IsHandleCreated || _modalDialogOpen) return;
            long nowTicks = Environment.TickCount & 0x7FFFFFFF;
            Rectangle overlayBounds = this.Bounds;

            // 1. 追踪前台外部真实应用窗口（排除本透明叠层及临时性系统弹窗/任务栏，避免打断原有应用框和宠物停靠）
            IntPtr fgHwnd = GetForegroundWindow();
            if (fgHwnd != IntPtr.Zero && fgHwnd != this.Handle)
            {
                uint fgPid;
                GetWindowThreadProcessId(fgHwnd, out fgPid);
                if (fgPid != 0 && fgPid != _selfPid)
                {
                    string fgProc = GetProcessNameCached(fgPid);
                    string fgCls = SafeGetClassName(fgHwnd);
                    bool isTransient = (!string.IsNullOrEmpty(fgProc) && TRANSIENT_SHELL_PROCESSES.Contains(fgProc))
                        || (!string.IsNullOrEmpty(fgCls) && TRANSIENT_SHELL_CLASSES.Contains(fgCls));
                    if (!isTransient)
                    {
                        _lastRealFgHwnd = fgHwnd;
                    }
                }
            }

            IntPtr trackHwnd = (_lastRealFgHwnd != IntPtr.Zero && IsWindow(_lastRealFgHwnd) && IsWindowVisible(_lastRealFgHwnd) && !IsIconic(_lastRealFgHwnd))
                ? _lastRealFgHwnd
                : IntPtr.Zero;

            bool lButtonNow = (GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0;
            bool needWindowSample = (trackHwnd != _prevTickFgHwnd) || lButtonNow || ((_windowPollTick++ % 3) == 0);
            _prevTickFgHwnd = trackHwnd;

            string procName = _cachedProcName;
            string title = _cachedTitle;
            bool isShellWindow = _cachedIsShellWindow;
            bool hasBox = _cachedHasBox;
            bool maximized = _cachedMaximized;
            bool fullscreen = _cachedFullscreen;
            int relX = _cachedRelX, relY = _cachedRelY, relW = _cachedRelW, relH = _cachedRelH;

            if (needWindowSample)
            {
                procName = "desktop";
                title = "Windows 桌面";
                isShellWindow = true;
                hasBox = false;
                maximized = false;
                fullscreen = false;
                relX = 0; relY = 0; relW = 0; relH = 0;

                if (trackHwnd != IntPtr.Zero)
                {
                    uint pid;
                    GetWindowThreadProcessId(trackHwnd, out pid);
                    procName = GetProcessNameCached(pid);
                    if (string.IsNullOrEmpty(procName)) procName = "unknown";
                    string className = SafeGetClassName(trackHwnd);
                    title = SafeGetWindowText(trackHwnd);

                    isShellWindow = SHELL_WINDOW_CLASSES.Contains(className)
                        || (SHELL_PROCESSES.Contains(procName) && !string.Equals(procName, "explorer", StringComparison.OrdinalIgnoreCase))
                        || (string.Equals(procName, "explorer", StringComparison.OrdinalIgnoreCase) && string.IsNullOrEmpty(title));

                    RECT wr;
                    if (GetAccurateWindowRect(trackHwnd, out wr))
                    {
                        int w = wr.Right - wr.Left;
                        int h = wr.Bottom - wr.Top;
                        fullscreen = IsFullscreenApp(trackHwnd, wr, isShellWindow);

                        if (!isShellWindow && w >= 180 && h >= 120)
                        {
                            // 仅当活动窗口位于主工作区内时绘制贴边棱镜边框
                            Rectangle mon = Screen.PrimaryScreen.Bounds;
                            bool onPrimary = wr.Right > mon.Left + 40 && wr.Left < mon.Right - 40 && wr.Bottom > mon.Top + 40 && wr.Top < mon.Bottom - 20;
                            if (onPrimary)
                            {
                                hasBox = true;
                                maximized = IsZoomed(trackHwnd);
                                relX = wr.Left - overlayBounds.X;
                                relY = wr.Top - overlayBounds.Y;
                                relW = w;
                                relH = h;
                            }
                        }
                    }

                    // 处理实验性当前窗口柔透
                    string ruleNow = ResolveRuleForProcess(procName);
                    bool allowGlassHere = _hostCfg.glassEnabled && !_hostCfg.paused && !fullscreen && !isShellWindow && hasBox && ruleNow == "full";
                    if (allowGlassHere)
                    {
                        ApplyWindowTranslucency(trackHwnd, _hostCfg.glassOpacity);
                    }
                    else if (_glassTargetHwnd != IntPtr.Zero)
                    {
                        RestoreAllWindowTranslucency();
                    }
                }
                else if (_glassTargetHwnd != IntPtr.Zero)
                {
                    RestoreAllWindowTranslucency();
                }

                _cachedProcName = procName;
                _cachedTitle = title;
                _cachedIsShellWindow = isShellWindow;
                _cachedHasBox = hasBox;
                _cachedMaximized = maximized;
                _cachedFullscreen = fullscreen;
                _cachedRelX = relX;
                _cachedRelY = relY;
                _cachedRelW = relW;
                _cachedRelH = relH;
            }

            bool maximizedCover = hasBox && maximized && !fullscreen;
            if (maximizedCover != _lastBackdropMaximizedCover)
            {
                _lastBackdropMaximizedCover = maximizedCover;
                SyncHostStateToBackdrop();
            }

            bool nextSuspendFs = _hostCfg.autoHideFullscreen && fullscreen;
            if (nextSuspendFs != _suspendedFullscreen)
            {
                _suspendedFullscreen = nextSuspendFs;
                SetOverlayVisibility(!_suspendedFullscreen);
                SyncHostStateToWeb(false);
            }

            bool procChanged = !string.Equals(_currentProcName, procName, StringComparison.OrdinalIgnoreCase);
            _currentProcName = procName;
            _currentTitle = string.IsNullOrEmpty(title) ? procName : title;
            _currentRule = ResolveRuleForProcess(procName);
            if (procChanged) UpdateTrayMenuState();

            string sig = string.Format("{0}|{1}|{2}|{3}|{4}|{5}|{6}|{7}|{8}",
                procName, _currentRule, hasBox ? 1 : 0, maximized ? 1 : 0, _suspendedFullscreen ? 1 : 0, relX, relY, relW, relH);
            if (_webReady && sig != _lastWindowJsonSig)
            {
                _lastWindowJsonSig = sig;
                Dictionary<string, object> wPayload = new Dictionary<string, object>();
                wPayload["type"] = "activeWindow";
                wPayload["process"] = _currentProcName;
                wPayload["title"] = _currentTitle;
                wPayload["rule"] = _currentRule;
                wPayload["hasBox"] = hasBox;
                wPayload["maximized"] = maximized;
                wPayload["fullscreen"] = fullscreen;
                wPayload["x"] = relX;
                wPayload["y"] = relY;
                wPayload["w"] = relW;
                wPayload["h"] = relH;
                SendCommandToWeb(_json.Serialize(wPayload));
            }

            // 2. 防止 Win+D 显示桌面把叠层最小化或压到底层，温和维持最顶层 Z 序
            if (!_suspendedFullscreen)
            {
                if (this.WindowState == FormWindowState.Minimized)
                {
                    this.WindowState = FormWindowState.Normal;
                }
                if (_overlayVisible && !IsWindowVisible(this.Handle))
                {
                    Rectangle work = Screen.PrimaryScreen.WorkingArea;
                    ShowWindow(this.Handle, SW_SHOWNOACTIVATE);
                    SetWindowPos(this.Handle, HWND_TOPMOST, work.X, work.Y, work.Width, work.Height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
                }
            }
            if (_overlayVisible && (procChanged || Math.Abs(nowTicks - _lastTopmostCheckTicks) > 600))
            {
                _lastTopmostCheckTicks = nowTicks;
                IntPtr prev = GetWindow(this.Handle, GW_HWNDPREV);
                if (prev != IntPtr.Zero)
                {
                    SetWindowPos(this.Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
                }
            }

            // 2.5 维护桌面图标下层底幕窗口（定时自检 Z 序及换壁纸后的延迟重挂）
            if (_hostCfg.desktopUnderIcons && !_suspendedFullscreen && _backdropForm != null && !_backdropForm.IsDisposed)
            {
                if (_pendingReattachTicks > 0 && nowTicks >= _pendingReattachTicks)
                {
                    _pendingReattachTicks = 0;
                    _backdropForm.EnsureAttachedAndZOrder(true);
                    SyncHostStateToWeb(false);
                }
                else if (Math.Abs(nowTicks - _lastBackdropZCheckTicks) >= 1500)
                {
                    _lastBackdropZCheckTicks = nowTicks;
                    _backdropForm.EnsureAttachedAndZOrder(false);
                }
            }

            // 3. 推送电脑实时内存/CPU遥测
            PushTelemetryIfDue(nowTicks);

            // 4. 检测鼠标位置、输入法命中、点击穿透热区、桌面底幕双层路由与隐私安全打字水波脉冲
            if (!_overlayVisible) return;
            POINT pt;
            bool cursorMoved = false;
            int lx = -9999;
            int ly = -9999;
            bool inside = false;
            bool justLClick = false;
            bool justRClick = false;
            bool backdropActive = (_hostCfg.desktopUnderIcons && _backdropForm != null && !_backdropForm.IsDisposed && _backdropForm.IsAttachedAndReady);
            bool cursorOnDesktop = false;

            if (GetCursorPos(out pt))
            {
                lx = pt.X - overlayBounds.X;
                ly = pt.Y - overlayBounds.Y;
                inside = (lx >= 0 && ly >= 0 && lx <= overlayBounds.Width && ly <= overlayBounds.Height);
                bool lDown = (GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0;
                bool rDown = (GetAsyncKeyState(VK_RBUTTON) & 0x8000) != 0;
                justLClick = (lDown && !_prevLButtonDown);
                justRClick = (rDown && !_prevRButtonDown);
                _prevLButtonDown = lDown;
                _prevRButtonDown = rDown;

                cursorMoved = Math.Abs(lx - _lastPtrX) >= 2 || Math.Abs(ly - _lastPtrY) >= 2;
                if (justLClick || justRClick || Math.Abs(nowTicks - _lastImeCheckTicks) >= 60)
                {
                    _lastImeCheckTicks = nowTicks;
                    _lastPointOnIme = IsPointOverIme(pt);
                }

                bool hitNonPet = false;
                bool hitPet = false;
                bool dragging = false;
                bool drawerOpen = false;
                bool petGhostEnabled = true;
                lock (_hitLock)
                {
                    dragging = _dragging;
                    drawerOpen = _drawerOpen;
                    petGhostEnabled = _petGhostEnabled;
                    if (inside)
                    {
                        for (int i = 0; i < _hitRegions.Count; i++)
                        {
                            HitRect hr = _hitRegions[i];
                            if (lx >= hr.x - 4 && lx <= hr.x + hr.w + 4 && ly >= hr.y - 4 && ly <= hr.y + hr.h + 4)
                            {
                                if (string.Equals(hr.kind, "pet", StringComparison.OrdinalIgnoreCase))
                                {
                                    hitPet = true;
                                }
                                else
                                {
                                    hitNonPet = true;
                                }
                            }
                        }
                    }
                }

                bool hitAny = hitNonPet || hitPet;
                // 若面板已打开而用户点击了热区外任意应用窗口，自动收起面板
                if (drawerOpen && justLClick && !hitAny && !dragging)
                {
                    SendCommandToWeb("{\"type\":\"closeDrawer\"}");
                }

                bool altHeld = (GetAsyncKeyState(0x12 /* VK_MENU */) & 0x8000) != 0;
                bool petAllowed = true;
                bool nextPetGhostOn = false;

                if (hitPet && !hitNonPet && petGhostEnabled && !altHeld && !dragging)
                {
                    // 沿 Z 序直接寻找本透明叠层下方的真实目标窗口，完全绕开自身的 WebView2 渲染子进程
                    IntPtr targetHwnd = FindUnderlyingWindowAt(pt);
                    if (targetHwnd == IntPtr.Zero)
                    {
                        // 处于桌面、任务栏或无真实覆盖窗体时无需幽灵化，直接允许抓取宠物
                        petAllowed = true;
                        nextPetGhostOn = false;
                    }
                    else
                    {
                        lock (_uiaLock)
                        {
                            int dReq = Math.Abs(pt.X - _uiaReqX) + Math.Abs(pt.Y - _uiaReqY);
                            if (targetHwnd != _uiaReqHwnd || dReq > 6 || Math.Abs(nowTicks - _uiaReqTicks) > 200)
                            {
                                _uiaReqX = pt.X;
                                _uiaReqY = pt.Y;
                                _uiaReqHwnd = targetHwnd;
                                _uiaReqTicks = nowTicks;
                                _uiaHasReq = true;
                                _uiaEvent.Set();
                            }

                            int dRes = Math.Abs(pt.X - _uiaResX) + Math.Abs(pt.Y - _uiaResY);
                            bool freshRes = (_uiaResTicks > 0 && _uiaResHwnd == targetHwnd && dRes <= 28 && Math.Abs(nowTicks - _uiaResTicks) <= 700);
                            if (freshRes)
                            {
                                if (_uiaResIsControl)
                                {
                                    petAllowed = false;
                                    nextPetGhostOn = true;
                                }
                                else
                                {
                                    petAllowed = true;
                                    nextPetGhostOn = false;
                                }
                            }
                            else
                            {
                                // 结果尚未返回前暂保持穿透但不变半透，避免闪烁
                                petAllowed = false;
                                nextPetGhostOn = false;
                            }
                        }
                    }
                }

                if (nextPetGhostOn != _petGhostOn)
                {
                    _petGhostOn = nextPetGhostOn;
                    SendCommandToWeb(_petGhostOn ? "{\"type\":\"petGhost\",\"on\":true}" : "{\"type\":\"petGhost\",\"on\":false}");
                }

                bool wantInteractive = (hitNonPet || dragging || (hitPet && petAllowed));
                SetMousePassThrough(!wantInteractive, drawerOpen);

                // 当启用桌面下置模式且指针不在交互热区/输入法上方时，仅在指针移动、点击或窗口切换时重判是否位于桌面
                if (backdropActive && inside && _passThroughActive && !_lastPointOnIme && !_hostCfg.paused && !_suspendedFullscreen)
                {
                    if (cursorMoved || justLClick || justRClick || procChanged)
                    {
                        _cachedCursorOnDesktop = IsPointOverDesktop(pt);
                    }
                    cursorOnDesktop = _cachedCursorOnDesktop;
                }
                else
                {
                    _cachedCursorOnDesktop = false;
                }

                if (backdropActive && _prevCursorOnDesktop && !cursorOnDesktop)
                {
                    _backdropForm.SendMessageToWeb("{\"type\":\"ptrLeave\"}");
                }
                _prevCursorOnDesktop = cursorOnDesktop;

                // 在穿透模式下实时将鼠标坐标路由至桌面图标下层或顶层透明引擎
                if (_webReady && inside && _passThroughActive && !_hostCfg.paused && !_suspendedFullscreen && _currentRule != "skip")
                {
                    if (cursorMoved || justLClick || justRClick)
                    {
                        _lastPtrX = lx;
                        _lastPtrY = ly;

                        if (cursorOnDesktop)
                        {
                            int bx = pt.X - _backdropForm.DesktopOriginX;
                            int by = pt.Y - _backdropForm.DesktopOriginY;
                            string bdMsg = string.Format(
                                "{{\"type\":\"ptr\",\"x\":{0},\"y\":{1},\"click\":{2},\"rclick\":{3},\"onIme\":false}}",
                                bx, by, justLClick ? "true" : "false", justRClick ? "true" : "false"
                            );
                            _backdropForm.SendMessageToWeb(bdMsg);
                        }

                        string ptrMsg = string.Format(
                            "{{\"type\":\"ptr\",\"x\":{0},\"y\":{1},\"click\":{2},\"rclick\":{3},\"onIme\":{4},\"routedToBackdrop\":{5}}}",
                            lx, ly, justLClick ? "true" : "false", justRClick ? "true" : "false",
                            _lastPointOnIme ? "true" : "false", cursorOnDesktop ? "true" : "false"
                        );
                        SendCommandToWeb(ptrMsg);
                    }
                }
            }

            // 5. 隐私安全打字脉搏检测（仅在未暂停、未全屏、未屏蔽应用中触发）
            if (_webReady && !_hostCfg.paused && !_suspendedFullscreen && _currentRule != "skip")
            {
                DetectTypingAndEmit(nowTicks, overlayBounds, trackHwnd, cursorMoved, justLClick, justRClick, lx, ly, backdropActive && !hasBox);
            }
        }

        /// <summary>
        /// 精准判断屏幕坐标下方是否为 Windows 桌面图标区（SHELLDLL_DefView / 所属 SysListView32）或桌面壁纸容器，避免误判文件夹窗口
        /// </summary>
        private bool IsPointOverDesktop(POINT pt)
        {
            try
            {
                IntPtr hit = WindowFromPoint(pt);
                if (hit == IntPtr.Zero || hit == this.Handle) return false;
                if (_backdropForm != null && !_backdropForm.IsDisposed && (hit == _backdropForm.Handle || GetAncestor(hit, GA_ROOT) == _backdropForm.ProgmanHandle))
                {
                    string hCls = SafeGetClassName(hit);
                    if (hCls == "SHELLDLL_DefView" || hCls == "SysListView32" || hCls == "Progman" || hCls == "WorkerW")
                    {
                        return true;
                    }
                }

                IntPtr root = GetAncestor(hit, GA_ROOT);
                string cls = SafeGetClassName(hit);
                string rootCls = root != IntPtr.Zero ? SafeGetClassName(root) : "";

                if (rootCls == "Progman") return true;
                if (cls == "Progman" || cls == "SHELLDLL_DefView") return true;
                if (cls == "SysListView32")
                {
                    IntPtr parent = GetParent(hit);
                    if (parent != IntPtr.Zero && SafeGetClassName(parent) == "SHELLDLL_DefView")
                    {
                        IntPtr gp = GetParent(parent);
                        string gpCls = gp != IntPtr.Zero ? SafeGetClassName(gp) : "";
                        if (gpCls == "Progman" || gpCls == "WorkerW") return true;
                    }
                    return false;
                }
                if (cls == "WorkerW" || rootCls == "WorkerW")
                {
                    IntPtr checkRoot = root != IntPtr.Zero ? root : hit;
                    if (FindWindowEx(checkRoot, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) return true;
                    IntPtr prog = FindWindow("Progman", null);
                    if (GetParent(hit) == prog) return true;
                }
            }
            catch { }
            return false;
        }

        /// <summary>
        /// 检测鼠标坐标下方是否为输入法候选词栏或状态条（精准识别微信输入法、微软拼音、搜狗/百度/QQ/小狼毫）
        /// </summary>
        private bool IsPointOverIme(POINT pt)
        {
            try
            {
                IntPtr hit = WindowFromPoint(pt);
                if (hit == IntPtr.Zero) return false;

                if (CheckWindowIsIme(hit)) return true;
                IntPtr root = GetAncestor(hit, 2 /* GA_ROOT */);
                if (root != IntPtr.Zero && root != hit && CheckWindowIsIme(root)) return true;
            }
            catch { }
            return false;
        }

        /// <summary>
        /// 沿 Z 序寻找本透明叠层下方涵盖给定屏幕坐标的第一个真实非壳层桌面应用窗口
        /// </summary>
        private IntPtr FindUnderlyingWindowAt(POINT pt)
        {
            uint selfPid = _selfPid;
            IntPtr backdropHandle = (_backdropForm != null && !_backdropForm.IsDisposed) ? _backdropForm.Handle : IntPtr.Zero;
            IntPtr cur = GetWindow(this.Handle, GW_HWNDNEXT);
            int guard = 0;

            while (cur != IntPtr.Zero && guard < 600)
            {
                guard++;
                try
                {
                    if (cur != this.Handle && cur != backdropHandle && IsWindowVisible(cur) && !IsIconic(cur))
                    {
                        int cloaked = 0;
                        if (DwmGetWindowAttribute(cur, DWMWA_CLOAKED, out cloaked, 4) == 0 && cloaked != 0)
                        {
                            cur = GetWindow(cur, GW_HWNDNEXT);
                            continue;
                        }

                        uint pid = 0;
                        GetWindowThreadProcessId(cur, out pid);
                        if (pid != 0 && pid != selfPid)
                        {
                            int ex = GetWindowLong(cur, GWL_EXSTYLE);
                            bool isTransparentOverlay = ((ex & WS_EX_LAYERED) != 0) && ((ex & WS_EX_TRANSPARENT) != 0);
                            if (!isTransparentOverlay)
                            {
                                RECT wr;
                                if (GetAccurateWindowRect(cur, out wr)
                                    && pt.X >= wr.Left && pt.X <= wr.Right && pt.Y >= wr.Top && pt.Y <= wr.Bottom)
                                {
                                    string cls = SafeGetClassName(cur);
                                    if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd")
                                    {
                                        // 已到达桌面或任务栏底层，无需避让按键
                                        return IntPtr.Zero;
                                    }
                                    return cur;
                                }
                            }
                        }
                    }
                }
                catch { }
                cur = GetWindow(cur, GW_HWNDNEXT);
            }
            return IntPtr.Zero;
        }

        /// <summary>
        /// UI Automation 后台工作线程（MTA）：只针对指定底层窗口句柄手动遍历树节点命中控件，完全免疫自身 WebView2 进程干扰
        /// </summary>
        private void UiaWorkerLoop()
        {
            int selfPid = (int)_selfPid;
            while (!_uiaExiting)
            {
                try
                {
                    _uiaEvent.WaitOne(500);
                    if (_uiaExiting) break;

                    int qx = 0, qy = 0;
                    IntPtr qHwnd = IntPtr.Zero;
                    bool hasReq = false;
                    lock (_uiaLock)
                    {
                        if (_uiaHasReq)
                        {
                            qx = _uiaReqX;
                            qy = _uiaReqY;
                            qHwnd = _uiaReqHwnd;
                            _uiaHasReq = false;
                            hasReq = true;
                        }
                    }
                    if (!hasReq || qHwnd == IntPtr.Zero) continue;

                    bool isCtrl = false;
                    try
                    {
                        System.Windows.Automation.AutomationElement root =
                            System.Windows.Automation.AutomationElement.FromHandle(qHwnd);
                        if (root != null)
                        {
                            System.Windows.Automation.AutomationElement hitEl = HitTestElementTree(root, new System.Windows.Point(qx, qy));
                            string hwndCls = SafeGetClassName(qHwnd);
                            isCtrl = IsKeyControl(hitEl, selfPid, hwndCls);
                        }
                    }
                    catch
                    {
                        isCtrl = false;
                    }

                    long doneTicks = Environment.TickCount & 0x7FFFFFFF;
                    lock (_uiaLock)
                    {
                        _uiaResX = qx;
                        _uiaResY = qy;
                        _uiaResHwnd = qHwnd;
                        _uiaResIsControl = isCtrl;
                        _uiaResTicks = doneTicks;
                    }
                }
                catch { }
            }
        }

        /// <summary>
        /// 沿指定窗口的 ControlView 树向下手动精准命中坐标下的最内层可见 UIA 节点（最多 40 层，每层最多 400 子项）
        /// </summary>
        private static System.Windows.Automation.AutomationElement HitTestElementTree(
            System.Windows.Automation.AutomationElement root, System.Windows.Point screenPt)
        {
            System.Windows.Automation.AutomationElement cur = root;
            System.Windows.Automation.TreeWalker walker = System.Windows.Automation.TreeWalker.ControlViewWalker;

            for (int depth = 0; depth < 40 && cur != null; depth++)
            {
                System.Windows.Automation.AutomationElement matched = null;
                System.Windows.Automation.AutomationElement child = null;
                try { child = walker.GetFirstChild(cur); }
                catch { break; }

                int siblingGuard = 0;
                while (child != null && siblingGuard < 400)
                {
                    siblingGuard++;
                    try
                    {
                        if (!child.Current.IsOffscreen)
                        {
                            System.Windows.Rect rect = child.Current.BoundingRectangle;
                            if (!rect.IsEmpty && rect.Contains(screenPt))
                            {
                                // 同一层级中越靠后的兄弟节点通常位于更上层的绘制序列，取最后一个命中项
                                matched = child;
                            }
                        }
                    }
                    catch { }

                    try { child = walker.GetNextSibling(child); }
                    catch { break; }
                }

                if (matched == null) break;
                cur = matched;
            }
            return cur;
        }

        /// <summary>
        /// 沿 UIA ControlView 树向上最多检查 3 层，判断当前点下是否落在按钮、链接、输入框、菜单项等关键控件内
        /// </summary>
        private bool IsKeyControl(System.Windows.Automation.AutomationElement el, int selfPid, string targetCls)
        {
            if (el == null) return false;
            try
            {
                if (el.Current.ProcessId == selfPid) return false;
            }
            catch
            {
                return false;
            }

            System.Windows.Automation.AutomationElement cur = el;
            for (int depth = 0; depth < 3 && cur != null; depth++)
            {
                try
                {
                    int pid = cur.Current.ProcessId;
                    if (pid == selfPid) return false;

                    System.Windows.Automation.ControlType ct = cur.Current.ControlType;
                    if (IsInteractiveControlType(ct))
                    {
                        System.Windows.Rect br = cur.Current.BoundingRectangle;
                        if (!br.IsEmpty && br.Width > 0 && br.Height > 0 && br.Width <= 900 && br.Height <= 320)
                        {
                            long nowT = Environment.TickCount & 0x7FFFFFFF;
                            if (Math.Abs(nowT - _lastUiaLogTicks) >= 2000)
                            {
                                _lastUiaLogTicks = nowT;
                                string ctName = ct != null ? ct.ProgrammaticName : "";
                                string elName = cur.Current.Name ?? "";
                                LogMessage(string.Format("宠物下方检测到按键 [{0}]: {1} '{2}'", targetCls, ctName, elName));
                            }
                            return true;
                        }
                    }
                }
                catch { }

                try
                {
                    cur = System.Windows.Automation.TreeWalker.ControlViewWalker.GetParent(cur);
                }
                catch
                {
                    cur = null;
                }
            }
            return false;
        }

        private static bool IsInteractiveControlType(System.Windows.Automation.ControlType ct)
        {
            if (ct == null) return false;
            return ct == System.Windows.Automation.ControlType.Button
                || ct == System.Windows.Automation.ControlType.SplitButton
                || ct == System.Windows.Automation.ControlType.Hyperlink
                || ct == System.Windows.Automation.ControlType.CheckBox
                || ct == System.Windows.Automation.ControlType.RadioButton
                || ct == System.Windows.Automation.ControlType.ComboBox
                || ct == System.Windows.Automation.ControlType.Edit
                || ct == System.Windows.Automation.ControlType.MenuItem
                || ct == System.Windows.Automation.ControlType.TabItem
                || ct == System.Windows.Automation.ControlType.Slider
                || ct == System.Windows.Automation.ControlType.Spinner;
        }

        private bool CheckWindowIsIme(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero || hwnd == this.Handle) return false;
            string cls = SafeGetClassName(hwnd);
            if (!string.IsNullOrEmpty(cls))
            {
                if (cls.StartsWith("WeType.", StringComparison.OrdinalIgnoreCase)
                    || cls.StartsWith("wetype.", StringComparison.OrdinalIgnoreCase)
                    || cls.IndexOf("Candidate", StringComparison.OrdinalIgnoreCase) >= 0
                    || cls.IndexOf("MSCTFIME", StringComparison.OrdinalIgnoreCase) >= 0
                    || cls.IndexOf("Sogou", StringComparison.OrdinalIgnoreCase) >= 0
                    || cls.IndexOf("Weasel", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    return true;
                }
            }
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid != 0)
            {
                string proc = GetProcessNameCached(pid);
                if (!string.IsNullOrEmpty(proc) && IME_PROCESSES.Contains(proc))
                {
                    return true;
                }
            }
            return false;
        }

        /// <summary>
        /// 隐私安全的打字脉搏检测（仅统计常规按键区当前按下的数量，不读取、不保存任何字符内容）
        /// </summary>
        private void DetectTypingAndEmit(
            long nowTicks, Rectangle overlayBounds, IntPtr trackHwnd,
            bool cursorMoved, bool justLClick, bool justRClick, int ptrX, int ptrY, bool routeToDesktopBackdrop)
        {
            uint inputTick = 0;
            bool inputTickChanged = false;
            try
            {
                LASTINPUTINFO lii = new LASTINPUTINFO();
                lii.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
                if (GetLastInputInfo(ref lii))
                {
                    inputTick = lii.dwTime;
                    if (_prevLastInputTick != 0 && inputTick != _prevLastInputTick)
                    {
                        inputTickChanged = true;
                    }
                    _prevLastInputTick = inputTick;
                }
            }
            catch { }

            // 空闲且无按键按住时跳过 84 次 GetAsyncKeyState 系统调用
            if (!inputTickChanged && _prevHeldKeyCount == 0) return;

            int heldCount = CountTypingKeysHeld();
            bool keyEdge = heldCount > _prevHeldKeyCount;
            _prevHeldKeyCount = heldCount;

            bool freshInputPulse = (heldCount > 0 && inputTickChanged && !cursorMoved && !justLClick && !justRClick);
            if (!keyEdge && !freshInputPulse) return;
            if (Math.Abs(nowTicks - _lastTypingEmitTicks) < 70) return;
            _lastTypingEmitTicks = nowTicks;

            int tx, ty;
            ResolveTypingAnchorPoint(overlayBounds, trackHwnd, ptrX, ptrY, out tx, out ty);
            if (routeToDesktopBackdrop && _backdropForm != null && !_backdropForm.IsDisposed && _backdropForm.IsAttachedAndReady)
            {
                int bx = tx + overlayBounds.X - _backdropForm.DesktopOriginX;
                int by = ty + overlayBounds.Y - _backdropForm.DesktopOriginY;
                _backdropForm.SendMessageToWeb(string.Format("{{\"type\":\"typing\",\"x\":{0},\"y\":{1}}}", bx, by));
                SendCommandToWeb("{\"type\":\"mascotActivity\"}");
                return;
            }
            string msg = string.Format("{{\"type\":\"typing\",\"x\":{0},\"y\":{1}}}", tx, ty);
            SendCommandToWeb(msg);
        }

        private static int CountTypingKeysHeld()
        {
            int count = 0;
            // 退格、回车、空格
            if ((GetAsyncKeyState(0x08) & 0x8000) != 0) count++;
            if ((GetAsyncKeyState(0x0D) & 0x8000) != 0) count++;
            if ((GetAsyncKeyState(0x20) & 0x8000) != 0) count++;
            // 数字与字母区 0-9, A-Z
            for (int vk = 0x30; vk <= 0x5A; vk++)
            {
                if ((GetAsyncKeyState(vk) & 0x8000) != 0) count++;
            }
            // 常见符号与括号区
            for (int vk = 0xBA; vk <= 0xDF; vk++)
            {
                if ((GetAsyncKeyState(vk) & 0x8000) != 0) count++;
            }
            return count;
        }

        /// <summary>
        /// 按优先级解析打字小水波坐标：微信输入法候选栏 -> Win32 文本光标 -> 当前活动窗口输入区
        /// </summary>
        private void ResolveTypingAnchorPoint(Rectangle overlayBounds, IntPtr trackHwnd, int ptrX, int ptrY, out int tx, out int ty)
        {
            // 1. 优先锚定可见的微信输入法候选词框附近
            try
            {
                IntPtr cand = FindWindow("WeType.NativeCandidate.Direct2D.v2", null);
                if (cand != IntPtr.Zero && IsWindowVisible(cand))
                {
                    RECT rc;
                    if (GetWindowRect(cand, out rc) && (rc.Right - rc.Left) > 20)
                    {
                        tx = Math.Max(20, Math.Min(overlayBounds.Width - 20, rc.Left + 28 - overlayBounds.X));
                        ty = Math.Max(24, Math.Min(overlayBounds.Height - 24, rc.Top - 16 - overlayBounds.Y));
                        return;
                    }
                }
            }
            catch { }

            // 2. 次优读取前台线程的 Win32 文本光标（Caret）坐标
            try
            {
                IntPtr targetHwnd = trackHwnd != IntPtr.Zero ? trackHwnd : GetForegroundWindow();
                if (targetHwnd != IntPtr.Zero && targetHwnd != this.Handle)
                {
                    uint outPid;
                    uint tid = GetWindowThreadProcessId(targetHwnd, out outPid);
                    if (tid != 0)
                    {
                        GUITHREADINFO gti = new GUITHREADINFO();
                        gti.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
                        if (GetGUIThreadInfo(tid, ref gti) && gti.hwndCaret != IntPtr.Zero)
                        {
                            POINT cp = new POINT();
                            cp.X = gti.rcCaret.Left;
                            cp.Y = (gti.rcCaret.Top + gti.rcCaret.Bottom) / 2;
                            if (ClientToScreen(gti.hwndCaret, ref cp))
                            {
                                int cx = cp.X - overlayBounds.X;
                                int cy = cp.Y - overlayBounds.Y;
                                if (cx >= 0 && cy >= 0 && cx <= overlayBounds.Width && cy <= overlayBounds.Height)
                                {
                                    tx = cx;
                                    ty = cy;
                                    return;
                                }
                            }
                        }
                    }
                }
            }
            catch { }

            // 3. 回退到当前活动窗口下半部输入区（若光标恰好在活动窗下半部则就近跟随，否则按节奏微偏移）
            _typingBeatIndex = (_typingBeatIndex + 1) % 7;
            if (trackHwnd != IntPtr.Zero)
            {
                RECT wr;
                if (GetAccurateWindowRect(trackHwnd, out wr))
                {
                    int rx = wr.Left - overlayBounds.X;
                    int ry = wr.Top - overlayBounds.Y;
                    int rw = wr.Right - wr.Left;
                    int rh = wr.Bottom - wr.Top;
                    if (rw > 200 && rh > 120)
                    {
                        if (ptrX >= rx && ptrX <= rx + rw && ptrY >= ry + rh * 0.45 && ptrY <= ry + rh)
                        {
                            tx = ptrX + (_typingBeatIndex - 3) * 14;
                            ty = ptrY;
                            return;
                        }
                        tx = Math.Max(24, Math.Min(overlayBounds.Width - 24, rx + rw / 2 + (_typingBeatIndex - 3) * 28));
                        ty = Math.Max(24, Math.Min(overlayBounds.Height - 40, ry + (int)Math.Round(rh * 0.78)));
                        return;
                    }
                }
            }

            tx = overlayBounds.Width / 2 + (_typingBeatIndex - 3) * 26;
            ty = Math.Max(60, overlayBounds.Height - 160);
        }
    }

    /// <summary>
    /// 桌面图标下层透明画布宿主窗体（兼容 Windows 11 24H2 Raised Desktop 与传统 WorkerW 双架构）：
    /// 1. 直接挂入 Progman 树内，Z 序精准插入 SHELLDLL_DefView（桌面图标）紧后、WorkerW（静态壁纸）之前；
    /// 2. 确保光带、水波、隐藏壁纸揭幕与流体波场永远位于桌面文件下方，绝不遮盖或阻挡桌面图标点击；
    /// 3. 复用主窗体 WebView2Environment，极低额外资源占用。
    /// </summary>
    public class DesktopBackdropForm : Form
    {
        private const int GWL_STYLE = -16;
        private const int GWL_EXSTYLE = -20;
        private const int GW_HWNDPREV = 3;

        private const int WS_CAPTION = 0x00C00000;
        private const int WS_CHILD = 0x40000000;
        private const int WS_CLIPSIBLINGS = 0x04000000;
        private const int WS_CLIPCHILDREN = 0x02000000;
        private const int WS_VISIBLE = 0x10000000;
        private const int WS_POPUP = unchecked((int)0x80000000);
        private const int WS_THICKFRAME = 0x00040000;
        private const int WS_MINIMIZEBOX = 0x00020000;
        private const int WS_MAXIMIZEBOX = 0x00010000;
        private const int WS_SYSMENU = 0x00080000;

        private const int WS_EX_TRANSPARENT = 0x00000020;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_LAYERED = 0x00080000;
        private const int WS_EX_APPWINDOW = 0x00040000;
        private const int WS_EX_NOACTIVATE = 0x08000000;
        private const int WS_EX_NOREDIRECTIONBITMAP = 0x00200000;

        private const uint LWA_ALPHA = 0x00000002;
        private const uint SMTO_NORMAL = 0x0000;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_FRAMECHANGED = 0x0020;
        private const uint SWP_SHOWWINDOW = 0x0040;
        private const int SW_HIDE = 0;

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MARGINS
        {
            public int cxLeftWidth;
            public int cxRightWidth;
            public int cyTopHeight;
            public int cyBottomHeight;
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindowEx(IntPtr hwndParent, IntPtr hwndChildAfter, string lpszClass, string lpszWindow);

        [DllImport("user32.dll")]
        private static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

        [DllImport("user32.dll")]
        private static extern IntPtr GetParent(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern IntPtr GetWindow(IntPtr hWnd, int uCmd);

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll")]
        private static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

        [DllImport("dwmapi.dll")]
        private static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref MARGINS pMarInset);

        private readonly string _baseDir;
        private readonly string _stateDir;
        private readonly Action<string> _logger;
        private readonly WebView2 _webView;
        private bool _webInitStarted = false;
        private bool _webReady = false;
        private bool _attached = false;
        private IntPtr _progmanHwnd = IntPtr.Zero;
        private IntPtr _defViewHwnd = IntPtr.Zero;
        private IntPtr _targetParentHwnd = IntPtr.Zero;
        private bool _isRaisedDesktop24H2 = false;
        private int _desktopOriginX = 0;
        private int _desktopOriginY = 0;

        public event EventHandler WebReady;

        public bool IsWebReady { get { return _webReady; } }
        public bool IsAttached { get { return _attached && this.IsHandleCreated && IsWindow(this.Handle); } }
        public bool IsAttachedAndReady { get { return IsAttached && _webReady; } }
        public IntPtr ProgmanHandle { get { return _progmanHwnd; } }
        public int DesktopOriginX { get { return _desktopOriginX; } }
        public int DesktopOriginY { get { return _desktopOriginY; } }

        public DesktopBackdropForm(string baseDir, string stateDir, Action<string> logger)
        {
            _baseDir = baseDir;
            _stateDir = string.IsNullOrEmpty(stateDir) ? Path.Combine(baseDir, "state") : stateDir;
            _logger = logger;

            Rectangle monBounds = Screen.PrimaryScreen.Bounds;
            this.Text = "Obsidian Prism Desktop Backdrop";
            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.StartPosition = FormStartPosition.Manual;
            this.Bounds = monBounds;
            this.BackColor = Color.Black;
            this.SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint, true);

            _webView = new WebView2();
            _webView.Dock = DockStyle.Fill;
            _webView.DefaultBackgroundColor = Color.Transparent;
            this.Controls.Add(_webView);
        }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                // 关键：桌面下层窗体绝不能加 WS_EX_TOPMOST，靠 LAYERED+TRANSPARENT 实现全通道透明与穿透
                cp.ExStyle |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
                cp.ExStyle &= ~WS_EX_TOPMOST;
                return cp;
            }
        }

        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0));
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try { SetLayeredWindowAttributes(this.Handle, 0, 255, LWA_ALPHA); } catch { }
            try
            {
                MARGINS m = new MARGINS();
                m.cxLeftWidth = -1;
                m.cxRightWidth = -1;
                m.cyTopHeight = -1;
                m.cyBottomHeight = -1;
                DwmExtendFrameIntoClientArea(this.Handle, ref m);
            }
            catch { }
        }

        public async void InitWebViewAsync(CoreWebView2Environment sharedEnv)
        {
            if (_webInitStarted || sharedEnv == null) return;
            _webInitStarted = true;
            try
            {
                await _webView.EnsureCoreWebView2Async(sharedEnv);
                CoreWebView2 core = _webView.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDevToolsEnabled = true;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsZoomControlEnabled = false;

                core.SetVirtualHostNameToFolderMapping(
                    "prism.global",
                    _baseDir,
                    CoreWebView2HostResourceAccessKind.Allow
                );
                core.SetVirtualHostNameToFolderMapping(
                    "prism.state",
                    _stateDir,
                    CoreWebView2HostResourceAccessKind.Allow
                );

                core.NavigationCompleted += (s, ev) =>
                {
                    _webReady = ev.IsSuccess;
                    Log("桌面图标下层透明引擎加载完成 success=" + ev.IsSuccess);
                    if (ev.IsSuccess && WebReady != null)
                    {
                        try { WebReady(this, EventArgs.Empty); } catch { }
                    }
                };

                _webView.Source = new Uri("https://prism.global/src/desktop-backdrop.html");
            }
            catch (Exception ex)
            {
                Log("桌面下层 WebView2 初始化失败: " + ex.ToString());
            }
        }

        public void SendMessageToWeb(string jsonText)
        {
            try
            {
                if (_webReady && _webView != null && _webView.CoreWebView2 != null)
                {
                    _webView.CoreWebView2.PostWebMessageAsString(jsonText);
                }
            }
            catch { }
        }

        /// <summary>
        /// 将桌面底幕窗口挂载至 Progman / SHELLDLL_DefView 正下方，确保文件图标与名称永远浮在光带与水波之上
        /// </summary>
        public bool AttachToDesktop()
        {
            if (!this.IsHandleCreated) return false;
            try
            {
                IntPtr progman = FindWindow("Progman", null);
                if (progman == IntPtr.Zero)
                {
                    Log("未找到 Progman 窗口，无法嵌入桌面图标下层");
                    _attached = false;
                    return false;
                }

                _progmanHwnd = progman;
                int progEx = GetWindowLong(progman, GWL_EXSTYLE);
                _isRaisedDesktop24H2 = (progEx & WS_EX_NOREDIRECTIONBITMAP) != 0;

                if (_isRaisedDesktop24H2)
                {
                    // Win11 24H2 Raised Desktop：SHELLDLL_DefView 与 WorkerW 同为 Progman 子窗口
                    IntPtr defView = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
                    IntPtr workerW = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
                    if (workerW == IntPtr.Zero)
                    {
                        IntPtr res;
                        SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0x1), SMTO_NORMAL, 1000, out res);
                        defView = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
                        workerW = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
                    }

                    if (defView == IntPtr.Zero)
                    {
                        Log("Win11 24H2 模式下未找到 SHELLDLL_DefView，挂载中止");
                        _attached = false;
                        return false;
                    }

                    RECT pr;
                    Rectangle fallback = Screen.PrimaryScreen.Bounds;
                    int pw = fallback.Width;
                    int ph = fallback.Height;
                    int ox = fallback.Left;
                    int oy = fallback.Top;
                    if (GetWindowRect(progman, out pr) && (pr.Right - pr.Left) > 200 && (pr.Bottom - pr.Top) > 200)
                    {
                        ox = pr.Left;
                        oy = pr.Top;
                        pw = pr.Right - pr.Left;
                        ph = pr.Bottom - pr.Top;
                    }

                    _desktopOriginX = ox;
                    _desktopOriginY = oy;
                    _defViewHwnd = defView;
                    _targetParentHwnd = progman;

                    SetParent(this.Handle, progman);

                    int style = GetWindowLong(this.Handle, GWL_STYLE);
                    style &= ~(WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU);
                    style |= WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_CLIPCHILDREN;
                    SetWindowLong(this.Handle, GWL_STYLE, style);

                    int exStyle = GetWindowLong(this.Handle, GWL_EXSTYLE);
                    exStyle &= ~(WS_EX_TOPMOST | WS_EX_APPWINDOW);
                    exStyle |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
                    SetWindowLong(this.Handle, GWL_EXSTYLE, exStyle);

                    SetLayeredWindowAttributes(this.Handle, 0, 255, LWA_ALPHA);
                    SetWindowPos(this.Handle, defView, 0, 0, pw, ph, SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
                    this.Size = new Size(pw, ph);

                    _attached = true;
                    Log(string.Format(
                        "桌面图标下层(24H2 RaisedDesktop)已挂载: Progman={0} DefView={1} WorkerW={2} Backdrop={3} rect=({4},{5},{6},{7})",
                        progman.ToInt64(), defView.ToInt64(), workerW.ToInt64(), this.Handle.ToInt64(), ox, oy, pw, ph
                    ));
                    return true;
                }
                else
                {
                    // 传统 Win10 / Win11 23H2 兼容模式：通过 0x052C 唤醒独立背景 WorkerW
                    IntPtr res;
                    SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0x1), SMTO_NORMAL, 1000, out res);

                    IntPtr legacyWorker = IntPtr.Zero;
                    IntPtr cur = IntPtr.Zero;
                    while (true)
                    {
                        cur = FindWindowEx(IntPtr.Zero, cur, "WorkerW", null);
                        if (cur == IntPtr.Zero) break;
                        IntPtr dv = FindWindowEx(cur, IntPtr.Zero, "SHELLDLL_DefView", null);
                        if (dv != IntPtr.Zero)
                        {
                            legacyWorker = FindWindowEx(IntPtr.Zero, cur, "WorkerW", null);
                            break;
                        }
                    }

                    if (legacyWorker == IntPtr.Zero)
                    {
                        Log("传统模式下未找到目标背景 WorkerW");
                        _attached = false;
                        return false;
                    }

                    RECT wr;
                    Rectangle fallback = Screen.PrimaryScreen.Bounds;
                    int lw = fallback.Width;
                    int lh = fallback.Height;
                    int ox = fallback.Left;
                    int oy = fallback.Top;
                    if (GetWindowRect(legacyWorker, out wr) && (wr.Right - wr.Left) > 200 && (wr.Bottom - wr.Top) > 200)
                    {
                        ox = wr.Left;
                        oy = wr.Top;
                        lw = wr.Right - wr.Left;
                        lh = wr.Bottom - wr.Top;
                    }

                    _desktopOriginX = ox;
                    _desktopOriginY = oy;
                    _defViewHwnd = IntPtr.Zero;
                    _targetParentHwnd = legacyWorker;

                    SetParent(this.Handle, legacyWorker);

                    int style = GetWindowLong(this.Handle, GWL_STYLE);
                    style &= ~(WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU);
                    style |= WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_CLIPCHILDREN;
                    SetWindowLong(this.Handle, GWL_STYLE, style);

                    int exStyle = GetWindowLong(this.Handle, GWL_EXSTYLE);
                    exStyle &= ~(WS_EX_TOPMOST | WS_EX_APPWINDOW);
                    exStyle |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
                    SetWindowLong(this.Handle, GWL_EXSTYLE, exStyle);

                    SetLayeredWindowAttributes(this.Handle, 0, 255, LWA_ALPHA);
                    SetWindowPos(this.Handle, IntPtr.Zero, 0, 0, lw, lh, SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
                    this.Size = new Size(lw, lh);

                    _attached = true;
                    Log(string.Format("桌面图标下层(Legacy WorkerW)已挂载: WorkerW={0} Backdrop={1}", legacyWorker.ToInt64(), this.Handle.ToInt64()));
                    return true;
                }
            }
            catch (Exception ex)
            {
                Log("AttachToDesktop 异常: " + ex.Message);
                _attached = false;
                return false;
            }
        }

        /// <summary>
        /// 定期核查并修复父子关系与 Z 序位置（防止系统壁纸过渡或资源管理器重建后 Z 序漂移）
        /// </summary>
        public void EnsureAttachedAndZOrder(bool forceReattach)
        {
            if (!this.IsHandleCreated) return;
            try
            {
                if (forceReattach || !_attached || _targetParentHwnd == IntPtr.Zero || !IsWindow(_targetParentHwnd))
                {
                    AttachToDesktop();
                    return;
                }

                IntPtr curParent = GetParent(this.Handle);
                if (curParent != _targetParentHwnd || !IsWindowVisible(this.Handle))
                {
                    AttachToDesktop();
                    return;
                }

                if (_isRaisedDesktop24H2)
                {
                    IntPtr curDefView = FindWindowEx(_progmanHwnd, IntPtr.Zero, "SHELLDLL_DefView", null);
                    if (curDefView == IntPtr.Zero)
                    {
                        AttachToDesktop();
                        return;
                    }
                    IntPtr prev = GetWindow(this.Handle, GW_HWNDPREV);
                    if (prev != curDefView)
                    {
                        RECT pr;
                        int pw = this.Width;
                        int ph = this.Height;
                        if (GetWindowRect(_progmanHwnd, out pr) && (pr.Right - pr.Left) > 200 && (pr.Bottom - pr.Top) > 200)
                        {
                            _desktopOriginX = pr.Left;
                            _desktopOriginY = pr.Top;
                            pw = pr.Right - pr.Left;
                            ph = pr.Bottom - pr.Top;
                        }
                        _defViewHwnd = curDefView;
                        SetWindowPos(this.Handle, curDefView, 0, 0, pw, ph, SWP_NOACTIVATE | SWP_SHOWWINDOW);
                    }
                }
            }
            catch { }
        }

        /// <summary>
        /// 解除桌面挂载并隐藏，避免残留孤儿子窗口或拦截刷新
        /// </summary>
        public void DetachAndHide()
        {
            _attached = false;
            if (!this.IsHandleCreated) return;
            try
            {
                ShowWindow(this.Handle, SW_HIDE);
                if (GetParent(this.Handle) != IntPtr.Zero)
                {
                    SetParent(this.Handle, IntPtr.Zero);
                }
            }
            catch { }
        }

        private void Log(string msg)
        {
            if (_logger != null)
            {
                try { _logger(msg); } catch { }
            }
        }
    }

    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        private static extern IntPtr SetProcessDpiAwarenessContext(IntPtr value);

        private static void EnableHighDpi()
        {
            try { SetProcessDpiAwarenessContext((IntPtr)(-4)); }
            catch { try { SetProcessDPIAware(); } catch { } }
        }

        /// <summary>
        /// 写入启动阶段崩溃日志（优先写入数据目录 state，无权限时自动回退至 LocalAppData）
        /// </summary>
        private static string WriteStartupCrashLog(string dataRoot, string title, string detail)
        {
            string line = string.Format("[{0}] [{1}] {2}{3}", DateTime.Now.ToString("o"), title, detail, Environment.NewLine);
            List<string> candidates = new List<string>();
            if (!string.IsNullOrEmpty(dataRoot))
            {
                candidates.Add(Path.Combine(dataRoot, "state", "startup-crash.log"));
            }
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (!string.IsNullOrEmpty(localApp))
            {
                candidates.Add(Path.Combine(localApp, "ObsidianPrismGlobal", "startup-crash.log"));
            }

            for (int i = 0; i < candidates.Count; i++)
            {
                try
                {
                    string path = candidates[i];
                    string dir = Path.GetDirectoryName(path);
                    if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                    File.AppendAllText(path, line, Encoding.UTF8);
                    return path;
                }
                catch { }
            }
            return "";
        }

        /// <summary>
        /// 解析可写的状态与缓存根目录（优先使用程序同级目录；若处于 Program Files 等只读目录则回退至 LocalAppData）
        /// </summary>
        private static string ResolveWritableDataRoot(string baseDir)
        {
            try
            {
                string stateDir = Path.Combine(baseDir, "state");
                Directory.CreateDirectory(stateDir);
                string probe = Path.Combine(stateDir, ".write-test");
                File.WriteAllText(probe, "ok", Encoding.UTF8);
                File.Delete(probe);
                return baseDir;
            }
            catch
            {
                string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string fallback = Path.Combine(string.IsNullOrEmpty(localApp) ? baseDir : localApp, "ObsidianPrismGlobal");
                try { Directory.CreateDirectory(Path.Combine(fallback, "state")); } catch { }
                return fallback;
            }
        }

        /// <summary>
        /// 启动前自检必需运行时 DLL 与前端资源文件是否完整解压
        /// </summary>
        private static bool CheckRequiredFiles(string baseDir, out List<string> missing)
        {
            string[] required = new string[]
            {
                "Microsoft.Web.WebView2.Core.dll",
                "Microsoft.Web.WebView2.WinForms.dll",
                "WebView2Loader.dll",
                @"src\global-overlay.html",
                @"src\global-client.js",
                @"vendor\ripple-core.js"
            };
            missing = new List<string>();
            for (int i = 0; i < required.Length; i++)
            {
                string full = Path.Combine(baseDir, required[i]);
                if (!File.Exists(full))
                {
                    missing.Add(required[i]);
                }
            }
            return missing.Count == 0;
        }

        /// <summary>
        /// 检测本机是否已安装 Microsoft Edge WebView2 Runtime（遍历官方注册表路径）
        /// </summary>
        private static bool IsWebView2RuntimeInstalled()
        {
            string subKey = @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
            string wowSubKey = @"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
            try
            {
                using (RegistryKey k1 = Registry.LocalMachine.OpenSubKey(wowSubKey, false))
                {
                    string pv = k1 != null ? Convert.ToString(k1.GetValue("pv")) : "";
                    if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                }
            }
            catch { }
            try
            {
                using (RegistryKey k2 = Registry.LocalMachine.OpenSubKey(subKey, false))
                {
                    string pv = k2 != null ? Convert.ToString(k2.GetValue("pv")) : "";
                    if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                }
            }
            catch { }
            try
            {
                using (RegistryKey k3 = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}", false))
                {
                    string pv = k3 != null ? Convert.ToString(k3.GetValue("pv")) : "";
                    if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                }
            }
            catch { }
            return false;
        }

        /// <summary>
        /// 弹出可读中文错误提示并记录崩溃日志，彻底消除静默闪退
        /// </summary>
        private static void ShowFatalDialog(string dataRoot, string title, Exception ex)
        {
            string detail = ex != null ? ex.ToString() : "未知异常";
            string logFile = WriteStartupCrashLog(dataRoot, title, detail);

            StringBuilder sb = new StringBuilder();
            sb.AppendLine("Obsidian Prism Global 启动遇到问题：");
            sb.AppendLine();

            if (ex is FileLoadException || ex is NotSupportedException)
            {
                sb.AppendLine("原因：核心依赖库被 Windows 安全机制锁定，无法加载。");
                sb.AppendLine("解决办法：");
                sb.AppendLine("1. 双击同目录下的 Launch-ObsidianPrism.bat 一键解除锁定并启动；");
                sb.AppendLine("2. 或右键下载的 ZIP 压缩包 -> 属性 -> 勾选“解除锁定”后重新解压。");
            }
            else if (ex is BadImageFormatException)
            {
                sb.AppendLine("原因：系统架构不匹配，本程序仅支持 64 位 (x64) Windows 10/11。");
            }
            else
            {
                sb.AppendLine(ex != null ? ex.Message : title);
            }

            if (!string.IsNullOrEmpty(logFile))
            {
                sb.AppendLine();
                sb.AppendLine("详细日志已保存至：");
                sb.AppendLine(logFile);
            }

            try
            {
                MessageBox.Show(sb.ToString(), "Obsidian Prism Global - " + title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            catch { }
        }

        /// <summary>
        /// 延迟 JIT 创建主窗体，确保 Main() 在预检和异常捕获器就位后再触发 WebView2 程序集解析
        /// </summary>
        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void RunOverlayApp(string baseDir, string dataRoot, EventWaitHandle wakeEvent)
        {
            GlobalOverlayForm form = new GlobalOverlayForm(baseDir, dataRoot);

            // 后台监听桌面图标二次双击唤醒信号，打开控制中心
            Thread wakeThread = new Thread(() =>
            {
                while (!form.IsDisposed)
                {
                    if (wakeEvent.WaitOne(1000))
                    {
                        try
                        {
                            if (!form.IsDisposed && form.IsHandleCreated)
                            {
                                form.BeginInvoke((Action)(() => form.OpenOrTogglePanelFromWake()));
                            }
                        }
                        catch { }
                    }
                }
            });
            wakeThread.IsBackground = true;
            wakeThread.Start();

            Application.Run(form);
        }

        [STAThread]
        private static void Main()
        {
            Environment.SetEnvironmentVariable("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "0");
            EnableHighDpi();

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string dataRoot = baseDir;

            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += (s, ev) =>
            {
                ShowFatalDialog(dataRoot, "界面线程异常", ev.Exception);
            };
            AppDomain.CurrentDomain.UnhandledException += (s, ev) =>
            {
                Exception ex = ev.ExceptionObject as Exception;
                ShowFatalDialog(dataRoot, "未捕获异常", ex ?? new Exception(Convert.ToString(ev.ExceptionObject)));
            };

            try
            {
                List<string> missing;
                if (!CheckRequiredFiles(baseDir, out missing))
                {
                    string msg = string.Format(
                        "缺少必要的程序文件（共 {0} 项）：\n- {1}\n\n请先将整个 ZIP 压缩包完整解压到普通文件夹后再运行，不要在压缩包内直接双击，也不要只复制单个 .exe 文件。\n\n当前启动目录：{2}",
                        missing.Count,
                        string.Join("\n- ", missing.ToArray()),
                        baseDir
                    );
                    WriteStartupCrashLog(dataRoot, "文件不完整", msg);
                    MessageBox.Show(msg, "Obsidian Prism Global - 无法启动", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }

                if (!IsWebView2RuntimeInstalled())
                {
                    WriteStartupCrashLog(dataRoot, "缺少 WebView2 Runtime", "注册表未检测到 Microsoft Edge WebView2 运行时");
                    DialogResult ans = MessageBox.Show(
                        "当前电脑尚未安装 Microsoft Edge WebView2 运行时，桌面透明引擎无法启动。\n\n是否立即打开微软官方下载页面安装（安装完成后重新打开本程序即可）？",
                        "Obsidian Prism Global - 缺少运行环境",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Information
                    );
                    if (ans == DialogResult.Yes)
                    {
                        try
                        {
                            Process.Start(new ProcessStartInfo("https://go.microsoft.com/fwlink/p/?LinkId=2124703") { UseShellExecute = true });
                        }
                        catch { }
                    }
                    return;
                }

                dataRoot = ResolveWritableDataRoot(baseDir);

                bool createdNew;
                using (EventWaitHandle wakeEvent = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\ObsidianPrismGlobalWakeEvent", out createdNew))
                {
                    if (!createdNew)
                    {
                        wakeEvent.Set();
                        return;
                    }

                    RunOverlayApp(baseDir, dataRoot, wakeEvent);
                }
            }
            catch (Exception ex)
            {
                ShowFatalDialog(dataRoot, "启动失败", ex);
            }
        }
    }
}

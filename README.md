# Obsidian Prism Desktop, ChatGPT Edition & Browser Extension

> **独立社区衍生项目声明（非官方仓库）**
>
> 本项目是基于开源项目 **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)**（GPL-3.0）的光学与物理桌宠引擎延伸构建的独立开源作品，**不属于原作者官方分支**。
> 原作者致力于 Antigravity 等原生软件生态内的集成与优化；本项目则将该引擎拓展到了 **Windows 11/10 全桌面透明宿主**、**Edge / Chrome 全站网页真毛玻璃扩展** 与 **ChatGPT Desktop 原生光学版（CDP 无侵入注入）**，遵循 **GPL-3.0** 协议开源并完整保留上游版权与署名（详见 [`LICENSE`](./LICENSE) 与 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)）。

---

## ✨ Keynote 宣传片与实机演示

<p align="center">
  <img src="./docs/media/cover-keynote.jpg" alt="Obsidian Prism Desktop Keynote 封面" width="100%" />
</p>

> 🎬 **52.3 秒 1080p Keynote 发布会级宣传片一键复现**（124 BPM 电子配乐 + 无头 Edge WebGL2 逐帧合成）：
> ```powershell
> python .\promo\cinema\make-keynote-bgm.py
> node .\promo\cinema\render-cinema.mjs
> ```
> 成片输出至 `promo/output/obsidian-prism-keynote-1080p.mp4`（已加入 `.gitignore`，同时同步更新 `docs/media/cover-keynote.jpg`）。若需用 OBS 实机录屏剪辑版，可参考 [`docs/PROMO_STORYBOARD.md`](./docs/PROMO_STORYBOARD.md) 并运行 `promo/render-promo.ps1`。

| 桌面图标下置光带 & 隐藏壁纸水波揭幕 | 桌宠遇“保存”按键自动半透点穿（`Alt` 可抓） |
| :---: | :---: |
| ![桌面光带水波揭幕隐藏壁纸](./docs/media/demo-desktop-reveal.gif) | ![桌宠遇按钮自动幽灵穿透](./docs/media/demo-pet-ghost.gif) |

---

## 📦 仓库结构

```text
obsidian-prism-desktop/
├── desktop/                 # Windows 11/10 全桌面透明宿主（C# .NET 4.x + WebView2 + Win32 + UIA）
│   ├── src/                 # Program.cs 宿主、global-overlay 顶层前端与 desktop-backdrop 下置前端
│   ├── vendor/              # Obsidian Prism 核心 7 大物理光学与桌宠渲染引擎
│   ├── assets/              # 纯黑曜石衬底壁纸与托盘图标
│   ├── scripts/             # build.ps1 零重依赖一键编译脚本 & 启动器
│   └── lib/                 # 本地源码编译时存放 WebView2 运行时 DLL 的目录
├── chatgpt-desktop/         # Windows 商店版 ChatGPT Desktop 专用原生 CDP 注入版（零改包本体）
├── browser-extension/       # Chromium MV3 全站真毛玻璃与极光波动扩展（Edge / Chrome 通用）
├── scripts/                 # package-release.ps1 一键打包 GitHub Releases 压缩包
├── promo/                   # 黑曜石片头片尾、BGM 合成器与 FFmpeg 1080p60 宣传片剪辑脚本
├── docs/                    # 演示动图与宣传片分镜指南
├── LICENSE                  # GNU General Public License v3.0
└── THIRD_PARTY_NOTICES.md   # 上游及第三方开源组件详细版权与署名说明
```

---

## 🌟 核心特性

### 1. Windows 全桌面透明引擎（`desktop/`）
- **Win11 24H2 双层桌面图标下置架构**：
  - 自动探测 Windows 11 24H2 `RaisedDesktop`（`Progman` + `WS_EX_NOREDIRECTIONBITMAP`）与传统 `WorkerW` 层级，将桌面光带、水波、隐藏壁纸揭幕与流体波场严格嵌入 `SHELLDLL_DefView`（桌面图标层）下方。
  - **桌面文件图标与文件名 100% 锐利置顶**，点击、框选、拖拽桌面文件零延迟、零遮挡。
- **空白区全穿透 + UIA 按键幽灵避让**：
  - 非控件区域保持 `WS_EX_LAYERED | WS_EX_TRANSPARENT` 全系统鼠标穿透，鼠标悬停在 `Prism DIY` 浮标或液位瓶上瞬时解锁交互。
  - 开启 **「宠物挡住按钮时自动变透明可点穿」** 后，后台 MTA UI Automation 线程沿真实窗口 Z 序探测宠物下方控件——当下方是“保存 / 提交 / 链接 / 输入框”等关键按钮时，宠物自动半透让位并放行点击；按住 `Alt` 键即可强制抓起桌宠。
- **隐藏壁纸水波揭幕 & 鼠标丝绸光带**：
  - 平时保持深邃纯黑或静态桌面（内置一键切换 2560×1600 黑曜石壁纸及原壁纸备份/还原），鼠标滑过拖出连续发光丝带、点击或敲击键盘绽放水波时，隐藏壁纸（支持静态图与动图 GIF）随之浮现并平滑消散。
- **隐私安全的零记录打字小水波**：
  - 仅探测常规键区的按键活跃脉冲与输入法候选框 / Win32 光标位置，**绝不安装全局键盘钩子，不读取也不记录任何按键字符**。
  - 点击微信输入法（WeType）、微软拼音等候选词栏时默认屏蔽点击水波（可在面板随时自选开启）。
- **全应用流光边框 & 300Hz 靠近闪光 & 临时壳层过滤**：
  - 贴合当前真实前台应用四边绘制旋转棱镜边框，弹出系统快捷设置 / 托盘 / 输入法浮层时不覆盖原应用锚点，不会错画边框。
- **智能安全保护**：全屏游戏 / 全屏视频自动隐身；默认自动避让已原生运行 Prism 的 `Antigravity` 和 `ChatGPT Desktop`。

### 2. 浏览器全站真毛玻璃扩展（`browser-extension/`）
- 在任意网站文字背后垫入黑曜石 / 极光 / 自定义壁纸（支持同样平时隐藏、点击水波与光带浮现）与 DOM 级 `backdrop-filter` 真毛玻璃，内置强力黑曜模式、精准网页光标打字波与可配置域名规则。
- **智能协同模式（默认开启）**：检测到与桌面版同时运行时，网页自动避让隐藏桌宠与液位瓶，由桌面全局版统一承接，不重影。

### 3. ChatGPT Desktop 原生光学版（`chatgpt-desktop/`）
- **零修改应用本体**：纯外部 Node.js v22 原生 WebSocket + CDP（`127.0.0.1:9341`）热注入，支持微软商店版 `OpenAI.Codex` / ChatGPT Desktop，安全无残留。
- **一键无黑框启动 & 幽灵自愈**：通过 `launch-silent.vbs` 静默唤起，自动检测“端口存活但桌面无可见窗口”的幽灵后台并干净自愈拉起；关闭 ChatGPT 主窗口 30 秒后守护进程自动退出，不留僵尸后台。
- **右下角托盘常驻与自动接管**：新增 `tray-silent.vbs`（`prism-tray.ps1`）系统托盘守卫，首次启动默认开启开机自启与「未带棱镜自动接管重启」（2.5 秒内检测并接管）；无论是直接从任务栏原版图标/开始菜单打开 ChatGPT，还是关掉重开/自动更新重启，都会自动恢复棱镜（可在托盘右键菜单随时关闭自动接管）。
- **完整 7 大物理光学引擎直驻应用内**：包含 4 只主桌宠 + 3 迷你蟹舞台、GPU 内存/令牌液位瓶、300Hz 输入框流光边、WebGL2 文字水波背景与 `smooth-caret` 丝滑打字光标（与桌面全局版同屏不重影）。
- **模型菜单水晶裂纹推理滑块 & 底部实时遥测状态条**：集成上游 WebGL2 `crystal-prism-core` 写实切割水晶推理等级滑块（1:1 复刻裂纹反光与近场追光并保留原生拖动/键盘切档）；并在输入框底部新增实时遥测栏与毛玻璃详情卡，实读 ChatGPT 5h / 周配额、重置倒计时、模型真实上下文上限环形进度与流式输出 `tok/s` / `TTFT`（均可在 `Prism DIY` → `动效` 页独立开关）。

---

## ⌨️ 全局快捷键

| 快捷键 | 作用域 | 功能说明 |
| :--- | :--- | :--- |
| **`Ctrl + Alt + P`** | Windows 全桌面 | 打开 / 收起四标签中文控制中心 |
| **`Ctrl + Alt + K`** | Windows 全桌面 | 一键暂停 / 恢复全部桌面特效 |
| **`Alt + 鼠标左键`** | 桌面宠物下方有按钮时 | 临时屏蔽幽灵穿透，强制抓取并拖走桌宠 |
| **`Alt + Shift + P`** | 浏览器网页扩展 | 打开 / 收起网页扩展控制台 |

---

## 🚀 安装与使用

### 方式一：直接下载发布包（普通用户推荐）
前往本仓库 **Releases** 页面下载：
- **桌面全局版**：解压 `ObsidianPrismDesktop-win-x64.zip`，双击运行 `ObsidianPrismGlobal.exe`（需要系统已自带 Edge WebView2 运行时，Windows 11 默认内置）。
- **浏览器全站扩展**：解压 `ObsidianPrism-BrowserExtension-mv3.zip`，在 Edge（`edge://extensions`）或 Chrome（`chrome://extensions`）开启「开发人员模式」→「加载解压缩的扩展」并选择解压后的文件夹。

### 方式二：下载 ChatGPT Desktop 原生光学包
- 前往 **Releases** 下载 `ObsidianPrism-ChatGPT-Desktop.zip` 并解压到任意目录。
- **前置依赖**：需已安装**微软商店版 ChatGPT Desktop**（`OpenAI.Codex`）与 **Node.js 22+**（零外部 npm 依赖）。
- **使用方法**：
  - 双击 `scripts\launch-silent.vbs` 即可无黑框一键启动带光学特效的 ChatGPT（同时自动拉起右下角托盘守卫；若要停用注入可运行 `scripts\stop-prism.ps1`）。
  - 也可直接双击 `scripts\tray-silent.vbs` 启动右下角托盘常驻按钮；首次运行默认加入登录开机自启并开启「未带棱镜时自动接管重启」，直接从任务栏/开始菜单打开 ChatGPT 也会自动恢复棱镜（托盘右键菜单可随时关闭）。
  - **Windows 11 常显提示**：新托盘图标默认会收入右下角溢出区 `^`，可按住图标拖到任务栏，或前往 **设置 → 个性化 → 任务栏 → 其他系统托盘图标** 中开启常显。
  - 可运行一次 `powershell -ExecutionPolicy Bypass -File .\scripts\create-desktop-shortcut.ps1` 在桌面生成 **`ChatGPT · Prism.lnk`** 快捷方式（并同步拉起托盘守卫）。

### 方式三：从源码编译与打包（开发者）
1. 准备依赖：按照 [`desktop/lib/README.md`](./desktop/lib/README.md) 说明，将 `Microsoft.Web.WebView2.Core.dll`、`Microsoft.Web.WebView2.WinForms.dll`、`WebView2Loader.dll` 放入 `desktop/lib/`。
2. 编译桌面程序：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\desktop\scripts\build.ps1
   ```
3. （可选）一键生成桌面版、浏览器扩展与 ChatGPT 桌面版三份发布压缩包至 `dist/`：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\package-release.ps1
   ```

---

## 🙏 致谢与开源协议

- 引擎核心（`vendor/`）全部衍生自 **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)** 及其上游生态项目（`0DNANCY/agy-claude-style`、`ATtacK030130/antigrative-dashboard`、`LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`、`yiheng8023/antigravity-chinese`、`wp3171216237/dsh-TUI` 等）。
- 本项目整体遵循 **GNU General Public License v3.0（GPL-3.0）** 发布，任何二次修改与再分发须保持同协议开源并保留 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) 中的完整版权与声明。

# WebView2 本地编译依赖说明

普通用户请直接前往本项目的 **GitHub Releases** 下载已打包好的绿色运行压缩包（内置全部运行时 DLL，解压即用）。

如果你需要**从源码自行编译 `ObsidianPrismGlobal.exe`**，请将以下 3 个文件放入本目录（`desktop/lib/`）：

1. `Microsoft.Web.WebView2.Core.dll`
2. `Microsoft.Web.WebView2.WinForms.dll`
3. `WebView2Loader.dll`（`win-x64` 原生加载器）

### 获取方式

1. 打开 NuGet 官方包页：[Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2) 并点击右侧 **Download package** 下载 `.nupkg` 文件（本质是 ZIP 压缩包）。
2. 解压后：
   - 从 `lib/net45/`（或 `lib/net462/`）拷出 `Microsoft.Web.WebView2.Core.dll` 与 `Microsoft.Web.WebView2.WinForms.dll`；
   - 从 `runtimes/win-x64/native/` 拷出 `WebView2Loader.dll`；
   - 一起放进 `desktop/lib/`。
3. 在仓库根目录运行：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\desktop\scripts\build.ps1
   ```
   （编译出的 `ObsidianPrismGlobal.exe` 在运行前同样需要与上述 3 个 DLL 处于同一目录。）

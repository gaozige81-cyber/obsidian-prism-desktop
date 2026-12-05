<#
.SYNOPSIS
    编译 Obsidian Prism Desktop 全桌面透明动效宿主 ObsidianPrismGlobal.exe
.DESCRIPTION
    自动按顺序从 desktop\lib\、desktop\ 以及相邻开发目录（obsidian-prism-global）探测 WebView2 运行时封装库；
    若未找到所需 DLL，则输出清晰的 NuGet 获取引导提示。
#>
param(
    # 可选：手动指定包含 WebView2 WinForms DLL 的目录
    [string]$WebView2Dir = ""
)

$ErrorActionPreference = "Stop"

$DesktopRoot = Split-Path $PSScriptRoot -Parent
$RepoRoot = Split-Path $DesktopRoot -Parent
$CscExe = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $CscExe)) {
    throw "未找到 64 位 C# 编译器 csc.exe: $CscExe"
}

# 按优先级搜索 WebView2 Core / WinForms 引用目录
$candidates = @()
if (-not [string]::IsNullOrWhiteSpace($WebView2Dir)) {
    $candidates += $WebView2Dir
}
$candidates += @(
    (Join-Path $DesktopRoot "lib"),
    $DesktopRoot,
    (Join-Path (Split-Path $RepoRoot -Parent) "obsidian-prism-global")
)

$ResolvedLibDir = $null
foreach ($dir in $candidates) {
    if ([string]::IsNullOrWhiteSpace($dir) -or -not (Test-Path $dir)) { continue }
    $c = Join-Path $dir "Microsoft.Web.WebView2.Core.dll"
    $w = Join-Path $dir "Microsoft.Web.WebView2.WinForms.dll"
    if ((Test-Path $c) -and (Test-Path $w)) {
        $ResolvedLibDir = $dir
        break
    }
}

if (-not $ResolvedLibDir) {
    throw @"
未找到 Microsoft.Web.WebView2.Core.dll 与 Microsoft.Web.WebView2.WinForms.dll！
请按以下任一方式准备好依赖后再编译：
1. 访问 https://www.nuget.org/packages/Microsoft.Web.WebView2 下载并解压 nupkg，
   将 lib\net45\ 或 lib\net462\ 下的以下 3 个文件拷贝到 $DesktopRoot\lib\ ：
   - Microsoft.Web.WebView2.Core.dll
   - Microsoft.Web.WebView2.WinForms.dll
   - WebView2Loader.dll（位于 runtimes\win-x64\native\）
2. 或通过参数传入路径：.\desktop\scripts\build.ps1 -WebView2Dir "<你的DLL目录>"
"@
}

$IconPath = Join-Path $DesktopRoot "assets\prism.ico"
$OutExe = Join-Path $DesktopRoot "ObsidianPrismGlobal.exe"
$CoreDll = Join-Path $ResolvedLibDir "Microsoft.Web.WebView2.Core.dll"
$WinFormsDll = Join-Path $ResolvedLibDir "Microsoft.Web.WebView2.WinForms.dll"
$SrcFile = Join-Path $DesktopRoot "src\Program.cs"

# 严格保留 WPF UI Automation 三个系统程序集，用于检测宠物下方原生应用按键并实现幽灵穿透
$argsList = @(
    "/nologo",
    "/codepage:65001",
    "/utf8output",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    "/out:`"$OutExe`"",
    "/reference:System.dll",
    "/reference:System.Drawing.dll",
    "/reference:System.Windows.Forms.dll",
    "/reference:System.Web.Extensions.dll",
    "/reference:`"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF\UIAutomationClient.dll`"",
    "/reference:`"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF\UIAutomationTypes.dll`"",
    "/reference:`"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF\WindowsBase.dll`"",
    "/reference:`"$CoreDll`"",
    "/reference:`"$WinFormsDll`""
)

if (Test-Path $IconPath) {
    $argsList += "/win32icon:`"$IconPath`""
}
$argsList += "`"$SrcFile`""

& $CscExe @argsList
if ($LASTEXITCODE -ne 0) {
    throw "csc.exe 编译失败，退出码: $LASTEXITCODE"
}

Write-Host "BUILD_OK: $OutExe (WebView2Dir=$ResolvedLibDir)"

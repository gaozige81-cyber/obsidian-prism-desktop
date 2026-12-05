<#
.SYNOPSIS
    一键构建并打包 GitHub Releases 所需的桌面绿色包与浏览器扩展包
.DESCRIPTION
    1. 自动解析 WebView2 DLL 目录（优先 desktop\lib，回退至同级开发目录 obsidian-prism-global）；
    2. 调用 desktop\scripts\build.ps1 生成最新 x64 可执行文件；
    3. 输出三部分标准发布包至 dist\ 目录：
       - ObsidianPrismDesktop-win-x64.zip（免安装绿色运行包）
       - ObsidianPrism-BrowserExtension-mv3.zip（Edge / Chrome 扩展压缩包）
       - ObsidianPrism-ChatGPT-Desktop.zip（Windows ChatGPT Desktop 原生光学包）
#>
param(
    [string]$WebView2Dir = ""
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path $PSScriptRoot -Parent
$DesktopRoot = Join-Path $RepoRoot "desktop"
$ExtRoot = Join-Path $RepoRoot "browser-extension"
$ChatGptRoot = Join-Path $RepoRoot "chatgpt-desktop"
$DistDir = Join-Path $RepoRoot "dist"
$BuildScript = Join-Path $DesktopRoot "scripts\build.ps1"

# 1. 查找 WebView2 3 个核心运行时 DLL（Core / WinForms / native WebView2Loader）
$candidates = @()
if (-not [string]::IsNullOrWhiteSpace($WebView2Dir)) {
    $candidates += $WebView2Dir
}
$candidates += @(
    (Join-Path $DesktopRoot "lib"),
    $DesktopRoot,
    (Join-Path (Split-Path $RepoRoot -Parent) "obsidian-prism-global")
)

$ResolvedDllDir = $null
foreach ($dir in $candidates) {
    if ([string]::IsNullOrWhiteSpace($dir) -or -not (Test-Path $dir)) { continue }
    $f1 = Join-Path $dir "Microsoft.Web.WebView2.Core.dll"
    $f2 = Join-Path $dir "Microsoft.Web.WebView2.WinForms.dll"
    $f3 = Join-Path $dir "WebView2Loader.dll"
    if ((Test-Path $f1) -and (Test-Path $f2) -and (Test-Path $f3)) {
        $ResolvedDllDir = $dir
        break
    }
}

if (-not $ResolvedDllDir) {
    throw "未找到完整的 WebView2 运行时 DLL（需含 Core/WinForms/WebView2Loader），请放入 desktop\lib\ 或传入 -WebView2Dir"
}

Write-Host "使用 WebView2 依赖目录: $ResolvedDllDir"
& powershell -ExecutionPolicy Bypass -File $BuildScript -WebView2Dir $ResolvedDllDir
if ($LASTEXITCODE -ne 0) {
    throw "桌面宿主编译失败，退出码: $LASTEXITCODE"
}

$BuiltExe = Join-Path $DesktopRoot "ObsidianPrismGlobal.exe"
if (-not (Test-Path $BuiltExe)) {
    throw "未找到编译产物: $BuiltExe"
}

# 2. 清理并重建 dist 发布目录与临时暂存区
New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
$DesktopZip = Join-Path $DistDir "ObsidianPrismDesktop-win-x64.zip"
$ExtZip = Join-Path $DistDir "ObsidianPrism-BrowserExtension-mv3.zip"
$ChatGptZip = Join-Path $DistDir "ObsidianPrism-ChatGPT-Desktop.zip"
Remove-Item $DesktopZip, $ExtZip, $ChatGptZip -Force -ErrorAction SilentlyContinue

$StageDesktop = Join-Path $DistDir "_stage_desktop"
$StageExt = Join-Path $DistDir "_stage_ext"
$StageChatGpt = Join-Path $DistDir "_stage_chatgpt"
Remove-Item $StageDesktop, $StageExt, $StageChatGpt -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $StageDesktop, $StageExt, $StageChatGpt | Out-Null

try {
    # 组装桌面端绿色整合包（严禁包含任何 state/ 或 userdata/ 个人数据）
    Copy-Item $BuiltExe $StageDesktop -Force
    $AppConfigPath = Join-Path $DesktopRoot "ObsidianPrismGlobal.exe.config"
    if (Test-Path $AppConfigPath) {
        Copy-Item $AppConfigPath $StageDesktop -Force
    }
    $LaunchBatPath = Join-Path $DesktopRoot "Launch-ObsidianPrism.bat"
    if (Test-Path $LaunchBatPath) {
        Copy-Item $LaunchBatPath $StageDesktop -Force
    }
    Copy-Item (Join-Path $DesktopRoot "Microsoft.Web.WebView2.Core.dll") $StageDesktop -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path (Join-Path $StageDesktop "Microsoft.Web.WebView2.Core.dll"))) {
        Copy-Item (Join-Path $ResolvedDllDir "Microsoft.Web.WebView2.Core.dll") $StageDesktop -Force
    }
    Copy-Item (Join-Path $ResolvedDllDir "Microsoft.Web.WebView2.WinForms.dll") $StageDesktop -Force
    Copy-Item (Join-Path $ResolvedDllDir "WebView2Loader.dll") $StageDesktop -Force

    # 仅打包运行时需要的透明叠层前端页面与脚本，不把 C# 源码打入分发包以瘦身
    $StageDesktopSrc = Join-Path $StageDesktop "src"
    New-Item -ItemType Directory -Force -Path $StageDesktopSrc | Out-Null
    foreach ($rf in @("desktop-backdrop.html", "desktop-backdrop.js", "global-overlay.html", "global-client.js")) {
        $srcFile = Join-Path $DesktopRoot "src\$rf"
        if (Test-Path $srcFile) {
            Copy-Item $srcFile $StageDesktopSrc -Force
        }
    }
    Copy-Item (Join-Path $DesktopRoot "vendor") (Join-Path $StageDesktop "vendor") -Recurse -Force
    Copy-Item (Join-Path $DesktopRoot "assets") (Join-Path $StageDesktop "assets") -Recurse -Force
    New-Item -ItemType Directory -Force -Path (Join-Path $StageDesktop "scripts") | Out-Null
    Copy-Item (Join-Path $DesktopRoot "scripts\launch-global-prism.ps1") (Join-Path $StageDesktop "scripts\") -Force

    Copy-Item (Join-Path $RepoRoot "LICENSE") $StageDesktop -Force
    Copy-Item (Join-Path $RepoRoot "THIRD_PARTY_NOTICES.md") $StageDesktop -Force
    if (Test-Path (Join-Path $RepoRoot "README.md")) {
        Copy-Item (Join-Path $RepoRoot "README.md") $StageDesktop -Force
    }

    # 组装浏览器扩展标准 MV3 包
    Copy-Item "$ExtRoot\*" $StageExt -Recurse -Force
    Copy-Item (Join-Path $RepoRoot "LICENSE") $StageExt -Force
    Copy-Item (Join-Path $RepoRoot "THIRD_PARTY_NOTICES.md") $StageExt -Force

    # 组装 ChatGPT Desktop 原生光学发布包（严禁包含 state/ 运行时目录）
    if (-not (Test-Path $ChatGptRoot)) {
        throw "未找到 ChatGPT Desktop 模块目录: $ChatGptRoot"
    }
    Copy-Item (Join-Path $ChatGptRoot "package.json") $StageChatGpt -Force
    Copy-Item (Join-Path $ChatGptRoot "src") (Join-Path $StageChatGpt "src") -Recurse -Force
    Copy-Item (Join-Path $ChatGptRoot "vendor") (Join-Path $StageChatGpt "vendor") -Recurse -Force
    Copy-Item (Join-Path $ChatGptRoot "scripts") (Join-Path $StageChatGpt "scripts") -Recurse -Force
    Copy-Item (Join-Path $ChatGptRoot "assets") (Join-Path $StageChatGpt "assets") -Recurse -Force
    Copy-Item (Join-Path $RepoRoot "LICENSE") $StageChatGpt -Force
    Copy-Item (Join-Path $RepoRoot "THIRD_PARTY_NOTICES.md") $StageChatGpt -Force
    if (Test-Path (Join-Path $RepoRoot "README.md")) {
        Copy-Item (Join-Path $RepoRoot "README.md") $StageChatGpt -Force
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($StageDesktop, $DesktopZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
    [System.IO.Compression.ZipFile]::CreateFromDirectory($StageExt, $ExtZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
    [System.IO.Compression.ZipFile]::CreateFromDirectory($StageChatGpt, $ChatGptZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

    Write-Host "PACKAGE_OK: $DesktopZip"
    Write-Host "PACKAGE_OK: $ExtZip"
    Write-Host "PACKAGE_OK: $ChatGptZip"
}
finally {
    Remove-Item $StageDesktop, $StageExt, $StageChatGpt -Recurse -Force -ErrorAction SilentlyContinue
}

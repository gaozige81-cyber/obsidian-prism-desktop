<#
.SYNOPSIS
    一键在桌面创建「ChatGPT · Prism.lnk」无黑框启动快捷方式
.DESCRIPTION
    快捷方式通过 wscript.exe //B 静默调用 scripts\launch-silent.vbs，自动带调试端口拉起微软商店版
    ChatGPT Desktop 并注入 Obsidian Prism 七大光学与桌宠引擎；图标优先选用 ChatGPT 原生图标。
#>
$ErrorActionPreference = "Stop"

$ScriptsDir = $PSScriptRoot
$ProjectRoot = Split-Path $ScriptsDir -Parent
$RepoRoot = Split-Path $ProjectRoot -Parent
$VbsPath = Join-Path $ScriptsDir "launch-silent.vbs"

if (-not (Test-Path $VbsPath)) {
    throw "未找到静默启动脚本: $VbsPath"
}

# 优先读取微软商店版 ChatGPT 可执行文件自带图标；若未安装则回退仓库中的棱镜图标或 wscript 默认图标
$IconLocation = "$env:SystemRoot\System32\wscript.exe,0"
$pkg = Get-AppxPackage -Name "OpenAI.Codex" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $pkg) {
    $pkg = Get-AppxPackage -Name "*ChatGPT*" -ErrorAction SilentlyContinue | Select-Object -First 1
}
if ($pkg -and $pkg.InstallLocation -and (Test-Path $pkg.InstallLocation)) {
    $exeHit = Get-ChildItem -Path $pkg.InstallLocation -Filter "ChatGPT.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($exeHit) {
        $IconLocation = "$($exeHit.FullName),0"
    }
}
$RepoPrismIco = Join-Path $RepoRoot "desktop\assets\prism.ico"
if ($IconLocation -like "*wscript.exe*" -and (Test-Path $RepoPrismIco)) {
    $IconLocation = "$RepoPrismIco,0"
}

$DesktopDir = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $DesktopDir "ChatGPT · Prism.lnk"

$wshShell = New-Object -ComObject WScript.Shell
$shortcut = $wshShell.CreateShortcut($ShortcutPath)
$shortcut.TargetPath = "$env:SystemRoot\System32\wscript.exe"
$shortcut.Arguments = "//B `"$VbsPath`""
$shortcut.WorkingDirectory = $ProjectRoot
$shortcut.IconLocation = $IconLocation
$shortcut.Description = "启动 ChatGPT Desktop（Obsidian Prism 光学特效注入版）"
$shortcut.Save()

Write-Host "SHORTCUT_CREATED: $ShortcutPath"

# 顺带检查并拉起右下角系统托盘常驻守卫，避免后续关闭或自动更新后找不到入口
$TrayVbs = Join-Path $ScriptsDir "tray-silent.vbs"
if (Test-Path $TrayVbs) {
    try {
        $trayRunning = @(
            Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
                Where-Object { $_.CommandLine -match 'prism-tray\.ps1' }
        )
        if ($trayRunning.Count -eq 0) {
            Start-Process -FilePath (Join-Path $env:SystemRoot "System32\wscript.exe") -ArgumentList @("//B", "`"$TrayVbs`"") | Out-Null
            Write-Host "TRAY_STARTED"
        }
    } catch {
        # 托盘拉起失败不影响快捷方式创建结果
    }
}

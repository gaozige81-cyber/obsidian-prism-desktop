<#
.SYNOPSIS
    安全启动 Obsidian Prism Global（若已在运行则唤醒设置面板，否则启动主程序）
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path $PSScriptRoot -Parent
$ExePath = Join-Path $ProjectRoot "ObsidianPrismGlobal.exe"

if (-not (Test-Path $ExePath)) {
    throw "未找到主程序: $ExePath，请先运行 scripts\build.ps1"
}

Start-Process -FilePath $ExePath -WorkingDirectory $ProjectRoot

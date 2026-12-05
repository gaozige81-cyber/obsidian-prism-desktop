<#
.SYNOPSIS
    安全启动 Obsidian Prism Global（自动解除下载压缩包锁定；若已在运行则唤醒设置面板）
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path $PSScriptRoot -Parent
$ExePath = Join-Path $ProjectRoot "ObsidianPrismGlobal.exe"

if (-not (Test-Path $ExePath)) {
    throw "未找到主程序: $ExePath，请先确认已完整解压压缩包或运行 scripts\build.ps1"
}

# 静默清除因浏览器下载压缩包而附加的 Windows 安全标记（Zone.Identifier），防止新电脑加载 DLL 失败
Get-ChildItem -Path $ProjectRoot -Recurse -File -ErrorAction SilentlyContinue | ForEach-Object {
    Unblock-File -LiteralPath $_.FullName -ErrorAction SilentlyContinue
}

Start-Process -FilePath $ExePath -WorkingDirectory $ProjectRoot

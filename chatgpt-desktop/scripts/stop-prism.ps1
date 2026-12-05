<#
.SYNOPSIS
    一键停止 Obsidian Prism for ChatGPT Desktop 守护进程，支持任意解压目录路径匹配
#>
$ErrorActionPreference = "SilentlyContinue"
$ProjectRoot = Split-Path $PSScriptRoot -Parent
$PidFile = Join-Path $ProjectRoot "state\.daemon.pid"
$DaemonScript = Join-Path $ProjectRoot "src\daemon.mjs"
$DaemonRegex = [regex]::Escape($DaemonScript)

if (Test-Path $PidFile) {
    $pidVal = 0
    if ([int]::TryParse((Get-Content $PidFile -Raw).Trim(), [ref]$pidVal)) {
        Stop-Process -Id $pidVal -Force
    }
    Remove-Item $PidFile -Force
}

# 精确匹配当前目录的 daemon.mjs，或兼容旧目录/仓库子目录名称，避免误杀其他 Node 任务
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -match $DaemonRegex -or $_.CommandLine -match 'obsidian-prism-chatgpt|chatgpt-desktop' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

Write-Host "Obsidian Prism ChatGPT daemon stopped."

<#
.SYNOPSIS
    Obsidian Prism for ChatGPT Desktop 右下角系统托盘常驻守卫
.DESCRIPTION
    1. 以单实例 Mutex 常驻屏幕右下角系统托盘，随时提供一键「用棱镜启动 / 唤醒 ChatGPT」入口。
    2. 每 2.5 秒检测一次 ChatGPT Desktop 进程及 127.0.0.1:9341 调试端口：
       - 若检测到 ChatGPT 在运行但未带棱镜（如从任务栏/开始菜单启动或自动更新后自行重启），
         默认自动接管并用棱镜重启（可在托盘右键菜单随时关闭，改回仅弹窗提醒模式）。
    3. 首次运行自动注册登录开机自启（可在右键菜单随时开关），状态持久化在 state\tray-settings.json。
#>
$ErrorActionPreference = "Stop"

# 若被意外在 MTA 线程启动，PowerShell WinForms 托盘消息循环与部分壳层调用需要 STA 环境
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

# ==============================================================================
# 基础路径与日志工具（优先初始化，用于桌面安全防呆检查）
# ==============================================================================
$script:ScriptsDir = $PSScriptRoot
$script:ProjectRoot = Split-Path $script:ScriptsDir -Parent
$script:StateDir = Join-Path $script:ProjectRoot "state"
$script:SettingsFile = Join-Path $script:StateDir "tray-settings.json"
$script:LogFile = Join-Path $script:StateDir "tray.log"
$script:LauncherScript = Join-Path $script:ScriptsDir "launch-chatgpt-prism.ps1"
$script:StopScript = Join-Path $script:ScriptsDir "stop-prism.ps1"
$script:TrayVbs = Join-Path $script:ScriptsDir "tray-silent.vbs"
$script:RunRegPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
$script:RunRegName = "ObsidianPrismChatGptTray"
$script:CdpPort = 9341

New-Item -ItemType Directory -Path $script:StateDir -Force | Out-Null

function Write-TrayLog {
    <#
    .SYNOPSIS
        写入托盘守卫运行日志，并在体积超过 512KB 时自动截断保留最近内容
    #>
    param([string]$Message)
    try {
        if ((Test-Path $script:LogFile) -and ((Get-Item $script:LogFile).Length -gt 524288)) {
            $oldLines = Get-Content -Path $script:LogFile -Tail 400 -Encoding UTF8 -ErrorAction SilentlyContinue
            if ($oldLines) {
                Set-Content -Path $script:LogFile -Value $oldLines -Encoding UTF8 -ErrorAction SilentlyContinue
            }
        }
        $line = "[{0}] {1}" -f (Get-Date -Format "o"), $Message
        Add-Content -Path $script:LogFile -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
    } catch {
        # 忽略日志写入异常，避免影响托盘主循环
    }
}

function Get-CurrentWin32DesktopName {
    <#
    .SYNOPSIS
        获取当前线程所属 Win32 桌面名称；非 Default 交互桌面（如隔离 exebox）禁止启动托盘
    #>
    try {
        if (-not ("OpPrismTrayDesktopGuard" -as [type])) {
            Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class OpPrismTrayDesktopGuard {
    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern IntPtr GetThreadDesktop(uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern bool GetUserObjectInformation(IntPtr hObj, int nIndex, byte[] pvInfo, int nLength, out int lpnLengthNeeded);

    // UOI_NAME = 2：返回当前线程所属 Win32 桌面名（正常交互桌面为 "Default"）
    public static string GetCurrentDesktopName() {
        IntPtr hDesk = GetThreadDesktop(GetCurrentThreadId());
        if (hDesk == IntPtr.Zero) return "";
        byte[] buf = new byte[512];
        int need = 0;
        if (GetUserObjectInformation(hDesk, 2, buf, buf.Length, out need) && need >= 2) {
            return Encoding.Unicode.GetString(buf, 0, need - 2).TrimEnd('\0');
        }
        return "";
    }
}
'@
        }
        return [OpPrismTrayDesktopGuard]::GetCurrentDesktopName()
    } catch {
        return ""
    }
}

# 安全防呆：若当前处于非默认交互桌面（例如隔离虚拟桌面 exebox-*），立即拒绝启动，
# 防止托盘把用户的 ChatGPT 重启进不可见桌面导致“点不开”假死。
$script:CurrentDesktopName = Get-CurrentWin32DesktopName
if (-not [string]::IsNullOrWhiteSpace($script:CurrentDesktopName) -and -not $script:CurrentDesktopName.Equals("Default", [System.StringComparison]::OrdinalIgnoreCase)) {
    Write-TrayLog "当前处于非默认交互桌面 ($($script:CurrentDesktopName))，拒绝启动托盘守卫以避免将 ChatGPT 重启到不可见桌面"
    exit 0
}

# ==============================================================================
# 单实例互斥锁：防止托盘重复启动多个图标
# ==============================================================================
$script:MutexCreated = $false
$script:Mutex = New-Object System.Threading.Mutex($true, "Local\ObsidianPrismChatGptTray", [ref]$script:MutexCreated)
if (-not $script:MutexCreated) {
    if ($script:Mutex) { $script:Mutex.Dispose() }
    exit 0
}

$script:Settings = [ordered]@{
    # 默认开启自动接管：从任务栏原版图标或自动更新重启时无需手动点通知即可自动恢复棱镜
    autoTakeover         = $true
    autostartInitialized = $false
}
$script:HandledUnprismKey = $null
$script:LastLaunchAt = [DateTime]::MinValue
$script:BalloonAction = "none"
$script:NotifyIcon = $null
$script:ContextMenu = $null
$script:MenuAutoTakeover = $null
$script:MenuAutostart = $null
$script:PollTimer = $null
$script:CustomIcon = $null
$script:BoldFont = $null
$script:LastStatusLabel = ""

function Load-TraySettings {
    <#
    .SYNOPSIS
        从 state\tray-settings.json 读取用户偏好配置
    #>
    if (-not (Test-Path $script:SettingsFile)) { return }
    try {
        $raw = Get-Content -Path $script:SettingsFile -Raw -Encoding UTF8 -ErrorAction Stop
        if ([string]::IsNullOrWhiteSpace($raw)) { return }
        $parsed = $raw | ConvertFrom-Json -ErrorAction Stop
        if ($null -ne $parsed.autoTakeover) {
            $script:Settings.autoTakeover = [bool]$parsed.autoTakeover
        }
        if ($null -ne $parsed.autostartInitialized) {
            $script:Settings.autostartInitialized = [bool]$parsed.autostartInitialized
        }
    } catch {
        Write-TrayLog "读取配置失败，已回退默认值: $($_.Exception.Message)"
    }
}

function Save-TraySettings {
    <#
    .SYNOPSIS
        将托盘配置持久化到 state\tray-settings.json
    #>
    try {
        $json = $script:Settings | ConvertTo-Json -Depth 3
        [System.IO.File]::WriteAllText($script:SettingsFile, $json, [System.Text.UTF8Encoding]::new($false))
    } catch {
        Write-TrayLog "保存配置失败: $($_.Exception.Message)"
    }
}

function Get-AutostartEnabled {
    <#
    .SYNOPSIS
        检查当前用户注册表 Run 键是否已启用托盘开机自启
    #>
    try {
        if (-not (Test-Path $script:RunRegPath)) { return $false }
        $prop = Get-ItemProperty -Path $script:RunRegPath -Name $script:RunRegName -ErrorAction SilentlyContinue
        if ($null -eq $prop) { return $false }
        $val = [string]$prop.$($script:RunRegName)
        return (-not [string]::IsNullOrWhiteSpace($val))
    } catch {
        return $false
    }
}

function Set-AutostartEnabled {
    <#
    .SYNOPSIS
        写入或删除 HKCU Run 开机自启注册表项，指向无黑框的 tray-silent.vbs
    #>
    param([bool]$Enabled)
    try {
        if ($Enabled) {
            if (-not (Test-Path $script:RunRegPath)) {
                New-Item -Path $script:RunRegPath -Force | Out-Null
            }
            $wscriptPath = Join-Path $env:SystemRoot "System32\wscript.exe"
            $cmd = "`"$wscriptPath`" //B `"$($script:TrayVbs)`""
            Set-ItemProperty -Path $script:RunRegPath -Name $script:RunRegName -Value $cmd -Type String -Force
            Write-TrayLog "已开启开机自动常驻托盘: $cmd"
        } else {
            if (Test-Path $script:RunRegPath) {
                Remove-ItemProperty -Path $script:RunRegPath -Name $script:RunRegName -ErrorAction SilentlyContinue
            }
            Write-TrayLog "已关闭开机自动常驻托盘"
        }
    } catch {
        Write-TrayLog "更新开机自启设置失败: $($_.Exception.Message)"
    }
}

function Resolve-TrayIcon {
    <#
    .SYNOPSIS
        按优先顺序加载托盘图标，缺失时安全回退至系统默认图标
    #>
    $repoRoot = Split-Path $script:ProjectRoot -Parent
    $candidates = @(
        (Join-Path $script:ProjectRoot "assets\prism.ico"),
        (Join-Path $repoRoot "desktop\assets\prism.ico")
    )
    foreach ($icoPath in $candidates) {
        if (Test-Path $icoPath) {
            try {
                $script:CustomIcon = New-Object System.Drawing.Icon($icoPath)
                return $script:CustomIcon
            } catch {
                Write-TrayLog "加载图标失败 ($icoPath): $($_.Exception.Message)"
            }
        }
    }
    return [System.Drawing.SystemIcons]::Application
}

function Set-TrayStatusText {
    <#
    .SYNOPSIS
        安全设置 NotifyIcon.Text，确保严格不超过 WinForms 63 字符上限
    #>
    param([string]$Text)
    if ($null -eq $script:NotifyIcon) { return }
    if ($Text.Length -gt 63) {
        $Text = $Text.Substring(0, 63)
    }
    if ($script:NotifyIcon.Text -ne $Text) {
        $script:NotifyIcon.Text = $Text
    }
}

function Show-TrayBalloon {
    <#
    .SYNOPSIS
        弹出右下角系统通知气泡，并记录点击后的预期动作
    #>
    param(
        [string]$Title,
        [string]$Message,
        [System.Windows.Forms.ToolTipIcon]$Icon = [System.Windows.Forms.ToolTipIcon]::Info,
        [string]$Action = "none",
        [int]$TimeoutMs = 6000
    )
    if ($null -eq $script:NotifyIcon) { return }
    $script:BalloonAction = $Action
    try {
        $script:NotifyIcon.ShowBalloonTip($TimeoutMs, $Title, $Message, $Icon)
    } catch {
        Write-TrayLog "弹出通知失败: $($_.Exception.Message)"
    }
}

function Test-CdpTcpAlive {
    <#
    .SYNOPSIS
        以 300ms 超时轻量探测 127.0.0.1:9341 调试端口是否正在监听
    #>
    $client = $null
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $task = $client.ConnectAsync("127.0.0.1", $script:CdpPort)
        if ($task.Wait(300) -and $client.Connected) {
            return $true
        }
    } catch {
        # 端口拒绝或未就绪均按未连接处理，避免抛出 AggregateException
    } finally {
        if ($null -ne $client) {
            try { $client.Dispose() } catch {}
        }
    }
    return $false
}

function Invoke-PrismLaunch {
    <#
    .SYNOPSIS
        非阻塞调用 launch-chatgpt-prism.ps1 -NoTray，带 5 秒防抖防止连点重入
    #>
    param([string]$Reason = "手动触发")

    $now = Get-Date
    if (($now - $script:LastLaunchAt).TotalSeconds -lt 5) {
        Write-TrayLog "5 秒防抖内忽略重复启动请求（来源: $Reason）"
        return
    }
    $script:LastLaunchAt = $now

    if (-not (Test-Path $script:LauncherScript)) {
        Write-TrayLog "未找到启动脚本: $($script:LauncherScript)"
        Show-TrayBalloon -Title "ChatGPT · Prism" -Message "未找到启动脚本 launch-chatgpt-prism.ps1，请检查文件完整性。" -Icon ([System.Windows.Forms.ToolTipIcon]::Error)
        return
    }

    try {
        Write-TrayLog "触发用棱镜启动 / 唤醒 ChatGPT（来源: $Reason）"
        Start-Process -FilePath "powershell.exe" -WindowStyle Hidden -ArgumentList @(
            "-NoProfile",
            "-NonInteractive",
            "-STA",
            "-ExecutionPolicy", "Bypass",
            "-File", "`"$($script:LauncherScript)`"",
            "-NoTray"
        ) | Out-Null
    } catch {
        Write-TrayLog "拉起启动脚本失败: $($_.Exception.Message)"
    }
}

function Invoke-StopPrism {
    <#
    .SYNOPSIS
        隐藏窗口执行 stop-prism.ps1，停止 CDP 注入守护进程（保留托盘守卫本身）
    #>
    if (-not (Test-Path $script:StopScript)) {
        Write-TrayLog "未找到停止脚本: $($script:StopScript)"
        return
    }
    try {
        Write-TrayLog "用户通过托盘停止棱镜注入"
        Start-Process -FilePath "powershell.exe" -WindowStyle Hidden -ArgumentList @(
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy", "Bypass",
            "-File", "`"$($script:StopScript)`""
        ) | Out-Null
        Show-TrayBalloon -Title "ChatGPT · Prism" -Message "已停止棱镜注入守护进程。需要恢复时点击托盘图标即可。" -Icon ([System.Windows.Forms.ToolTipIcon]::Info)
    } catch {
        Write-TrayLog "执行 stop-prism.ps1 失败: $($_.Exception.Message)"
    }
}

function Update-PrismTrayStatus {
    <#
    .SYNOPSIS
        定期轮询 ChatGPT 进程与 9341 调试端口，维护托盘状态并单次响应未带棱镜的会话
    #>
    try {
        $procs = @(Get-Process -Name "ChatGPT" -ErrorAction SilentlyContinue)
        if ($procs.Count -eq 0) {
            if ($script:LastStatusLabel -ne "idle") {
                $script:LastStatusLabel = "idle"
                Write-TrayLog "状态变化：ChatGPT 未运行"
            }
            $script:HandledUnprismKey = $null
            Set-TrayStatusText "ChatGPT · Prism：未运行（点击启动）"
            return
        }

        if (Test-CdpTcpAlive) {
            if ($script:LastStatusLabel -ne "injected") {
                $script:LastStatusLabel = "injected"
                Write-TrayLog "状态变化：ChatGPT 已注入棱镜 (9341 就绪)"
            }
            $script:HandledUnprismKey = $null
            Set-TrayStatusText "ChatGPT · Prism：已注入"
            return
        }

        # 仅在有 ChatGPT 进程但 9341 未就绪时，再查命令行二次确认，避免启动初期误报
        $cimProcs = @(Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'" -ErrorAction SilentlyContinue)
        if ($cimProcs.Count -eq 0) { return }

        foreach ($cp in $cimProcs) {
            if ($cp.CommandLine -match "--remote-debugging-port=$($script:CdpPort)") {
                Set-TrayStatusText "ChatGPT · Prism：正在启动注入..."
                return
            }
        }

        # 确认属于未带棱镜启动：计算根主进程 PID 集合作为会话唯一 Key，确保单次会话只处理一次
        if ($script:LastStatusLabel -ne "unprism") {
            $script:LastStatusLabel = "unprism"
            Write-TrayLog "检测到 ChatGPT 正在运行但未带棱镜调试端口"
        }
        Set-TrayStatusText "ChatGPT · Prism：未带棱镜（点击重启接管）"

        $allPids = @($cimProcs | ForEach-Object { [uint32]$_.ProcessId })
        $rootPids = @(
            $cimProcs |
                Where-Object { $allPids -notcontains ([uint32]$_.ParentProcessId) } |
                ForEach-Object { [uint32]$_.ProcessId } |
                Sort-Object
        )
        if ($rootPids.Count -eq 0) {
            $minPid = ($allPids | Measure-Object -Minimum).Minimum
            $sessionKey = [string]$minPid
        } else {
            $sessionKey = ($rootPids -join ",")
        }

        if ($script:HandledUnprismKey -eq $sessionKey) {
            return
        }
        $script:HandledUnprismKey = $sessionKey

        if ($script:Settings.autoTakeover) {
            Write-TrayLog "未带棱镜会话 (Key=$sessionKey)：已开启自动接管，准备用棱镜重启"
            Show-TrayBalloon -Title "ChatGPT · Prism" -Message "已自动用棱镜重启 ChatGPT" -Icon ([System.Windows.Forms.ToolTipIcon]::Info) -Action "none"
            Invoke-PrismLaunch "自动接管未带棱镜会话 ($sessionKey)"
        } else {
            Write-TrayLog "未带棱镜会话 (Key=$sessionKey)：已弹出通知提示用户点击重启"
            Show-TrayBalloon -Title "ChatGPT · Prism" -Message "ChatGPT 未带棱镜启动（可能是自动更新重启），点击此通知用棱镜重启" -Icon ([System.Windows.Forms.ToolTipIcon]::Warning) -Action "launch"
        }
    } catch {
        Write-TrayLog "状态轮询异常: $($_.Exception.Message)"
    }
}

try {
    Load-TraySettings
    Write-TrayLog "托盘守卫启动 PID=$PID 目录=$($script:ProjectRoot)"

    # 首次运行默认开启开机自启，确保关闭或重启后右下角始终留有入口
    $isFirstRun = -not $script:Settings.autostartInitialized
    if ($isFirstRun) {
        Set-AutostartEnabled $true
        $script:Settings.autostartInitialized = $true
        Save-TraySettings
    }

    # 构建右键菜单
    $script:ContextMenu = New-Object System.Windows.Forms.ContextMenuStrip

    $menuLaunch = New-Object System.Windows.Forms.ToolStripMenuItem("用棱镜启动 / 唤醒 ChatGPT")
    $script:BoldFont = New-Object System.Drawing.Font($menuLaunch.Font, [System.Drawing.FontStyle]::Bold)
    $menuLaunch.Font = $script:BoldFont
    $menuLaunch.Add_Click({
        Invoke-PrismLaunch "右键菜单"
    })
    [void]$script:ContextMenu.Items.Add($menuLaunch)

    $script:MenuAutoTakeover = New-Object System.Windows.Forms.ToolStripMenuItem("检测到未带棱镜启动时自动接管重启")
    $script:MenuAutoTakeover.CheckOnClick = $true
    $script:MenuAutoTakeover.Checked = [bool]$script:Settings.autoTakeover
    $script:MenuAutoTakeover.ToolTipText = "开启后检测到无棱镜 ChatGPT 将自动重启接管，未发送的输入框内容可能丢失"
    $script:MenuAutoTakeover.Add_Click({
        $script:Settings.autoTakeover = [bool]$script:MenuAutoTakeover.Checked
        Save-TraySettings
        Write-TrayLog "切换自动接管重启开关: $($script:Settings.autoTakeover)"
        if ($script:Settings.autoTakeover) {
            Show-TrayBalloon -Title "ChatGPT · Prism" -Message "已开启自动接管：自动关闭重启时会丢失未发送输入，可随时在右键菜单关闭。" -Icon ([System.Windows.Forms.ToolTipIcon]::Warning)
        }
    })
    [void]$script:ContextMenu.Items.Add($script:MenuAutoTakeover)

    $script:MenuAutostart = New-Object System.Windows.Forms.ToolStripMenuItem("开机自动常驻托盘")
    $script:MenuAutostart.CheckOnClick = $true
    $script:MenuAutostart.Checked = Get-AutostartEnabled
    $script:MenuAutostart.Add_Click({
        $enabled = [bool]$script:MenuAutostart.Checked
        Set-AutostartEnabled $enabled
        $script:MenuAutostart.Checked = Get-AutostartEnabled
    })
    [void]$script:ContextMenu.Items.Add($script:MenuAutostart)

    [void]$script:ContextMenu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

    $menuStop = New-Object System.Windows.Forms.ToolStripMenuItem("停止棱镜注入")
    $menuStop.Add_Click({
        Invoke-StopPrism
    })
    [void]$script:ContextMenu.Items.Add($menuStop)

    $menuOpenLogs = New-Object System.Windows.Forms.ToolStripMenuItem("打开日志目录")
    $menuOpenLogs.Add_Click({
        try {
            Start-Process -FilePath "explorer.exe" -ArgumentList "`"$($script:StateDir)`"" | Out-Null
        } catch {
            Write-TrayLog "打开日志目录失败: $($_.Exception.Message)"
        }
    })
    [void]$script:ContextMenu.Items.Add($menuOpenLogs)

    [void]$script:ContextMenu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

    $menuExit = New-Object System.Windows.Forms.ToolStripMenuItem("退出托盘")
    $menuExit.Add_Click({
        Write-TrayLog "用户点击退出托盘"
        if ($null -ne $script:PollTimer) { $script:PollTimer.Stop() }
        if ($null -ne $script:NotifyIcon) { $script:NotifyIcon.Visible = $false }
        [System.Windows.Forms.Application]::ExitThread()
    })
    [void]$script:ContextMenu.Items.Add($menuExit)

    # 打开右键菜单前同步一次开机自启真实状态
    $script:ContextMenu.Add_Opening({
        if ($null -ne $script:MenuAutostart) {
            $script:MenuAutostart.Checked = Get-AutostartEnabled
        }
    })

    # 创建常驻 NotifyIcon
    $script:NotifyIcon = New-Object System.Windows.Forms.NotifyIcon
    $script:NotifyIcon.Icon = Resolve-TrayIcon
    $script:NotifyIcon.ContextMenuStrip = $script:ContextMenu
    Set-TrayStatusText "ChatGPT · Prism：正在检测..."
    $script:NotifyIcon.Visible = $true

    $script:NotifyIcon.Add_MouseClick({
        param($sender, $e)
        if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
            Invoke-PrismLaunch "左键点击托盘图标"
        }
    })
    $script:NotifyIcon.Add_DoubleClick({
        Invoke-PrismLaunch "双击托盘图标"
    })
    $script:NotifyIcon.Add_BalloonTipClicked({
        if ($script:BalloonAction -eq "launch") {
            $script:BalloonAction = "none"
            Invoke-PrismLaunch "点击托盘提示气泡"
        }
    })

    if ($isFirstRun) {
        Show-TrayBalloon -Title "ChatGPT · Prism" -Message "已常驻右下角托盘，默认开机自启并自动接管无棱镜 ChatGPT（右键菜单可关闭）" -Icon ([System.Windows.Forms.ToolTipIcon]::Info) -Action "none"
    }

    # 2.5 秒轮询定时器：确保用户刚打开原版 ChatGPT 后尽早自动接管，避免开始输入后才重启
    $script:PollTimer = New-Object System.Windows.Forms.Timer
    $script:PollTimer.Interval = 2500
    $script:PollTimer.Add_Tick({
        Update-PrismTrayStatus
    })
    $script:PollTimer.Start()

    $appContext = New-Object System.Windows.Forms.ApplicationContext
    [System.Windows.Forms.Application]::Run($appContext)
}
catch {
    Write-TrayLog "托盘守卫异常退出: $($_.Exception.Message)"
}
finally {
    if ($null -ne $script:PollTimer) {
        try { $script:PollTimer.Stop(); $script:PollTimer.Dispose() } catch {}
    }
    if ($null -ne $script:NotifyIcon) {
        try {
            $script:NotifyIcon.Visible = $false
            $script:NotifyIcon.Dispose()
        } catch {}
    }
    if ($null -ne $script:ContextMenu) {
        try { $script:ContextMenu.Dispose() } catch {}
    }
    if ($null -ne $script:BoldFont) {
        try { $script:BoldFont.Dispose() } catch {}
    }
    if ($null -ne $script:CustomIcon) {
        try { $script:CustomIcon.Dispose() } catch {}
    }
    if ($script:MutexCreated -and ($null -ne $script:Mutex)) {
        try { $script:Mutex.ReleaseMutex() } catch {}
        try { $script:Mutex.Dispose() } catch {}
    }
}

<#
.SYNOPSIS
    Obsidian Prism for ChatGPT Desktop 一键静默启动器（带真实桌面窗口检测与幽灵自愈）
.DESCRIPTION
    1. 检测 127.0.0.1:9341 调试端口及当前交互桌面是否存在可见 ChatGPT 主窗口。
    2. 若 9341 已就绪且存在可见窗口，直接唤醒并置前；若端口通但属于不可见幽灵进程，自动清理后干净重启。
    3. 等待 9341 端口就绪后，以隐藏窗口启动并校验 Node.js CDP 注入守护进程（src\daemon.mjs）。
#>
param(
    # 由托盘守卫拉起时传入，避免重复检测和二次拉起托盘进程
    [switch]$NoTray
)

$ErrorActionPreference = "Stop"

$CdpPort = 9341
$ProjectRoot = Split-Path $PSScriptRoot -Parent
$DaemonScript = Join-Path $ProjectRoot "src\daemon.mjs"
$PidFile = Join-Path $ProjectRoot "state\.daemon.pid"
$LogFile = Join-Path $ProjectRoot "state\launcher.log"

New-Item -ItemType Directory -Path (Join-Path $ProjectRoot "state") -Force | Out-Null

function Write-LaunchLog {
    param([string]$Message)
    $line = "[{0}] {1}" -f (Get-Date -Format "o"), $Message
    Add-Content -Path $LogFile -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
}

function Test-CdpReady {
    param([int]$Port)
    try {
        $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/json/list" -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
        return ($resp.StatusCode -eq 200)
    } catch {
        return $false
    }
}

function Find-NodeExe {
    # 按常见安装位置依次探测 Node.js 22+ 可执行文件，避免依赖任何本机硬编码路径
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd -and (Test-Path $cmd.Source)) { return $cmd.Source }

    $candidates = @(
        (Join-Path $env:ProgramFiles "nodejs\node.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe"),
        (Join-Path ([string]$env:NVM_SYMLINK) "node.exe")
    )
    foreach ($candidate in $candidates) {
        if (-not [string]::IsNullOrWhiteSpace($candidate) -and (Test-Path $candidate)) {
            return $candidate
        }
    }

    # 兼容便携版 Node 目录布局（例如 %USERPROFILE%\tools\node-dist\node-v*\node.exe）
    $portableGlob = Join-Path $env:USERPROFILE "tools\node-dist\*\node.exe"
    $portable = Get-ChildItem -Path $portableGlob -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1
    if ($portable -and (Test-Path $portable.FullName)) {
        return $portable.FullName
    }

    throw "未找到 Node.js (node.exe)，请先安装 Node.js 22 或以上版本并确保已加入系统 PATH。"
}

function Ensure-WinRtHelpers {
    if ("OpPrismWinRtActivation" -as [type]) { return }
    Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Text;
using System.Runtime.InteropServices;

[ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IOpApplicationActivationManager {
    [PreserveSig]
    int ActivateApplication([In, MarshalAs(UnmanagedType.LPWStr)] string appUserModelId, [In, MarshalAs(UnmanagedType.LPWStr)] string arguments, [In] int options, [Out] out uint processId);
    [PreserveSig]
    int ActivateForFile([In, MarshalAs(UnmanagedType.LPWStr)] string appUserModelId, [In] IntPtr itemArray, [In, MarshalAs(UnmanagedType.LPWStr)] string verb, [Out] out uint processId);
    [PreserveSig]
    int ActivateForProtocol([In, MarshalAs(UnmanagedType.LPWStr)] string appUserModelId, [In] IntPtr itemArray, [Out] out uint processId);
}

[ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")]
public class OpApplicationActivationManager {}

public static class OpPrismWinRtActivation {
    // AO_NOERRORUI = 0x2：防止系统弹出阻塞窗口
    public const int ActivateNoErrorUi = 0x2;
    private const int SwRestore = 9;

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    public static uint Activate(string aumid, string args) {
        var mgr = (IOpApplicationActivationManager)(new OpApplicationActivationManager());
        uint pid;
        int hr = mgr.ActivateApplication(aumid, args ?? "", ActivateNoErrorUi, out pid);
        if (hr < 0) Marshal.ThrowExceptionForHR(hr);
        return pid;
    }

    // 在当前交互桌面枚举属于 ChatGPT 进程集合的主窗口（匹配 Chrome_WidgetWin_1 或非空标题顶层窗口）
    public static IntPtr FindChatGptWindow(int[] pids) {
        if (pids == null || pids.Length == 0) return IntPtr.Zero;
        var pidSet = new HashSet<uint>();
        foreach (int p in pids) {
            if (p > 0) pidSet.Add((uint)p);
        }
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            uint wpid = 0;
            GetWindowThreadProcessId(hWnd, out wpid);
            if (!pidSet.Contains(wpid)) return true;

            var cls = new StringBuilder(128);
            GetClassName(hWnd, cls, cls.Capacity);
            var title = new StringBuilder(256);
            GetWindowText(hWnd, title, title.Capacity);
            string clsName = cls.ToString();
            string titleText = title.ToString();

            bool looksLikeMain = (clsName == "Chrome_WidgetWin_1") || !string.IsNullOrWhiteSpace(titleText);
            if (looksLikeMain && (IsWindowVisible(hWnd) || !string.IsNullOrWhiteSpace(titleText))) {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    // 恢复最小化状态并将 ChatGPT 窗口前置到交互前台
    public static bool BringWindowToFront(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero) return false;
        ShowWindow(hWnd, SwRestore);
        return SetForegroundWindow(hWnd);
    }
}
'@
}

function Invoke-StoreAppActivation {
    param(
        [Parameter(Mandatory = $true)][string]$Aumid,
        [Parameter(Mandatory = $true)][AllowEmptyString()][string]$Arguments
    )
    Ensure-WinRtHelpers
    return [OpPrismWinRtActivation]::Activate($Aumid, $Arguments)
}

function Find-LiveChatGptWindow {
    Ensure-WinRtHelpers
    $pids = @(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)
    if ($pids.Count -eq 0) { return [IntPtr]::Zero }
    return [OpPrismWinRtActivation]::FindChatGptWindow([int[]]$pids)
}

function Stop-ChatGptProcesses {
    $existing = @(Get-Process -Name ChatGPT, codex, codex-computer-use-swift -ErrorAction SilentlyContinue)
    if ($existing.Count -gt 0) {
        Write-LaunchLog "正在清理旧版或幽灵 ChatGPT 进程（$($existing.Count) 个）..."
        $existing | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 1500
    }
}

try {
    Ensure-WinRtHelpers

    # 1. 查找微软商店版 ChatGPT Desktop（UWP/MSIX）AUMID：优先 OpenAI.Codex，回退匹配 *ChatGPT*
    $pkg = Get-AppxPackage -Name "OpenAI.Codex" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $pkg) {
        $pkg = Get-AppxPackage -Name "*ChatGPT*" -ErrorAction SilentlyContinue | Select-Object -First 1
    }
    if (-not $pkg) { throw "未找到微软商店版 ChatGPT Desktop 应用包（OpenAI.Codex / *ChatGPT*），请先从 Microsoft Store 安装 ChatGPT。" }
    $aumid = "$($pkg.PackageFamilyName)!App"

    # 2. 双检查：不仅查 9341 端口，也检查当前桌面是否真有 ChatGPT 主窗口
    $needFreshLaunch = $true
    if (Test-CdpReady -Port $CdpPort) {
        $hwnd = Find-LiveChatGptWindow
        if ($hwnd -ne [IntPtr]::Zero) {
            [void](Invoke-StoreAppActivation -Aumid $aumid -Arguments "")
            [void]([OpPrismWinRtActivation]::BringWindowToFront($hwnd))
            Write-LaunchLog "检测到调试端口与真实窗口均正常 (HWND=$hwnd)，已激活置前"
            $needFreshLaunch = $false
        } else {
            Write-LaunchLog "检测到 9341 端口已通但当前桌面无可见窗口，先尝试标准唤醒..."
            [void](Invoke-StoreAppActivation -Aumid $aumid -Arguments "")
            Start-Sleep -Milliseconds 1200
            $hwndAfter = Find-LiveChatGptWindow
            if ($hwndAfter -ne [IntPtr]::Zero) {
                [void]([OpPrismWinRtActivation]::BringWindowToFront($hwndAfter))
                Write-LaunchLog "标准唤醒成功恢复真实窗口 (HWND=$hwndAfter)"
                $needFreshLaunch = $false
            } else {
                Write-LaunchLog "判定为不可见幽灵后台实例（无窗口句柄），执行自愈重启..."
                Stop-ChatGptProcesses
            }
        }
    }

    if ($needFreshLaunch) {
        Stop-ChatGptProcesses
        $cdpArgs = "--remote-debugging-address=127.0.0.1 --remote-debugging-port=$CdpPort"
        Write-LaunchLog "激活应用 $aumid 参数: $cdpArgs"
        $launchedPid = Invoke-StoreAppActivation -Aumid $aumid -Arguments $cdpArgs
        Write-LaunchLog "已发出激活请求 PID=$launchedPid，等待 CDP 端口就绪..."

        $deadline = (Get-Date).AddSeconds(22)
        while ((Get-Date) -lt $deadline) {
            if (Test-CdpReady -Port $CdpPort) { break }
            Start-Sleep -Milliseconds 350
        }
        if (-not (Test-CdpReady -Port $CdpPort)) {
            throw "等待 127.0.0.1:$CdpPort 超时"
        }

        $hwndNew = Find-LiveChatGptWindow
        if ($hwndNew -ne [IntPtr]::Zero) {
            [void]([OpPrismWinRtActivation]::BringWindowToFront($hwndNew))
            Write-LaunchLog "新窗口已在交互桌面就绪 (HWND=$hwndNew)"
        }
    }

    # 3. 确认守护进程（精确校验进程名必须为 node，避免 PID 复用误判）
    $daemonAlive = $false
    if (Test-Path $PidFile) {
        $oldPid = 0
        if ([int]::TryParse((Get-Content $PidFile -Raw -ErrorAction SilentlyContinue).Trim(), [ref]$oldPid)) {
            $oldProc = Get-Process -Id $oldPid -ErrorAction SilentlyContinue
            if ($oldProc -and $oldProc.ProcessName -eq 'node') {
                $daemonAlive = $true
            }
        }
    }
    if (-not $daemonAlive) {
        $nodeExe = Find-NodeExe
        $proc = Start-Process -FilePath $nodeExe -ArgumentList @("`"$DaemonScript`"") -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
        Start-Sleep -Milliseconds 600
        if ($proc -and (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue)) {
            Write-LaunchLog "已启动守护进程 PID=$($proc.Id) 并校验存活"
        } else {
            Write-LaunchLog "警告：守护进程启动后未检测到持续存活 (PID=$($proc.Id))"
        }
    } else {
        Write-LaunchLog "守护进程已在运行，跳过重复拉起"
    }

    # 4. 默认顺带拉起右下角系统托盘常驻守卫（从托盘内部调用时通过 -NoTray 跳过）
    if (-not $NoTray) {
        try {
            $trayVbs = Join-Path $PSScriptRoot "tray-silent.vbs"
            if (Test-Path $trayVbs) {
                $trayRunning = @(
                    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
                        Where-Object { $_.CommandLine -match 'prism-tray\.ps1' }
                )
                if ($trayRunning.Count -eq 0) {
                    Start-Process -FilePath (Join-Path $env:SystemRoot "System32\wscript.exe") -ArgumentList @("//B", "`"$trayVbs`"") | Out-Null
                    Write-LaunchLog "已自动拉起右下角系统托盘守卫 (tray-silent.vbs)"
                }
            }
        } catch {
            Write-LaunchLog "拉起系统托盘守卫失败（不影响主注入流程）: $($_.Exception.Message)"
        }
    }
} catch {
    Write-LaunchLog "启动失败: $($_.Exception.Message)"
    throw
}

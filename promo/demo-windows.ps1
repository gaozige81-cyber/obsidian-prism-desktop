<#
.SYNOPSIS
    宣传片录制专用自建安全演示窗口（绝不涉及用户任何真实聊天/隐私软件画面）
    支持两种模式：
    - ghost : 底部居中带大号“保存更改”按钮的深色保存条，用于演示宠物遇按键自动半透点穿 + Alt 强制抓取
    - editor: 居中黑曜石记事本演示窗体，用于演示 300Hz 贴边流光边框与打字微水波
#>
param(
    [ValidateSet("ghost", "editor")]
    [string]$Mode = "ghost",
    [int]$LifetimeMs = 10000
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class PromoDemoDpi {
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
}
"@
try { [PromoDemoDpi]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null } catch {}

$f = New-Object System.Windows.Forms.Form
$f.StartPosition = 'Manual'
$f.ShowInTaskbar = $false

if ($Mode -eq "ghost") {
    $f.FormBorderStyle = 'None'
    $f.TopMost = $false
    $f.BackColor = [System.Drawing.Color]::FromArgb(18, 22, 34)
    # 贴近任务栏上方宠物舞台核心区域
    $f.Bounds = New-Object System.Drawing.Rectangle(1470, 1396, 360, 112)

    $lbl = New-Object System.Windows.Forms.Label
    $lbl.Text = "配置已修改"
    $lbl.ForeColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
    $lbl.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 11)
    $lbl.Location = New-Object System.Drawing.Point(20, 12)
    $lbl.AutoSize = $true
    $f.Controls.Add($lbl)

    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = "保存更改"
    $btn.Size = New-Object System.Drawing.Size(220, 56)
    $btn.Location = New-Object System.Drawing.Point(70, 44)
    $btn.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
    $btn.ForeColor = [System.Drawing.Color]::White
    $btn.FlatStyle = 'Flat'
    $btn.FlatAppearance.BorderSize = 0
    $btn.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 13, [System.Drawing.FontStyle]::Bold)
    $f.Controls.Add($btn)
} else {
    $f.Text = "Obsidian Prism · 演示编辑器"
    $f.FormBorderStyle = 'Sizable'
    $f.BackColor = [System.Drawing.Color]::FromArgb(13, 16, 26)
    $f.Bounds = New-Object System.Drawing.Rectangle(620, 320, 1320, 760)

    $hdr = New-Object System.Windows.Forms.Label
    $hdr.Text = "Obsidian Prism Global  ·  全应用动态流光边框 & 零键盘记录打字微水波"
    $hdr.ForeColor = [System.Drawing.Color]::FromArgb(165, 243, 252)
    $hdr.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 14, [System.Drawing.FontStyle]::Bold)
    $hdr.Location = New-Object System.Drawing.Point(36, 26)
    $hdr.AutoSize = $true
    $f.Controls.Add($hdr)

    $tb = New-Object System.Windows.Forms.TextBox
    $tb.Multiline = $true
    $tb.BorderStyle = 'None'
    $tb.BackColor = [System.Drawing.Color]::FromArgb(20, 25, 40)
    $tb.ForeColor = [System.Drawing.Color]::FromArgb(241, 245, 249)
    $tb.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 16)
    $tb.Location = New-Object System.Drawing.Point(36, 76)
    $tb.Size = New-Object System.Drawing.Size(1230, 600)
    $tb.Text = "Welcome to Obsidian Prism Desktop!`r`n`r`n"
    $tb.SelectionStart = $tb.Text.Length
    $f.Controls.Add($tb)

    $f.Add_Shown({ $tb.Focus() | Out-Null })
}

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = $LifetimeMs
$timer.Add_Tick({
    $timer.Stop()
    $f.Close()
})
$timer.Start()

[System.Windows.Forms.Application]::Run($f)

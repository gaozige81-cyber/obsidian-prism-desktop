' 无黑框静默包装器：通过 WScript.Shell 隐藏窗口常驻启动右下角系统托盘守卫
Option Explicit
Dim shell, fso, scriptDir, psPath, cmd
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psPath = fso.BuildPath(scriptDir, "prism-tray.ps1")
cmd = "powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & psPath & """"
shell.Run cmd, 0, False

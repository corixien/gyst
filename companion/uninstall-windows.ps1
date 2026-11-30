# Removes the GYST companion from Windows: daemon task, Firefox registry entry and installed launcher files.
# Keeps your config (%USERPROFILE%\.config\gyst-companion) so a reinstall keeps the token.
# Run:  powershell -ExecutionPolicy Bypass -File companion\uninstall-windows.ps1

$ErrorActionPreference = 'Stop'
$taskName = 'GYST Companion'

Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -Path 'HKCU:\Software\Mozilla\NativeMessagingHosts\gyst_companion' -Recurse -ErrorAction SilentlyContinue
Remove-Item -Path (Join-Path $env:LOCALAPPDATA 'gyst-companion') -Recurse -Force -ErrorAction SilentlyContinue
Write-Output 'Removed. Config kept in %USERPROFILE%\.config\gyst-companion.'

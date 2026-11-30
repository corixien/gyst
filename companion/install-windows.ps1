# Installs the GYST companion on Windows:
#  - Firefox native messaging host (registry + manifest + .bat launcher), so the add-on can reach the companion
#  - background daemon, started at every logon (Task Scheduler)
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File companion\install-windows.ps1
# Uses the Python you run this with. Repo files are used in place: keep the repository where it is.

$ErrorActionPreference = 'Stop'
$companion = $PSScriptRoot
$taskName = 'GYST Companion'
$extensionId = 'gyst@corixien.github.io'

$pyExe = (& python -c "import sys; print(sys.executable)").Trim()
if (-not $pyExe -or -not (Test-Path $pyExe)) { throw 'Python 3 not found. Install it from python.org.' }
& $pyExe -c "import tkinter"
if ($LASTEXITCODE -ne 0) { throw 'tkinter is missing. Reinstall Python and tick "tcl/tk and IDLE".' }
# Pick a pythonw that really starts from cmd.exe and imports tkinter. Store Python: the WindowsApps alias works,
# the Program Files copy is access-denied for normal users.
$baseDir = (& $pyExe -c "import sys; print(sys.base_prefix)").Trim()
# The top-level WindowsApps alias works from every parent process (Firefox included). The versioned sub-folder
# alias that sys.executable reports does not always resolve for a child cmd.exe.
$candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\pythonw.exe'),
    (Join-Path (Split-Path $pyExe) 'pythonw.exe'),
    (Join-Path $baseDir 'pythonw.exe')
)
$pyw = $null
foreach ($candidate in $candidates) {
    if (-not (Test-Path $candidate)) { continue }
    cmd /c "`"$candidate`" -c `"import tkinter`" < NUL"
    if ($LASTEXITCODE -eq 0) { $pyw = $candidate; break }
}
if (-not $pyw) { throw 'No working pythonw.exe with tkinter found.' }

$dataDir = Join-Path $env:LOCALAPPDATA 'gyst-companion'
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

# 1. Native host launcher: Firefox starts this .bat, which starts the bridge with the same Python.
$hostScript = Join-Path $companion 'gyst_native_host.py'
$launcher = Join-Path $dataDir 'gyst_native_host.bat'
Set-Content -Path $launcher -Encoding ASCII -Value @('@echo off', "`"$pyw`" `"$hostScript`"")

# 2. Native messaging manifest (UTF-8 without BOM: Firefox does not accept a BOM).
$manifestPath = Join-Path $dataDir 'gyst_companion.json'
$manifest = [ordered]@{
    name = 'gyst_companion'
    description = 'GYST companion bridge'
    path = $launcher
    type = 'stdio'
    allowed_extensions = @($extensionId)
}
[System.IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 3), (New-Object System.Text.UTF8Encoding $false))

# 3. Firefox looks up the manifest through this registry key (per user, no admin needed).
$regKey = 'HKCU:\Software\Mozilla\NativeMessagingHosts\gyst_companion'
New-Item -Path $regKey -Force | Out-Null
Set-ItemProperty -Path $regKey -Name '(default)' -Value $manifestPath

# 4. Config: created with defaults if missing. Fill in "token" (see companion\README.md).
$configDir = Join-Path $HOME '.config\gyst-companion'
$configPath = Join-Path $configDir 'config.json'
if (-not (Test-Path $configPath)) {
    New-Item -ItemType Directory -Force -Path $configDir | Out-Null
    $defaults = [ordered]@{
        server = 'https://gyst-sync-y5x4.onrender.com'
        token = ''
        lock_seconds = 10
        max_lock_seconds = 120
        message = 'Get your shit together. Diese Seite ist gesperrt.'
    }
    [System.IO.File]::WriteAllText($configPath, ($defaults | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))
}

# 5. Daemon at logon, no time limit, restarted after a crash.
$action = New-ScheduledTaskAction -Execute $pyw -Argument ('"' + (Join-Path $companion 'gyst_companion.py') + '"')
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings `
    -Description 'GYST companion: lock screen and sync with the GYST server' -Force | Out-Null
Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName $taskName

Write-Output "Installed."
Write-Output "  Python:        $pyw"
Write-Output "  Firefox host:  $manifestPath"
Write-Output "  Config:        $configPath"
Write-Output "  Task:          $taskName (starts at logon)"
Write-Output "Next: put the account token into config.json, then restart Firefox."

# GYST companion (Linux and Windows)

Lock screen for Firefox desktop. When a blocked site is opened and no free time is running, the companion shows a full-screen ring for 10 seconds and blocks keyboard and mouse. Free time comes from the GYST sync server. Chrome and Android do not use the companion: they only get the block redirect.

Two parts:
- `gyst_companion.py`: the daemon. Polls the server every 10 s, keeps the last state on disk, draws the lock.
- `gyst_native_host.py`: the bridge Firefox starts for each message. It forwards the message to the daemon.

If the daemon is not running, nothing is free: the block page shows as usual.

## Config (both systems)

Created on first start at `~/.config/gyst-companion/config.json` (on Windows: `C:\Users\<you>\.config\gyst-companion\config.json`):

```json
{
  "server": "https://<your-service>.onrender.com",
  "token": "<account token>",
  "lock_seconds": 10,
  "max_lock_seconds": 120,
  "message": "Get your shit together. Diese Seite ist gesperrt."
}
```

The account token: create an account in the add-on popup (Konto erstellen) and copy the token. It stays on this computer.

## Windows

Requirements: Python 3.12 from python.org or the Microsoft Store, with tcl/tk (tkinter). Windows 10 or 11.

From the repository root, in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File companion\install-windows.ps1
```

The script:
1. Checks that Python and tkinter work.
2. Writes the Firefox native messaging manifest to `%LOCALAPPDATA%\gyst-companion\gyst_companion.json` and a `.bat` launcher next to it.
3. Registers the manifest for Firefox in `HKCU\Software\Mozilla\NativeMessagingHosts\gyst_companion` (per user, no admin).
4. Creates the config file if it is missing.
5. Adds a Task Scheduler task `GYST Companion` that starts the daemon at every logon, and starts it now.

Then put the token into `config.json`, restart the daemon (`uninstall` + `install`, or log off and on), and restart Firefox.

Remove everything with:

```powershell
powershell -ExecutionPolicy Bypass -File companion\uninstall-windows.ps1
```

The config is kept, so a reinstall keeps the token.

Notes:
- The repository path is used in place. If you move the repository, run the install script again.
- Windows Ctrl+Alt+Del always works and cannot be blocked by any app. The lock is a soft lock for the 10 seconds it shows.
- The lock never lasts longer than `max_lock_seconds` (120 s), even if something goes wrong.

## Linux (Fedora)

1. Server running (see `server/README.md`).
2. Input access for the evdev grab: `sudo usermod -aG input $USER`, then log out and in.
3. Service:

```bash
mkdir -p ~/.config/systemd/user
cp companion/gyst-companion.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now gyst-companion.service
```

4. Firefox native host: `companion/native/gyst_companion.json` goes to `~/.mozilla/native-messaging-hosts/` with `path` set to the absolute path of `companion/gyst_native_host.py`.

## Firefox

After the companion is installed, restart Firefox. The add-on id is `gyst@corixien.github.io`; the manifest only allows that id.

## Troubleshooting
- Log: `%USERPROFILE%\.local\state\gyst-companion\companion.log` (Linux: `~/.local/state/gyst-companion/companion.log`). It shows the start with token status, every `blocked` or `check` message from Firefox, lock starts and sync errors.
- No `blocked` line after opening a blocked site: the add-on does not reach the companion. Check that GYST is loaded in Firefox and open the Browser Console (Ctrl+Shift+J) and filter for "gyst".
- `blocked ... locked=True` / `lock started` but no screen: the lock was drawn and ended after 10 s.

## Behaviour
- Polls the server every 10 s and keeps the last state in `~/.local/state/gyst-companion/state.json` (Windows: the same path under your user profile).
- No server, no token or no state yet: nothing is free, so the lock always shows.
- A grant arriving during a lock ends it at once.

## Tests
```bash
cd companion && python -m unittest test_companion
```
On Windows the same command works in PowerShell from the `companion` folder.

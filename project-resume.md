# GYST: project resume

## What
Firefox + Chromium (+ Firefox Android, not tested yet) extension "GYST" (Get Your Shit Together). Blocks sites, free windows per weekday, partner grants (30 min / 1 h / day / settings), sync via server. Companion (Linux or Windows) draws the lock screen on Firefox desktop. EN/DE.

## Architecture (0.2.0)
- `server/`: FastAPI + Postgres (Neon). Accounts, settings, free windows, partners (Ed25519 public keys), grants. Deploy on Render (`server/render.yaml`, `server/README.md`).
- Extension: talks only to the server. Local cache in `local:remote`. Every change goes through `change()` in the popup; the server checks it again.
- `companion/`: polls the server (`config.json`: `server`, `token`), keeps last state in `~/.local/state/gyst-companion/`.
- Plan and decisions: `docs/PLAN-sync.md`.

## Stack
WXT 0.21 + TypeScript + Vitest, MV3. Vanilla TS + CSS. `storage.local`, DNR dynamic rules. Same stack as `yt-hard-mode`.

## Layout
- `entrypoints/background.ts`: webNavigation redirect to block page; reloads open tabs on new blocks.
- `entrypoints/popup/`: UI (toggle, sites, confirm dialog, settings).
- `entrypoints/blocked/`: block page.
- `src/blocklist.ts`, `src/i18n.ts`, `src/settings.ts`, `src/storage.ts`.

## Commands
`npm run check`, `npm test`, `npm run dev:firefox`.

## Current state (0.2.1, version counts up again per user request)
- Partners: own login (username unique, password scrypt, session 30 days). Dashboard at `/partner`.
- Owner: no login. Owner add-on connects with partner username + code (`/api/devices/claim`), device token afterwards.
- Partner creates owner (`POST /api/p/accounts`, partner becomes first partner, code 24 h). Partner adds partner by username (`pairings`, code 24 h), invitee enters code (`/api/p/pairings/accept`). Owners never add partners themselves.
- Grants are session-authenticated from the dashboard (no signatures). Tiers 15m, 30m, 1h, day, settings, end, plus midnight (until 0 Uhr, the dashboard sends the minutes left on its clock) and custom (1 to 1440 minutes).
- Partner leave: always free. Owner removes partner in add-on: needs running grant.
- Toggle: running grant shows Off; tap turns block on, ends grant. Settings grant cannot switch off.
- Sentence (10 s) only without partners; rule hint in settings shows which applies.
- Residual limit: owner can skip connecting the add-on (local mode with sentence) or clear storage. Partner signup is open, so someone can make a fake partner and an owner account for themselves; closing signup (admin-created partners) would stop that.
- Popup drafts persist (local:draft). Unsaved loosening (removed site, added free window, changed messages) stays marked with a reset button until a grant allows Save.
- Content script (entrypoints/content.ts) on blocked domains: checks every 1 s, blocks the open tab when grant/free window ends (gyst-block message), stores the video second (session:resume) and seeks to it after release (gyst-resume).
- Owner name: own endpoint `PUT /api/owner/name`, no grant, shown to all partners. Partner labels removed.
- Loosening (remove site, add free window) needs a grant on Save: time grant or one-time settings grant. Switching off needs a time grant.
- Partner dashboard asks "Bitte frag erst den Nutzer..." before every grant except end.
- Popup: edits stay yellow with per-item undo; text fields have an undo button.
- Device form ("Gerät verbinden") only shown while no partner is connected.
- Server: 30 API tests against local Postgres (podman container, port 55432, test only).
- Render: the default server answers (`https://gyst-sync-y5x4.onrender.com/api/state` gives 401 without token, checked 2026-11-30). Neon migration not verified from here.
- NOT done: dashboard not clicked through in a browser (old `partners`/`invites`/`grant_log` tables are unused, `accounts.token_hash` dropped).
- Dev DB container: `podman run -d --name gyst-pg-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=gyst -p 55432:5432 docker.io/library/postgres:16-alpine`

## Companion (`companion/`, Linux and Windows)
- `gyst_companion.py`: daemon. Polls the server every 10 s (`config.json`: `server`, `token`). Free = grant running or in a free window. Lock screen (tk ring + GYST wordmark) on `blocked` from Firefox.
  - Linux: systemd user service, evdev grab (user in group `input`).
  - Windows: Task Scheduler task `GYST Companion` at logon, low-level keyboard/mouse hooks via ctypes (`HookGrab`). Installed on this PC via `companion/install-windows.ps1` (0.2.1).
- `gyst_native_host.py`: native messaging bridge for Firefox (`gyst_companion`). Linux: Unix socket. Windows: loopback TCP 127.0.0.1:47613 (`LOCAL_PORT` in both files), started through `%LOCALAPPDATA%\gyst-companion\gyst_native_host.bat`, registered under `HKCU\Software\Mozilla\NativeMessagingHosts\gyst_companion`.
- Windows gotchas: Store Python uses app aliases (`WindowsApps\pythonw.exe`), the versioned sub-folder does not work from cmd. Store Python also sees `AppData` virtualised, so test the host with a non-packaged parent. A PowerShell `StandardInput` adds a UTF-8 BOM, which the host cannot read.
- Not tested live yet: the actual lock on this PC (it swallows input for 10 s). Hooks install and stop cleanly; the native message round trip returns `{"free": false}`.
- Fail closed: no server config or no state = nothing free. Default server: `https://gyst-sync-y5x4.onrender.com` (add-on `src/api.ts` DEFAULT_SERVER, companion DEFAULT_CONFIG). Existing `config.json` on disk keeps its own `server` value.

## Open
- Manual test in Firefox and Chrome.
- Store listings (AMO, Chrome Web Store): user creates accounts.
- Icons: `design/icon.svg` = blue glyph-only G, source of `public/icon/{16,32,48,96,128}.png` (render via Playwright, see scratchpad script). Toolbar size still to be checked by user.

## Decisions
- 10 s confirm applies to turn-off and site removal only, not to enable or add.
- Blocked page = extension page (`/blocked.html`), no original URL passed.
- Unblock restores tabs to their original URL (`session:blockedTabs`). Verified in Chromium (popup flow) and Firefox (storage flow).
- Blocking via webNavigation + tabs.update. DNR redirect to extension page broke in Firefox (NS_ERROR_DOM_BAD_URI).
- Accent `#3b82f6`.
- Bump `package.json` version (`npm version X --no-git-tag-version`) on every new zip build. Zip names follow the version.
- AMO: ID `gyst@corixien.github.io` is a NEW add-on. Upload via "Submit a New Add-on", not as a new version of `yt-hard-mode`.

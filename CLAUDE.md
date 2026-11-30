# GYST: agent notes

Browser extension (WXT, TypeScript, MV3) for Firefox and Chromium. Blocks distracting sites until the user types a sentence and waits 10 s.

## Commands
- `npm run check`: typecheck, tests, both builds. Run before commit.
- `npm test`: Vitest, pure logic in `src/*.test.ts`.
- `npm run dev` / `npm run dev:firefox`: dev builds.

## Layout
- `entrypoints/background.ts`: `webNavigation` redirect to the block page (`tabs.update`). Reloads open tabs when a site becomes blocked. Restores tabs to their original URL when unblocked.
- `entrypoints/popup/`: toggle, site list, free windows, account, partner invite, settings.
- `src/api.ts`, `src/sync.ts`: server client and local cache of the server state. `src/rules.ts` mirrors the server gating.
- `entrypoints/blocked/`: block page shown on redirect.
- `src/`: pure logic (`blocklist`, `i18n`, `settings`) and storage item.

## Invariants
- Popup writes `local:settings`, background reacts. Master off = nothing blocked.
- Sites in `sites` match the domain, its subdomains and all paths (`isBlockedUrl`).
- Do not use DNR redirect to extension pages: Firefox fails with NS_ERROR_DOM_BAD_URI.
- `session:blockedTabs` maps tab id to the original URL. Entries leave on tab close or when the URL is unblocked.
- Turning off or removing a site always goes through the confirm dialog (typed sentence + 10 s).
- Data lives on the sync server (Render + Neon). No analytics. The add-on only talks to the configured server.
- Loosening changes (remove site, disable, messages, language, unlock, new free window) need a partner grant when the account has a partner. The server enforces this; the add-on only mirrors it.
- Firefox desktop with the companion (Linux or Windows): the companion draws the lock screen. Chrome and Android: block redirect only.
- Git: all work on `main`, push directly.

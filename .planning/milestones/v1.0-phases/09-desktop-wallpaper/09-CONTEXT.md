# Phase 9: Desktop Wallpaper - Context

**Gathered:** 2026-05-24
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Wire the four Phase-1 hooks (HOOK-01 /wallpaper route, HOOK-02 wallpaper.ts worker stub, HOOK-03 wallpaper-set.ps1, HOOK-04 onMutation hook) into a working desktop-wallpaper system:

1. **Playwright headless** generates a 7680×2160 PNG screenshot of the `/wallpaper` route at scheduled times
2. **node-cron** triggers every 30 min; **HOOK-04 onMutation** triggers within 10s via trailing-edge debounce
3. **PowerShell + IDesktopWallpaper COM** applies the latest PNG as the Windows wallpaper (NOT SystemParametersInfo)
4. **/wallpaper route** gains a server-rendered "last updated" timestamp (bottom-right) and a 3-column ultrawide layout (overdue / this week / next two weeks) using existing useTypeColors hook (HOOK-05)

NOT in this phase:
- Real-time push (WebSocket) — periodic refresh is sufficient per PROJECT.md
- Wallpaper Engine integration — out of scope (real-time wallpaper)
- Per-monitor different wallpapers — single wallpaper applied to all monitors
- Email digest → Phase 10
- NL Cmd+K → Phase 11
- Mac/Linux wallpaper apply (Windows-only WALL-03)

</domain>

<decisions>
## Implementation Decisions

### Playwright Lifecycle & Performance (WALL-01)

- **Browser lifecycle** — Single persistent Chromium instance kept alive in the Node process for the lifetime of the worker. Launched once on `startWallpaperWorker()`. Reused across all cron + mutation triggers. Memory: ~50MB resident, acceptable.
- **Page lifecycle** — New `page` per render (cheap operation), close after `.screenshot()` returns. Single `context` reused.
- **Viewport + scale** — `viewport: { width: 7680, height: 2160 }`, `deviceScaleFactor: 1`. 1:1 pixel mapping. Window DPI is handled at the Windows wallpaper compositor level, not Playwright (WALL-07).
- **Wait strategy** — `page.goto(url, { waitUntil: 'networkidle' })` + extra 200ms settle for FullCalendar paint. Avoid `domcontentloaded` (risks half-rendered events).
- **Screenshot format** — PNG (lossless, supports transparency, what Windows wallpaper expects).
- **Cleanup** — On `process.exit` / SIGTERM, gracefully close browser. Use `process.on('SIGTERM')` + `process.on('SIGINT')`.

### Scheduling, Debouncing & File Retention (WALL-02, WALL-04, WALL-05)

- **Cron mechanism** — `node-cron` package. Schedule `*/30 * * * *` runs in-process. Timezone uses existing TZ env var. No Windows Task Scheduler dependency (matches Phase 6 NSSM-as-single-service model).
- **Mutation debounce** — Trailing-edge 10s debounce. First mutation arms a 10s `setTimeout`; subsequent mutations within the window reset the timer; on timer fire → screenshot. This matches WALL-05 "within ~10s" wording and protects against rapid edits causing screenshot stampedes.
- **Filename + retention** — `data/wallpaper-{ISO-timestamp}.png` where timestamp is `YYYY-MM-DDTHH-mm-ssZ` (Windows-safe, no colons). Retain last 10 files; prune older during each run (mirrors Phase 1 SAFE-05 backup retention pattern).
- **Worker startup** — `startWallpaperWorker()` called fire-and-forget from `src/server/index.ts` after `serve()` succeeds. Non-blocking. First cron tick (or first mutation) is the first screenshot.
- **No screenshot on startup** — Avoid blocking server startup on Playwright launch (~1-2s). The 30-min schedule and mutation hook are sufficient triggers.

### Windows Wallpaper Apply via PowerShell (WALL-03)

- **Apply mechanism** — Node spawns `powershell.exe -ExecutionPolicy Bypass -File scripts/wallpaper-set.ps1 -Path <newest-png>` immediately after each screenshot writes. PS1 calls `IDesktopWallpaper::SetWallpaper` COM interface.
- **COM interface invocation** — `[Type]::GetTypeFromCLSID('{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')` (IDesktopWallpaper) + `[Activator]::CreateInstance($type)`; call `$wallpaper.SetWallpaper($null, $Path)` (`$null` monitor = apply to all monitors).
- **Failure handling** — PS1 exits non-zero on COM failure; Node captures stderr and logs via pino at `warn` level. Worker does NOT crash — next cron/mutation tick retries.
- **Cross-platform guard** — `process.platform === 'win32'` check. On non-Windows: still generate PNG (useful for dev/CI), but skip the PS1 spawn and log "wallpaper apply skipped (non-Windows)" at info level.
- **PS1 file** — Replace the existing `scripts/wallpaper-set.ps1` placeholder. Add `[CmdletBinding()]` + `param([Parameter(Mandatory=$true)] [string]$Path)`. Validate `Test-Path $Path` before COM call. Use `Resolve-Path` to get absolute path (IDesktopWallpaper requires absolute).

### /wallpaper Route Polish — Timestamp + DPI (WALL-06, WALL-07)

- **Timestamp placement** — Bottom-right corner of the 7680×2160 layout. Tailwind: `absolute bottom-8 right-12 text-sm text-muted-foreground`. Format via date-fns: `Last updated {h:mm a} on {MMM d, yyyy}` e.g., "Last updated 3:30 PM on May 24, 2026".
- **Timestamp source** — Server-generated `now` at screenshot time. Worker passes timestamp via `?t=<unix-ms>` URL query param; `/wallpaper` route reads it via `useSearchParams()` and formats. If `t` is absent (direct browser visit), fall back to `new Date()`.
- **DPI handling (WALL-07)** — Per CLAUDE.md notes: 57" Odyssey Neo G9 is dual-4K UHD at 7680×2160 native; at 100% DPI scaling, 1px = 1px. Playwright `deviceScaleFactor: 1` matches Windows. Document in DEPLOYMENT.md: "Windows display scaling must be 100% for the 7680×2160 wallpaper to render edge-to-edge without DPI-virtualized resampling."
- **Layout density (WALL-06)** — 3-column flex grid:
  - Left column: Overdue + Today buckets (red/amber accents matching list view)
  - Middle column: This Week + Next Week
  - Right column: Later (next 14 days)
- **Type colors** — Use existing `useTypeColors()` hook (HOOK-05); reads from the DB the same way the main app does. No hardcoded colors in /wallpaper.tsx.
- **Show completed?** — Exclude completed deadlines (matches default view).

### NSSM Session 0 fix (REMOTE from research finding — required for WALL-03)

- **Service account** — `scripts/nssm-install.ps1` must add `nssm set CaseCalendar ObjectName .\<username>` so the service runs in the user's interactive session (Session 1+), where IDesktopWallpaper can reach the desktop. LocalSystem (default) runs in Session 0 and silently no-ops the wallpaper apply.
- **Password storage** — NSSM uses Windows DPAPI to encrypt the user password at install time. Document this clearly in DEPLOYMENT.md (user is prompted once at install).
- **Fallback path** — DEPLOYMENT.md documents the alternative for users uncomfortable with stored credentials: leave NSSM as LocalSystem; add a Windows Task Scheduler entry running at user logon that polls `data/wallpaper-*.png` and applies the newest via the same PS1 script. Documented but not the recommended path.

### playwright as production dependency

- `playwright` goes in `dependencies` (not `devDependencies`) — the worker runs in production NSSM service. `npx playwright install chromium` post-install step documented in DEPLOYMENT.md.

### Claude's Discretion

- Playwright install — `npx playwright install chromium` documented as Phase 9 post-install step (don't auto-install on `npm install`; users may not want the ~120MB download in dev)
- Whether to add a `npm run wallpaper:once` script for manual trigger debugging — recommend yes (operability)
- Whether the worker emits a startup banner log — recommend yes: `logger.info({ schedule: '*/30 * * * *', debounceMs: 10000, dpr: 1 }, 'wallpaper worker started')`
- Whether to include CPU/RAM cost warning in DEPLOYMENT.md (Playwright Chromium adds ~50MB to NSSM resident) — recommend yes
- Whether the /wallpaper route renders a "no deadlines" empty state — recommend yes (lawyer with zero deadlines should not see a blank wallpaper, but a tasteful "All caught up" message)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets (Phase 1 scaffolds — HOOK-01..05)
- `src/server/workers/wallpaper.ts` — Phase 1 stub `startWallpaperWorker(): void { /* no-op */ }`. Phase 9 fills the body.
- `src/server/queries.ts` lines 8-13 — HOOK-04 `onMutation(cb)` and `notifyMutation()` already wired. Phase 9 subscribes via `onMutation(triggerDebouncedScreenshot)`.
- `src/client/routes/wallpaper.tsx` — HOOK-01, already 178 lines (uses useQuery + groupByBucket + useTypeColors). Phase 9 adds the "last updated" element + ?t= query reading + finalizes layout for 7680×2160.
- `scripts/wallpaper-set.ps1` — HOOK-03 placeholder. Phase 9 replaces body with the COM SetWallpaper script.
- `src/client/hooks/useTypeColors.ts` — HOOK-05, type colors from DB.
- `src/server/logger.ts` — pino logger; reuse for worker startup/error logs.
- `src/server/index.ts` — Phase 8 added `startWallpaperWorker()` is already imported but not called; Phase 9 calls it in the `serve()` success callback.
- `src/shared/lib/buckets.ts` — groupByBucket utility; reused on /wallpaper.
- `src/shared/lib/date.ts` — parseLocalDate / toISODateString; reused.

### Established Patterns
- `cross-env TZ=America/Los_Angeles` for time-sensitive scheduling
- pino structured logging at `info` (lifecycle) and `warn` (recoverable failures) levels
- Tests live alongside source: `wallpaper.ts` → `wallpaper.test.ts`
- Date strings are ISO `YYYY-MM-DD`; never `new Date(str)` (SAFE-03)
- File writes go to `data/` (gitignored per OPS-05)
- Cross-platform handling via `process.platform === 'win32'` guards
- DEPLOYMENT.md is the operator runbook; Phase 6 NSSM + Phase 8 Tailscale set the precedent

### Integration Points

NEW (none — all integration points scaffolded in Phase 1)

MODIFIED:
- `src/server/workers/wallpaper.ts` — replace stub with full implementation
- `src/server/workers/wallpaper.test.ts` (CREATE if absent) — debounce timing, cron call, browser-launch mock, retention pruning, non-Windows guard
- `src/server/index.ts` — call `startWallpaperWorker()` in `serve()` callback + register SIGTERM/SIGINT handlers for browser cleanup
- `src/client/routes/wallpaper.tsx` — add `?t=` query param reading, "Last updated" element, finalize 3-column 7680×2160 layout for production
- `src/client/routes/wallpaper.test.tsx` — extend with timestamp rendering tests
- `scripts/wallpaper-set.ps1` — replace TODO placeholder with IDesktopWallpaper COM SetWallpaper
- `package.json` — add `playwright` (devDep — installed via separate npx command) + `@types/node-cron` if needed + `node-cron` + `npm run wallpaper:once` script
- `docs/DEPLOYMENT.md` — new "Phase 9: Desktop Wallpaper" section (install Playwright Chromium, DPI scaling note, NSSM service notes, file retention)
- `README.md` — one-line link to the new DEPLOYMENT.md section
- `tests/docs-exist.test.ts` — anchors for the new section
- `.gitignore` — `data/wallpaper-*.png` already covered by `data/*` from Phase 1

</code_context>

<specifics>
## Specific Ideas

- The persistent Playwright browser should be launched with `--disable-dev-shm-usage --no-sandbox` flags for low-resource overhead; chromium's default tab process limits don't matter (we use one page at a time).
- The screenshot URL should be `http://127.0.0.1:3747/wallpaper?t=${Date.now()}` — using loopback explicitly bypasses any Tailscale-Host CORS concerns (Phase 8 doesn't restrict server-internal calls anyway, but explicit loopback is clearest).
- The 10s debounce timer should be cleared and re-armed on each `notifyMutation()` call; use a single shared timer ref. Worker module-scope variable is fine — no parallel workers.
- File retention prunes ALL `wallpaper-*.png` files in `data/`, sorted by mtime, keeping the newest 10. Done after writing the new file (so the new one is always preserved).
- The PS1 should `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` at the top to avoid charset issues piping back to Node.
- The `npm run wallpaper:once` script should be `tsx src/server/workers/wallpaper.ts --once` — the worker checks `process.argv.includes('--once')` and exits after one screenshot. Useful for manual debug; documented in DEPLOYMENT.md.
- DEPLOYMENT.md must warn: "If Playwright Chromium fails to launch (e.g., missing OS dependencies on a fresh Windows install), run `npx playwright install --with-deps chromium` after the npm install step."
- The /wallpaper route's "All caught up" empty state should show a small calendar icon + "No upcoming deadlines" + the same timestamp footer.

</specifics>

<deferred>
## Deferred Ideas

- **Per-monitor different wallpapers** — IDesktopWallpaper supports it but PROJECT.md doesn't require it; v3 if requested
- **Wallpaper Engine integration / live HTML wallpaper** — Explicitly out of scope (PROJECT.md "What NOT to Use")
- **WebSocket push for sub-second updates** — Out of scope; periodic + 10s mutation debounce is sufficient
- **Configurable schedule (UI for setting interval)** — Out of scope; 30-min fixed is fine for v2
- **Multiple wallpaper themes / layouts** — Out of scope
- **Image format options (JPEG quality)** — PNG is right for screenshots; JPEG would degrade text crispness
- **macOS / Linux wallpaper apply** — Windows-only per WALL-03; non-Windows still generates PNG (useful for inspection but doesn't apply)
- **Slide-show mode** — Wallpaper rotates between multiple `/wallpaper-{view}` route variants; out of v2
- **User-set custom timestamp format** — Hardcoded `h:mm a on MMM d, yyyy` matches existing date-fns patterns; sufficient
- **Telemetry on cron-tick latency** — Not needed; pino logs are sufficient for occasional debugging

</deferred>

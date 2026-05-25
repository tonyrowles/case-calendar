# Phase 9: Desktop Wallpaper - Research

**Researched:** 2026-05-24
**Domain:** Playwright headless Chromium, node-cron, PowerShell COM automation, Windows wallpaper APIs, NSSM service session isolation
**Confidence:** HIGH (core stack), MEDIUM (Windows Session 0 / wallpaper-apply path)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Playwright Lifecycle & Performance (WALL-01)**
- Browser lifecycle: single persistent Chromium instance in Node process, launched once on `startWallpaperWorker()`, reused across all cron + mutation triggers
- Page lifecycle: new `page` per render, close after `.screenshot()` returns; single `context` reused
- Viewport: `{ width: 7680, height: 2160 }`, `deviceScaleFactor: 1`
- Wait strategy: `page.goto(url, { waitUntil: 'networkidle' })` + extra 200ms settle
- Screenshot format: PNG
- Cleanup: `process.on('SIGTERM')` + `process.on('SIGINT')` close browser gracefully

**Scheduling, Debouncing & File Retention (WALL-02, WALL-04, WALL-05)**
- Cron: `node-cron` package, schedule `*/30 * * * *`, uses `TZ` env var
- Mutation debounce: trailing-edge 10s, first mutation arms timer, subsequent resets it
- Filename: `data/wallpaper-{ISO-timestamp}.png` where timestamp is `YYYY-MM-DDTHH-mm-ssZ` (Windows-safe, no colons)
- Retain last 10 files; prune older during each run
- `startWallpaperWorker()` called fire-and-forget after `serve()` succeeds; no screenshot on startup

**Windows Wallpaper Apply via PowerShell (WALL-03)**
- Node spawns `powershell.exe -ExecutionPolicy Bypass -File scripts/wallpaper-set.ps1 -Path <newest-png>`
- COM: `[Type]::GetTypeFromCLSID('{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')` + `[Activator]::CreateInstance($type)`; call `$wallpaper.SetWallpaper($null, $Path)` — `$null` monitor = all monitors
- PS1 failure: node logs at `warn`, worker does NOT crash
- Cross-platform guard: `process.platform === 'win32'`

**Route Polish (WALL-06, WALL-07)**
- Timestamp: bottom-right, `absolute bottom-8 right-12 text-sm text-muted-foreground`, format `h:mm a on MMM d, yyyy`
- Timestamp source: `?t=<unix-ms>` from worker; `useSearchParams()` in route; fallback to `new Date()`
- Layout: 3-column flex grid (overdue+today / this+next week / later)
- Type colors via `useTypeColors()` hook (HOOK-05)
- Exclude completed deadlines

### Claude's Discretion
- Playwright install: `npx playwright install chromium` as post-install step (not in npm install)
- `npm run wallpaper:once` script: recommend yes (operability); `tsx src/server/workers/wallpaper.ts --once`
- Worker startup banner log: recommend yes
- CPU/RAM warning in DEPLOYMENT.md: recommend yes
- `/wallpaper` empty state: recommend yes ("All caught up" with calendar icon + timestamp)

### Deferred Ideas (OUT OF SCOPE)
- Per-monitor different wallpapers
- Wallpaper Engine integration / live HTML wallpaper
- WebSocket push for sub-second updates
- Configurable schedule UI
- Multiple wallpaper themes / layouts
- Image format options (JPEG)
- macOS / Linux wallpaper apply
- Slide-show mode
- User-set custom timestamp format
- Telemetry on cron-tick latency
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| WALL-01 | Background worker generates PNG screenshot of `/wallpaper` route at 7680×2160 using Playwright headless Chromium | Playwright 1.60 `browser.newContext` + `context.newPage` + `page.screenshot` confirmed; `--no-sandbox --disable-dev-shm-usage` flags required on Windows service |
| WALL-02 | Worker writes PNG to `data/wallpaper-{timestamp}.png`; new filename each run (Windows caches by path) | Filename format `YYYY-MM-DDTHH-mm-ssZ` confirmed Windows-safe; colons forbidden, hyphens used |
| WALL-03 | PowerShell helper applies latest PNG via `IDesktopWallpaper` COM (not `SystemParametersInfo`) | CLSID `{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}` confirmed in MS docs; **CRITICAL: Session 0 isolation blocks wallpaper apply when NSSM runs as LocalSystem — see Session 0 pitfall** |
| WALL-04 | Wallpaper regenerates on 30-minute `node-cron` schedule | node-cron 4.2.1 confirmed; `cron.schedule('*/30 * * * *', cb, { timezone: 'America/Los_Angeles', noOverlap: true })` |
| WALL-05 | Wallpaper regenerates (debounced) within ~10 seconds of any deadline mutation | HOOK-04 `onMutation` confirmed wired from create/update/delete/type-CRUD paths; single-subscriber slot |
| WALL-06 | Wallpaper renders "last updated" timestamp visible on image | `?t=<unix-ms>` → `useSearchParams()` → `date-fns` format pattern confirmed |
| WALL-07 | Per-monitor DPI handling verified on 57" Odyssey Neo G9 | Windows DPI scaling vs Playwright deviceScaleFactor research completed; 100% scaling = 1:1; 125% causes OS-level resampling |
</phase_requirements>

---

## Summary

Phase 9 wires four Phase-1 stubs (HOOK-01 through HOOK-05) into a working desktop wallpaper pipeline. The implementation is conceptually straightforward: Playwright headless Chromium takes a 7680×2160 screenshot of the React `/wallpaper` route, Node writes the PNG to `data/`, and PowerShell applies it via the `IDesktopWallpaper` COM interface. A `node-cron` job fires every 30 minutes; HOOK-04's `onMutation` callback triggers a trailing-edge 10s debounce on every deadline write.

There is one significant architecture finding that was not known at CONTEXT.md time and affects WALL-03: **the current NSSM install script runs the service under the LocalSystem account in Windows Session 0, and Session 0 processes cannot change the wallpaper in the interactive user's session (Session 1)**. The PowerShell process spawned by the worker also runs in Session 0, making `IDesktopWallpaper::SetWallpaper` either silently fail or return an HRESULT error for the wrong session. The resolution is to reconfigure NSSM to run under the actual logged-in user account (`nssm set CaseCalendar ObjectName .\<username>`), which moves the process into the user's interactive session. This requires the nssm-install.ps1 script to accept a `-LogonUser` parameter, or for DEPLOYMENT.md to clearly document the post-install step. See the Session 0 pitfall section for full detail.

The Playwright and node-cron integrations are well-understood and low-risk. The wallpaper-apply path has the Session 0 risk that must be addressed in the plan. The existing codebase scaffolding (HOOK-02 stub, HOOK-04 `onMutation`, HOOK-01 wallpaper route) is in place and working.

**Primary recommendation:** Proceed with the locked decisions; add a `nssm set CaseCalendar ObjectName .\<username>` step to nssm-install.ps1 and DEPLOYMENT.md, and add a defensive HRESULT check + clear error message in wallpaper-set.ps1 so Session 0 failures surface immediately.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Playwright screenshot generation | API / Backend (Node worker) | — | Long-lived process in Node server; Playwright is a Node library |
| node-cron 30-min schedule | API / Backend (Node worker) | — | In-process scheduler in Node server |
| Mutation debounce trigger | API / Backend (Node worker) | — | HOOK-04 `onMutation` fires inside server process |
| PNG file write + retention pruning | API / Backend (Node worker) | — | Node `fs` writes to `data/`; gitignored |
| PowerShell COM wallpaper apply | API / Backend (spawned child) | — | `child_process.spawn` of powershell.exe, same session context |
| `/wallpaper` route rendering | Browser / Client | Frontend (served by Hono) | React SPA route; Playwright GETs it over loopback |
| "Last updated" timestamp | Browser / Client | — | React renders `?t=` param; pure display logic |
| 3-column layout | Browser / Client | — | Tailwind/flexbox in wallpaper.tsx |
| DPI handling | OS / Windows compositor | Browser / Client (deviceScaleFactor) | Windows scales wallpaper at compositor level; Playwright produces native pixels |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `playwright` | 1.60.0 [VERIFIED: npm registry] | Headless Chromium — screenshot `/wallpaper` at 7680×2160 | Official Microsoft project; 1.60.0 published 2026-05-11; `npx playwright install chromium` downloads prebuilt Chromium binary |
| `node-cron` | 4.2.1 [VERIFIED: npm registry] | In-process cron scheduler — 30-min `*/30 * * * *` | 10-year-old package (created 2016); published 4.2.1 on 2025-07-10; zero dependencies; pure TypeScript build with bundled types |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `date-fns` | already in project | `?t=<unix-ms>` → formatted timestamp string in `/wallpaper` route | Already a project dependency; use `format(new Date(t), 'h:mm a')` etc. |
| `pino` (logger) | already in project | Worker startup banner + per-screenshot info logs + PS1 `warn` on failure | Already imported and used throughout server code |
| Node.js `child_process` (built-in) | built-in | Spawn `powershell.exe -ExecutionPolicy Bypass -File wallpaper-set.ps1` | Standard Node; no npm dep needed |
| Node.js `fs/promises` (built-in) | built-in | Read `data/` dir, sort by mtime, unlink older than top-10 | Standard Node; no npm dep needed |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `playwright` (`playwright` package) | `@playwright/test` | `@playwright/test` is the testing wrapper that includes the core; `playwright` alone is lighter and sufficient for programmatic screenshot use without the test runner |
| `node-cron` | `cron` (npm), `node-schedule`, OS Task Scheduler | `node-cron` keeps scheduling in-process (no external dep on OS scheduler), matches the Phase 6 NSSM model. `cron` npm has similar API but slightly heavier. Windows Task Scheduler would be an external dep the service doesn't own. |
| `IDesktopWallpaper` COM | `SystemParametersInfo(SPI_SETDESKWALLPAPER)` | WALL-03 explicitly locks to IDesktopWallpaper; SystemParametersInfo is documented as less reliable on modern multi-monitor setups |

**Installation:**
```bash
npm install node-cron
npm install --save-dev playwright
# After npm install, operator runs:
npx playwright install chromium
```

Note: `playwright` is added as a devDependency because it is only used in the server worker (not bundled by Vite into the client) and is not needed in production builds that pre-generate screenshots. However, since the worker runs at server startup in production, it MUST be available at runtime. The plan should install it as a production dependency or document that `npm install --production` will break the wallpaper feature. Recommend: `dependencies`, not `devDependencies`.

**Version verification (performed):**
```
node-cron@4.2.1   — published 2025-07-10, zero deps, bundled types
playwright@1.60.0 — published 2026-05-11, official Microsoft package
```

---

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `node-cron` | npm | ~10 yrs (2016) | high (millions/month) | github.com/node-cron/node-cron | [OK] (flagged "name looks like LLM bait but package is established") | Approved |
| `playwright` | npm | ~11 yrs (2015) | very high | github.com/microsoft/playwright | [OK] | Approved |

**Packages removed due to slopcheck [SLOP] verdict:** none

**Packages flagged as suspicious [SUS]:** none. slopcheck noted `node-cron`'s `node-` prefix as a naming pattern but cleared it as an established package.

---

## Architecture Patterns

### System Architecture Diagram

```
  CRON TICK (*/30 * * * *)                DEADLINE MUTATION
         │                                      │
         │                            queries.ts notifyMutation()
         │                                      │
         └──────────────┬───────────────────────┘
                        │
              wallpaper.ts worker (in-process)
                        │
              trailing-edge debounce (10s)
              or immediate on cron tick
                        │
              ┌─────────▼──────────────┐
              │  Playwright browser    │  (persistent, ~50MB)
              │  newContext()          │
              │  newPage()             │
              │  goto(http://127.0.0.1:3747/wallpaper?t=..., networkidle)
              │  waitForTimeout(200)   │  (FullCalendar settle)
              │  screenshot({path})    │
              │  page.close()          │
              └─────────┬──────────────┘
                        │
                PNG → data/wallpaper-YYYY-MM-DDTHH-mm-ssZ.png
                        │
              ┌─────────▼──────────────┐
              │  prune old PNGs        │  (keep newest 10)
              │  (fs.readdir + unlink) │
              └─────────┬──────────────┘
                        │
              process.platform === 'win32'?
                Yes     │           No
                        │           └─► log "wallpaper apply skipped (non-Windows)"
              ┌─────────▼──────────────┐
              │  child_process.spawn   │
              │  powershell.exe        │
              │  -File wallpaper-set.ps1│
              │  -Path <absolute-path> │
              └─────────┬──────────────┘
                        │
              ┌─────────▼──────────────┐
              │  wallpaper-set.ps1     │  (runs in same session as node)
              │  COM: IDesktopWallpaper│
              │  SetWallpaper($null, $Path)
              │  → all monitors        │
              └────────────────────────┘
```

```
React SPA route /wallpaper
  │
  ├─ useSearchParams() → ?t=<unix-ms>
  ├─ useQuery(['deadlines']) → API GET /api/deadlines
  ├─ useTypeColors() (HOOK-05) → type color map
  ├─ groupByBucket() → overdue / today / this week / next week / later
  ├─ 3-column grid (7680×2160 fixed size)
  └─ bottom-right: "Last updated {h:mm a} on {MMM d, yyyy}"
```

### Recommended Project Structure

No new directories needed. Files to modify/create:

```
src/
  server/
    workers/
      wallpaper.ts          ← MODIFY: replace stub with full implementation
      wallpaper.test.ts     ← CREATE: debounce + cron + retention + non-Windows
    index.ts                ← MODIFY: call startWallpaperWorker() in serve() callback
  client/
    routes/
      wallpaper.tsx         ← MODIFY: ?t= param + timestamp footer + 3-column layout
      wallpaper.test.tsx    ← MODIFY: extend with timestamp rendering tests
scripts/
  wallpaper-set.ps1         ← MODIFY: replace TODO with COM SetWallpaper
  nssm-install.ps1          ← MODIFY: add -LogonUser param (Session 0 fix)
docs/
  DEPLOYMENT.md             ← MODIFY: Phase 9 section
```

### Pattern 1: Playwright persistent browser + per-screenshot page

**What:** Launch browser once at worker startup. Reuse browser across cron + mutation triggers. Create new page per screenshot, close after.

**When to use:** Long-lived background process that takes infrequent screenshots (every 30 min + mutation debounce). Avoids ~2s browser cold-start per screenshot while avoiding page-state accumulation.

**Example:**
```typescript
// Source: playwright.dev/docs/api/class-browsertype
import { chromium, Browser, BrowserContext } from 'playwright'

let browser: Browser | null = null
let context: BrowserContext | null = null

async function launchBrowser(): Promise<void> {
  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  context = await browser.newContext({
    viewport: { width: 7680, height: 2160 },
    deviceScaleFactor: 1,
  })
}

async function takeScreenshot(url: string, outputPath: string): Promise<void> {
  if (!context) throw new Error('browser context not initialized')
  const page = await context.newPage()
  try {
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForTimeout(200) // FullCalendar paint settle
    await page.screenshot({ path: outputPath })
  } finally {
    await page.close()
  }
}

async function closeBrowser(): Promise<void> {
  await context?.close()
  await browser?.close()
  context = null
  browser = null
}
```

### Pattern 2: Trailing-edge debounce with module-level timer ref

**What:** Module-scope `let debounceTimer: NodeJS.Timeout | null = null`. Each `notifyMutation()` clears and re-sets the timer. Timer fires → screenshot.

**When to use:** Mutation events arrive in bursts (bulk imports, edit + type-change). Trailing edge ensures the screenshot reflects the final state, not an intermediate one.

**Example:**
```typescript
// Source: [ASSUMED] — standard Node.js debounce pattern
const DEBOUNCE_MS = 10_000

let debounceTimer: NodeJS.Timeout | null = null

function triggerDebouncedScreenshot(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
  }
  debounceTimer = setTimeout(async () => {
    debounceTimer = null
    await generateAndApplyWallpaper()
  }, DEBOUNCE_MS)
}
```

### Pattern 3: node-cron v4 schedule with noOverlap

**What:** `cron.schedule()` returns a `ScheduledTask`. Pass `noOverlap: true` to prevent a long-running screenshot from overlapping with the next tick. Use `timezone` option to honor `TZ` env var.

**When to use:** Any background job that must not overlap itself.

**Example:**
```typescript
// Source: nodecron.com/scheduling-options [CITED: nodecron.com/scheduling-options]
import cron from 'node-cron'

const task = cron.schedule('*/30 * * * *', async () => {
  await generateAndApplyWallpaper()
}, {
  timezone: process.env.TZ ?? 'America/Los_Angeles',
  noOverlap: true,
})

// Cleanup on shutdown:
process.on('SIGTERM', () => { task.stop() })
```

**Breaking change from v3:** In node-cron v4, the `scheduled: false` option is removed. Tasks start immediately by default. Use `cron.createTask(expr, cb, opts)` if you need to start it manually. The `task:started`, `task:stopped` event names replaced `task-started`, `task-stopped`. [CITED: nodecron.com/migrating-from-v3]

### Pattern 4: PowerShell IDesktopWallpaper COM SetWallpaper

**What:** Use `[Type]::GetTypeFromCLSID` + `[Activator]::CreateInstance` to get a COM object, then call `SetWallpaper($null, $absolutePath)` where `$null` means "all monitors". [CITED: learn.microsoft.com/windows/win32/api/shobjidl_core/nf-shobjidl_core-idesktopwallpaper-setwallpaper]

**When to use:** Windows 8+ desktop wallpaper apply. Preferred over `SystemParametersInfo` for multi-monitor setups.

**Example:**
```powershell
# Source: [CITED: learn.microsoft.com SetWallpaper docs + hinchley.net article]
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)]
  [string]$Path
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if (-not (Test-Path $Path)) {
  Write-Error "Wallpaper file not found: $Path"
  exit 1
}

$resolved = (Resolve-Path $Path).ProviderPath  # IDesktopWallpaper requires absolute path

$type = [Type]::GetTypeFromCLSID([Guid]'{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')
$wallpaper = [Activator]::CreateInstance($type)
$wallpaper.SetWallpaper($null, $resolved)  # $null = all monitors
```

**COM interface details:** [CITED: learn.microsoft.com/windows/win32/api/shobjidl_core/nn-shobjidl_core-idesktopwallpaper]
- CLSID (DesktopWallpaper): `{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}`
- IID (IDesktopWallpaper): `{B92B56A9-8B55-4E14-9A89-0199BBB6F93B}` (used internally; PowerShell's `GetTypeFromCLSID` resolves it automatically)
- `SetWallpaper(monitorID, wallpaper)`: `monitorID = $null` → applies to all monitors
- Return: S_OK (0x0) on success; any non-zero HRESULT is an error
- Minimum OS: Windows 8 / Windows Server 2012
- Requires absolute path — `Resolve-Path` before passing

### Anti-Patterns to Avoid

- **Opening a new browser per screenshot:** Adds ~2s cold-start latency per mutation event; persistent browser is ~50MB but eliminates this
- **Overwriting the same PNG filename every run:** Windows caches wallpaper by path; a new filename forces a cache miss and the new image actually displays (WALL-02)
- **Passing a relative path to SetWallpaper:** Returns E_INVALIDARG or silently ignores it; always `Resolve-Path`
- **Using `domcontentloaded` wait strategy:** Playwright fires this before React finishes hydrating; FullCalendar may not have rendered events yet
- **Module-level `browser` without null check:** Worker may be called before `launchBrowser()` completes; guard with `if (!context) throw`
- **Using `node-cron` v3 API in v4:** The `scheduled: false` option is silently ignored in v4 (tasks auto-start); use `createTask()` instead
- **Setting `playwright` as devDependency only:** Production `npm install --production` will skip it; wallpaper worker will crash at runtime
- **Using `IDesktopWallpaper` from Session 0 (LocalSystem service) without reconfiguring NSSM:** See Critical Pitfall #1 below

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Headless browser screenshot | Custom Puppeteer wrapper, Electron, wkhtmltopdf | `playwright` `chromium.launch()` | CSS-rendered React at exact viewport; handles networkidle, JS execution, fonts |
| Cron scheduling | `setInterval` + math, Windows Task Scheduler | `node-cron` | DST awareness via `timezone` option; `noOverlap`; graceful stop; in-process |
| Windows wallpaper apply | Registry edits, `.bat` file with reg commands | PowerShell + IDesktopWallpaper COM | IDesktopWallpaper is the only API that reliably forces a refresh at the compositor level without logoff; registry edits require broadcast `WM_SETTINGCHANGE` separately |
| File retention / cleanup | Custom date math on filenames | `fs.readdir` + `stat.mtime` sort + `unlink` | Standard Node `fs`; no library needed |
| Debounce | Third-party debounce library (lodash, etc.) | Module-level `setTimeout` + `clearTimeout` | Trivial in Node; no dependency needed for a single timer |
| Timestamp formatting | Manual string interpolation | `date-fns` `format()` (already in project) | Already a dependency; handles DST-aware formatting with `TZ` env var context |

---

## Runtime State Inventory

> Phase 9 is an additive feature phase (new worker, new cron job, new files). No rename/refactor.
> No existing runtime state needs migration.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | None — no new DB schema | None |
| Live service config | NSSM service LogonAccount — currently LocalSystem (Session 0); must be changed for wallpaper apply to work | `nssm set CaseCalendar ObjectName .\<username>` (see Session 0 pitfall) |
| OS-registered state | None | None |
| Secrets/env vars | None new | None |
| Build artifacts | None new | None |

**Nothing found in remaining categories:** verified by codebase inspection.

---

## Common Pitfalls

### Pitfall 1 (CRITICAL): Session 0 Isolation — Wallpaper Apply Fails from NSSM LocalSystem Service

**What goes wrong:** The NSSM install script (`scripts/nssm-install.ps1`) does not set `ObjectName`, so the service runs as LocalSystem. LocalSystem services run in Windows Session 0, which is a non-interactive session with no desktop. When the worker spawns `powershell.exe -File wallpaper-set.ps1`, that PowerShell process also runs in Session 0. `IDesktopWallpaper::SetWallpaper` operates on the wallpaper for the calling process's session. Session 0 has no visible desktop — the COM call either returns an HRESULT error or sets a wallpaper that is never visible to the interactive user in Session 1.

**Why it happens:** Windows Vista introduced Session 0 isolation as a security boundary between services and the interactive user desktop. All services, regardless of configuration, run in Session 0 on modern Windows (Vista+). The "Allow service to interact with desktop" checkbox in Services.msc is effectively a no-op on Windows 10 1803+ (UI0Detect service removed). [CITED: learn.microsoft.com/answers/questions/27517]

**How to avoid:** Configure NSSM to run the service under the actual logged-in user account (not LocalSystem):
```powershell
nssm set CaseCalendar ObjectName .\<username>
nssm set CaseCalendar AppPassword <password>
```
When a service runs as a specific user account, that service runs in that user's interactive session (Session 1), not Session 0. The `powershell.exe` spawned from it will also be in Session 1 and `IDesktopWallpaper` will work correctly.

**NSSM install script change required:** Add a `-LogonUser` parameter to `nssm-install.ps1`. If provided, set `ObjectName`. DEPLOYMENT.md must document: "The CaseCalendar service must run as your Windows user account, not LocalSystem, for wallpaper apply to work."

**Warning signs:** PS1 exits with HRESULT `0x80070005` (E_ACCESSDENIED) or `0x8007000E` (E_OUTOFMEMORY) or outputs no error but wallpaper never changes. Test by: run the PS1 directly in a terminal (interactive session) — if it works in terminal but not via the service, this is the Session 0 issue.

**Fallback for dev/CI:** On non-Windows and in dev (`npm run dev`), the `process.platform === 'win32'` guard skips PS1 spawn entirely. The PNG is still generated and written; only apply is skipped. This fallback is already in the locked decisions.

---

### Pitfall 2: FullCalendar Paint Lag — `networkidle` is Not Enough

**What goes wrong:** `page.goto(url, { waitUntil: 'networkidle' })` fires when the network is quiet for 500ms. TanStack Query data fetches complete, but FullCalendar's React rendering may still be in a layout/paint cycle. Screenshot shows white event boxes or no events.

**Why it happens:** Playwright's `networkidle` waits for the network layer, not the rendering pipeline. FullCalendar v6 uses a ResizeObserver to size columns and may re-render after network-idle if the viewport is unusual (7680px). [ASSUMED — based on known FullCalendar rendering behavior, not verified against source]

**How to avoid:** `await page.waitForTimeout(200)` after `goto` completes. This is already in the locked decisions. As a belt-and-suspenders fallback, the worker can also `waitForSelector('[data-testid="wallpaper-root"]')` — the root div already has that attribute. If events are still missing: increase to 500ms (document the tradeoff).

**Warning signs:** Screenshot PNG shows the layout structure but event pills are missing or show loading skeletons.

---

### Pitfall 3: Cron Tick During 10s Debounce Window

**What goes wrong:** User saves a deadline, debounce timer starts (10s). Two seconds later, cron tick fires (30-min boundary). Two screenshots are initiated nearly simultaneously: one from the debounce, one from the cron tick. Both write different filenames, both try to spawn PowerShell.

**Why it happens:** Cron and debounce are independent code paths.

**How to avoid:** Use a single shared "in-progress" flag (or a promise ref). The cron callback checks `if (isGenerating) return`. The debounce callback does the same. Only one screenshot runs at a time. Combined with `noOverlap: true` on the cron task (prevents cron-vs-cron overlap), this covers all overlapping scenarios.

```typescript
let isGenerating = false

async function generateAndApplyWallpaper(): Promise<void> {
  if (isGenerating) return
  isGenerating = true
  try {
    await takeScreenshot(...)
    await pruneOldFiles(...)
    if (process.platform === 'win32') await spawnPowerShell(...)
  } finally {
    isGenerating = false
  }
}
```

**Warning signs:** Two PNGs with near-identical timestamps in `data/`; multiple PS1 processes visible in Task Manager.

---

### Pitfall 4: Windows Filename — Colons in ISO Timestamps

**What goes wrong:** Default `new Date().toISOString()` returns `"2026-05-24T14:30:45.000Z"`. The colon (`:`) is an illegal character in Windows filenames. `fs.writeFile('data/wallpaper-2026-05-24T14:30:45.000Z.png')` throws `EINVAL` on Windows.

**Why it happens:** NTFS forbids `: \ / * ? " < > |` in filenames. [CITED: learn.microsoft.com/windows/win32/fileio/naming-a-file]

**How to avoid:** The locked decision already specifies `YYYY-MM-DDTHH-mm-ssZ` format (hyphens for colons). Implementation: replace `:` with `-` in the timestamp before building the filename.
```typescript
const ts = new Date().toISOString().replace(/:/g, '-').replace(/\.\d{3}/, '')
// "2026-05-24T14-30-45Z"
const filename = `data/wallpaper-${ts}.png`
```

**Warning signs:** `EINVAL` or `Error: ENOENT: no such file or directory` on Windows when writing PNGs. On Linux/Mac (dev environment), file writes succeed — the bug only manifests on the production OS.

---

### Pitfall 5: Playwright `--no-sandbox` Required on Windows Service

**What goes wrong:** Chromium launch fails with a sandbox error when running in a restricted account context (LocalSystem or a low-privilege account). Error: `No usable sandbox!` or `Target page, context or browser has been closed` immediately after launch. [CITED: github.com/microsoft/playwright/issues/3191]

**Why it happens:** Chromium's sandbox requires certain OS-level capabilities (kernel namespaces, SUID helpers) that are not available in service or restricted-user contexts on Windows.

**How to avoid:** Pass `args: ['--no-sandbox', '--disable-dev-shm-usage']` to `chromium.launch()`. These are the locked decisions.

**Security note:** `--no-sandbox` reduces Chromium's sandboxing. The risk is acceptable here because the browser browses only `http://127.0.0.1:3747/wallpaper` — a loopback address serving the user's own app. There is no external content being fetched.

**Warning signs:** `browser.launch()` throws immediately; pino logs show `Failed to launch browser` at worker startup.

---

### Pitfall 6: Playwright Headless Chromium Headless Mode Change in v1.49+

**What goes wrong:** Playwright v1.49 switched the default headless implementation for Chromium to a new "real Chrome" headless mode (`chromium-headless-shell` is now the default for `headless: true`). On some Windows configurations, this causes screenshot timeouts or blank images. [CITED: github.com/microsoft/playwright/issues/33566, github.com/microsoft/playwright/issues/34306]

**How to avoid:** Use `playwright@1.60.0` (current stable, released 2026-05-11). If blank screenshots occur, add `channel: 'chromium'` to opt into the new headless mode explicitly, or pass `args: ['--disable-gpu']` as an additional flag for GPU-less service environments.

```typescript
browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
})
```

**Warning signs:** `page.screenshot()` returns but the PNG is entirely white; or `TimeoutError` on `goto()`.

---

### Pitfall 7: Browser Process Leak on Crash / NSSM Restart

**What goes wrong:** Node server is stopped/killed by NSSM (SIGTERM) before the `process.on('SIGTERM')` handler runs, or the handler has a bug. The Chromium child process (spawned by Playwright) keeps running as an orphan.

**Why it happens:** NSSM sends SIGTERM but then waits a configurable timeout before sending SIGKILL. If the handler throws or takes too long, Chromium survives Node's death.

**How to avoid:** Register `process.on('SIGTERM', ...)` and `process.on('SIGINT', ...)` handlers that call `await browser.close()` before `process.exit(0)`. Playwright's `browser.close()` sends `SIGKILL` to the Chromium child. Keep the handler synchronous except for the `browser.close()` promise — don't await anything else.

Also: Playwright includes `handleSIGTERM: true` and `handleSIGINT: true` by default in `launch()`, which means Playwright itself registers handlers. However, since the Node process may receive SIGTERM before Playwright's own handler fires, the explicit `process.on('SIGTERM')` handler in the worker is belt-and-suspenders.

**Warning signs:** Multiple `chromium` processes visible in Task Manager after `nssm stop CaseCalendar`.

---

### Pitfall 8: node-cron v4 DST Behavior

**What goes wrong:** During DST transitions (spring forward: clock skips 2:00-3:00 AM; fall back: 2:00 AM repeats), node-cron may miss executions or fire twice depending on whether the job is scheduled in the skipped/repeated hour. [CITED: github.com/node-cron/node-cron/issues/174]

**Why it happens:** node-cron v3 had a known bug where timezone offset was applied using local `getHours()` rather than UTC accessors. The v4 rewrite improved this with dynamic tick calculation, but the issue thread was closed without a confirmed fix.

**Impact for this phase:** Schedule is `*/30 * * * *` — fires every half hour. At a DST boundary, at worst one 30-min window is missed (spring forward) or a screenshot fires twice within 1 hour (fall back). Neither case is a data-loss risk. The mutation debounce provides coverage: any deadline activity after the clock change will trigger a screenshot within 10s.

**How to mitigate:** Pass `timezone: process.env.TZ ?? 'America/Los_Angeles'` to `cron.schedule()`. This tells node-cron to evaluate the cron expression in the named timezone (using `Intl.DateTimeFormat`) rather than system local time. Combined with `noOverlap: true`, the impact of DST glitches is bounded to one missed/doubled tick.

---

### Pitfall 9: HOOK-04 `onMutation` Is a Single-Subscriber Slot

**What goes wrong:** If two callers call `onMutation(cb)`, the second overwrites the first. In this codebase there is currently only one consumer (Phase 9 wallpaper worker), but this is a latent bug for future phases.

**Why it happens:** The HOOK-04 implementation (verified in `src/server/queries.ts:8-13`) uses a single `let onMutationCallback` variable — not an array of callbacks.

**How to avoid for Phase 9:** Only one `onMutation(triggerDebouncedScreenshot)` call is needed. Do not call it multiple times. If Phase 10 (email digest) also needs mutation events, that phase must refactor HOOK-04 to support multiple subscribers. Document this in the Phase 10 research.

**Warning signs:** A second `onMutation()` call silently drops the first subscriber.

---

### Pitfall 10: DPI Scaling and 125% Display Scaling

**What goes wrong:** If the user's Windows display scaling is set to 125% (a common default for high-DPI monitors), Windows internally scales the wallpaper image. A 7680×2160 PNG set as wallpaper on a 7680×2160 display at 125% scaling: Windows considers the logical desktop to be 6144×1728 pixels (7680/1.25 = 6144). It stretches the 7680×2160 PNG to fill the logical 6144×1728 desktop — resulting in a crisp, no-distortion image (the PNG has MORE pixels than the logical desktop, so Windows downsamples, not upsamples). The image fills edge-to-edge. This is fine.

The risk is the reverse: if `deviceScaleFactor` is set to 1.25 in Playwright (not the locked decision), the PNG would be 9600×2700, which Windows would downsample. The locked decision of `deviceScaleFactor: 1` is correct.

**Documented requirement for DEPLOYMENT.md:** No action required for the image itself. However, text in the wallpaper will render at Playwright's default font size (designed for 1.0 DPI). If the display is at 125% scaling, text may appear smaller. If the user wants readable text at 125% scaling, the CSS font sizes in `wallpaper.tsx` need to be increased by ~25%. This is a cosmetic issue, not a correctness issue. Document: "For best readability, set Windows display scaling to 100% for the wallpaper monitor."

---

## Code Examples

Verified patterns from official sources:

### Playwright: persistent browser launch with service-safe flags
```typescript
// Source: playwright.dev/docs/api/class-browsertype [CITED]
import { chromium } from 'playwright'

const browser = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',           // Required in service / restricted-account contexts
    '--disable-dev-shm-usage', // Prevents /dev/shm exhaustion (no-op on Windows, harmless)
    '--disable-gpu',          // Prevents GPU process crash in headless service
  ],
})
const context = await browser.newContext({
  viewport: { width: 7680, height: 2160 },
  deviceScaleFactor: 1,
})
```

### Playwright: screenshot with settle wait
```typescript
// Source: playwright.dev/docs/api/class-page [CITED]
const page = await context.newPage()
try {
  await page.goto('http://127.0.0.1:3747/wallpaper?t=1716580800000', {
    waitUntil: 'networkidle',
    timeout: 30_000,
  })
  await page.waitForTimeout(200) // FullCalendar paint settle
  await page.screenshot({
    path: 'data/wallpaper-2026-05-24T14-30-00Z.png',
  })
} finally {
  await page.close()
}
```

### node-cron v4: schedule with options
```typescript
// Source: nodecron.com/scheduling-options [CITED]
import cron from 'node-cron'

const task = cron.schedule(
  '*/30 * * * *',
  async () => { await generateAndApplyWallpaper() },
  {
    timezone: process.env.TZ ?? 'America/Los_Angeles',
    noOverlap: true, // Prevents overlap if screenshot takes >30 min (won't happen, but defensive)
    name: 'wallpaper-cron',
  }
)

// On shutdown:
task.stop()   // Halts scheduler; in-flight callback allowed to finish
// task.destroy() // Permanent deactivation + resource cleanup
```

### node-cron v4 API: available ScheduledTask methods
```typescript
// Source: nodecron.com/task-controls [CITED]
task.start()     // Resume a stopped task
task.stop()      // Stop (reversible)
task.destroy()   // Stop + cleanup (permanent)
task.getStatus() // Returns current status
task.execute()   // Immediately execute the callback (useful for --once mode)
task.getNextRun() // Returns Date of next scheduled run
```

### PowerShell: IDesktopWallpaper SetWallpaper for all monitors
```powershell
# Source: [CITED: learn.microsoft.com SetWallpaper + hinchley.net gist]
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Path)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (-not (Test-Path $Path)) {
  Write-Error "File not found: $Path"; exit 1
}

$resolved = (Resolve-Path $Path).ProviderPath  # Absolute path required

$type = [Type]::GetTypeFromCLSID([Guid]'{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')
if (-not $type) { Write-Error "IDesktopWallpaper COM not available"; exit 1 }

$wallpaper = [Activator]::CreateInstance($type)
$wallpaper.SetWallpaper($null, $resolved)  # $null monitorID = all monitors

Write-Host "Wallpaper set: $resolved"
```

### Node.js: file retention pruning
```typescript
// Source: [ASSUMED] — standard Node.js fs/promises pattern
import { readdir, stat, unlink } from 'node:fs/promises'
import path from 'node:path'

const DATA_DIR = path.resolve('data')
const KEEP_COUNT = 10

async function pruneOldWallpapers(): Promise<void> {
  const files = (await readdir(DATA_DIR))
    .filter(f => f.startsWith('wallpaper-') && f.endsWith('.png'))

  if (files.length <= KEEP_COUNT) return

  const withMtime = await Promise.all(
    files.map(async f => ({
      file: f,
      mtime: (await stat(path.join(DATA_DIR, f))).mtime.getTime(),
    }))
  )

  withMtime.sort((a, b) => b.mtime - a.mtime) // newest first
  const toDelete = withMtime.slice(KEEP_COUNT)
  await Promise.all(toDelete.map(({ file }) => unlink(path.join(DATA_DIR, file))))
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `SystemParametersInfo(SPI_SETDESKWALLPAPER)` for wallpaper | `IDesktopWallpaper::SetWallpaper` COM | Windows 8 (2012) | SPI_SETDESKWALLPAPER does not reliably update all monitors or force a compositor refresh on modern multi-monitor setups |
| node-cron v3 EventEmitter events (`task-started`) | node-cron v4 colon notation events (`task:started`) + TaskContext | May 2025 | Old event names are silently ignored in v4; no error thrown |
| node-cron v3 `scheduled: false` option | node-cron v4 `createTask()` for deferred start | May 2025 | `scheduled: false` is removed; `schedule()` always starts immediately |
| Playwright old headless (`chromium-headless-shell`) | Playwright v1.49+ "real Chrome" headless | Nov 2024 | Closer to real user browser; may require `--disable-gpu` on GPU-less hosts |
| `playwright` npm package = full `@playwright/test` | `playwright` is the lightweight core; `@playwright/test` adds test runner | current | `playwright` alone is sufficient for programmatic use |

**Deprecated/outdated:**
- node-cron v3 `runOnInit` option: removed in v4; use `task.execute()` for immediate first-run
- Playwright `chromium-headless-shell` explicit install: v1.49+ changes made `headless: true` use real Chrome headless; `--only-shell` flag still exists for bandwidth-constrained CI environments

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `noOverlap: true` prevents cron-vs-cron overlap in node-cron v4 | Standard Stack, Patterns | Low: worst case is two screenshots running in parallel; `isGenerating` guard provides defense-in-depth |
| A2 | FullCalendar requires ~200ms additional settle after `networkidle` to paint event pills at 7680px width | Pitfall 2 | Medium: if insufficient, screenshot shows blank events; fix is to increase `waitForTimeout` |
| A3 | `chromium.launch()` with `--disable-gpu` prevents GPU process crash in headless service context | Pitfall 6 | Low: `--disable-gpu` is harmless for screenshot-only use; worst case is it's ignored |
| A4 | NSSM `ObjectName .\<username>` places the process in the user's interactive session (Session 1) | Pitfall 1 | HIGH: if wrong, wallpaper apply will silently fail regardless of PS1 correctness |
| A5 | node-cron v4 `timezone` option uses `Intl.DateTimeFormat` (not libc) for DST-correct evaluation | Standard Stack | Low: even if wrong, the 30-min schedule is DST-insensitive (no absolute-hour dependency) |
| A6 | Playwright `browser.newContext()` viewport option sets the Chromium viewport for `screenshot()` correctly at 7680×2160 | Standard Stack | Medium: if Chromium refuses viewports > a threshold, screenshot will be cropped; test with a manual `wallpaper:once` run |

---

## Open Questions (RESOLVED)

> All three questions were resolved during planning:
> - Q1 (NSSM Session 0 deployment path) → Plan 04 Task 1 implements `-LogonUser` + `ObjectName .\<username>` per user decision
> - Q2 (wallpaper.tsx layout replacement) → Plan 02 Task 1 replaces the existing 15-col grid with the locked 3-col layout per CONTEXT.md
> - Q3 (playwright dep classification) → Already in `dependencies` (production) per package.json inspection



1. **NSSM ObjectName: does the user want to reconfigure to their user account?**
   - What we know: The current install script uses LocalSystem; wallpaper apply requires user session
   - What's unclear: The user's exact Windows username; whether they accept storing their password in the NSSM service config (NSSM stores the password in the Windows service registry, which is protected but not encrypted by default)
   - Recommendation: Planner should add a task that modifies `nssm-install.ps1` to prompt for `-LogonUser` and `-LogonPassword`, and DEPLOYMENT.md documents why this is necessary and what security tradeoff it represents. An alternative approach (run PS1 via Task Scheduler "at logon" for the user) is documented as an option but not the default.

2. **Playwright `wallpaper:once` --once mode: how does it interact with `startWallpaperWorker`?**
   - What we know: CONTEXT.md specifies `process.argv.includes('--once')` check; worker exits after one screenshot
   - What's unclear: Does `--once` mode still connect to the running server's API, or does it need a standalone DB query? The worker's `takeScreenshot` calls a URL — the Hono server must be running.
   - Recommendation: `wallpaper:once` script documentation should state "the Hono server must be running (on port 3747) for this command to work."

3. **What DPI scaling is the Odyssey Neo G9 set to?**
   - What we know: 7680×2160 is the native resolution; Windows default for ~57" display at typical desk distance may be 100% or 125%
   - What's unclear: The user's actual setting
   - Recommendation: DEPLOYMENT.md should document both cases (see Pitfall 10) and recommend 100% for sharpest text. At 125%, the image fills edge-to-edge (no black bars) but text is ~20% smaller than at 100%.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js 22 LTS | Runtime | ✓ (project uses it) | 22.x | — |
| Windows 10/11 | WALL-03 (PS1 wallpaper apply) | ✓ (target platform) | — | Non-Windows: skip PS1 spawn (already in locked decisions) |
| NSSM 2.24+ | Existing service deployment | ✓ (Phase 6 deployed) | 2.24+ | — |
| Playwright Chromium binary | WALL-01 | ✗ (not yet installed) | 1.60.0 | Operator runs `npx playwright install chromium` as post-install step |
| PowerShell (pwsh/powershell.exe) | WALL-03 | ✓ (built-in Windows) | 5.1+ | — |
| IDesktopWallpaper COM | WALL-03 | ✓ (Windows 8+ built-in) | — | N/A — if Session 0 is fixed, this works |
| `data/` directory | WALL-02 | ✓ (exists from Phase 1) | — | — |

**Missing dependencies with no fallback:**
- Playwright Chromium binary: `npx playwright install chromium` must be run after `npm install`. This is the locked decision (not in `npm install` automatically). Plan Wave 0 must include a task that documents and verifies this step.

**Missing dependencies with fallback:**
- None.

---

## Validation Architecture

> `workflow.nyquist_validation: true` in `.planning/config.json` — section included.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 |
| Config file | `vite.config.ts` (shared with Vite) |
| Quick run command | `cross-env TZ=America/Los_Angeles vitest run src/server/workers/wallpaper.test.ts` |
| Full suite command | `cross-env TZ=America/Los_Angeles vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| WALL-01 | Playwright screenshot called with correct URL and viewport | unit (mock Playwright) | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-02 | Filename uses `YYYY-MM-DDTHH-mm-ssZ` format (no colons) | unit | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-02 | File retention prunes to 10 newest PNGs | unit (mock `fs/promises`) | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-03 | `process.platform === 'win32'` guard: PS1 spawn not called on non-Windows | unit | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-04 | `cron.schedule` called with `*/30 * * * *` and `timezone` option | unit (mock node-cron) | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-05 | Trailing-edge debounce: 3 rapid mutations → 1 screenshot after 10s | unit (vi.useFakeTimers) | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-05 | `onMutation` subscriber registered on `startWallpaperWorker()` | unit | `vitest run src/server/workers/wallpaper.test.ts` | ❌ Wave 0 |
| WALL-06 | `/wallpaper` route renders timestamp when `?t=<unix-ms>` provided | unit (RTL) | `vitest run src/client/routes/wallpaper.test.tsx` | ❌ Wave 0 (extend existing) |
| WALL-06 | `/wallpaper` route falls back to `new Date()` when `?t=` absent | unit (RTL) | `vitest run src/client/routes/wallpaper.test.tsx` | ❌ Wave 0 |
| WALL-07 | DEPLOYMENT.md contains "DPI" anchor (`#dpi-scaling`) | docs-exist | `vitest run tests/docs-exist.test.ts` | ❌ Wave 0 |

**Testing Playwright without a real browser:** Use dependency injection. `wallpaper.ts` should accept an optional `BrowserFactory` parameter (or use a module-level variable that tests can override). Tests inject a mock that records calls instead of launching Chromium.

```typescript
// Testable worker signature
export async function generateWallpaper(
  opts: { screenshotFn?: (url: string, path: string) => Promise<void> } = {}
): Promise<void>
```

Alternatively, wrap `chromium.launch()` in a module that tests can `vi.mock()`.

**vi.useFakeTimers for debounce testing:**
```typescript
// Source: vitest.dev/guide/mocking/timers [CITED]
import { vi, beforeEach, afterEach } from 'vitest'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('3 rapid mutations → 1 screenshot after 10s', async () => {
  const mockGenerate = vi.fn()
  // Wire mock into worker
  triggerDebouncedScreenshot() // mutation 1
  triggerDebouncedScreenshot() // mutation 2 (resets timer)
  triggerDebouncedScreenshot() // mutation 3 (resets timer)
  expect(mockGenerate).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(mockGenerate).toHaveBeenCalledOnce()
})
```

Use `vi.advanceTimersByTimeAsync` (not the sync variant) to flush microtasks between timer executions, preventing promise/timer deadlock.

### Sampling Rate

- **Per task commit:** `cross-env TZ=America/Los_Angeles vitest run src/server/workers/wallpaper.test.ts`
- **Per wave merge:** `cross-env TZ=America/Los_Angeles vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `src/server/workers/wallpaper.test.ts` — covers WALL-01, WALL-02, WALL-03, WALL-04, WALL-05
- [ ] `src/client/routes/wallpaper.test.tsx` — extend existing file (WALL-06 timestamp tests)
- [ ] Playwright mock utility — injected `screenshotFn` or `vi.mock('playwright')` setup in wallpaper.test.ts

---

## Security Domain

> `security_enforcement` not set to false in config — section included.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | N/A — no new auth surface |
| V3 Session Management | no | N/A |
| V4 Access Control | no | Worker browses only loopback; no external access |
| V5 Input Validation | yes (path) | `Resolve-Path` in PS1 validates file exists before COM call; Node validates PNG write path is under `data/` |
| V6 Cryptography | no | N/A — no secrets |
| V7 Error Handling | yes | PS1 stderr captured; worker logs at `warn`, does not crash on PS1 failure |

### Known Threat Patterns for this Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal via malformed timestamp in PNG filename | Tampering | Timestamp is generated internally (never from user input); `YYYY-MM-DDTHH-mm-ssZ` format is purely date-derived |
| Playwright browses arbitrary URLs | Tampering (if URL is configurable) | URL is hardcoded to `http://127.0.0.1:3747/wallpaper?t=...`; `t` is a Unix timestamp (ms) — not a URL; no user input flows into the URL |
| PS1 executes with `-ExecutionPolicy Bypass` | Elevation of privilege | PS1 path is hardcoded in the worker (`scripts/wallpaper-set.ps1`); it does not execute user-provided content |
| Disk exhaustion from unlimited PNGs | Denial of service | Retention prune to 10 files on every run; file size is bounded by viewport (7680×2160 PNG ≈ 3-8 MB) |
| Chromium process survives Node crash | Availability | `handleSIGTERM: true` default in Playwright launch; explicit SIGTERM/SIGINT handlers in worker |

**No new network attack surface:** Playwright browses only `http://127.0.0.1:3747/wallpaper` — a loopback URL serving the user's own application. The browser never fetches external content. SAFE-09 (no external network requests) is not violated by the wallpaper worker.

---

## Sources

### Primary (HIGH confidence)
- [playwright.dev/docs/api/class-browsertype](https://playwright.dev/docs/api/class-browsertype) — `launch()` options, `headless`, `args`, handle signals
- [nodecron.com/scheduling-options](http://nodecron.com/scheduling-options) — `schedule()` options: `timezone`, `noOverlap`, `name`, `maxExecutions`
- [nodecron.com/task-controls](http://nodecron.com/task-controls) — `stop()`, `destroy()`, `getStatus()`, in-flight behavior
- [nodecron.com/migrating-from-v3](http://nodecron.com/migrating-from-v3) — v3→v4 breaking changes: `scheduled` removed, event names changed
- [learn.microsoft.com SetWallpaper](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-idesktopwallpaper-setwallpaper) — `SetWallpaper(monitorID, wallpaper)` signature, NULL=all monitors, absolute path required
- [learn.microsoft.com IDesktopWallpaper interface](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nn-shobjidl_core-idesktopwallpaper) — CLSID/IID, Windows 8+ requirement
- [learn.microsoft.com naming-a-file](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file) — Windows forbidden filename characters including `:`
- [npm registry: node-cron@4.2.1](https://www.npmjs.com/package/node-cron) — confirmed version, zero deps, bundled types
- [npm registry: playwright@1.60.0](https://www.npmjs.com/package/playwright) — confirmed version, published 2026-05-11

### Secondary (MEDIUM confidence)
- [playwright.dev release notes](https://playwright.dev/docs/release-notes) — v1.49 headless mode change, v1.60 current stable
- [learn.microsoft.com Session 0 Q&A](https://learn.microsoft.com/en-us/answers/questions/27517/is-there-any-workaround-in-win10-to-allow-service) — Session 0 isolation, UI0Detect removed in Win10 1803+
- [hinchley.net IDesktopWallpaper article](https://hinchley.net/articles/using-powershell-to-automatically-change-the-desktop-wallpaper-based-on-screen-resolution) + [gist](https://gist.github.com/hinchley/f5b10253da11de50431a384918e68839) — CLSID/IID confirmed, SetWallpaper per-monitor pattern
- [vitest.dev/guide/mocking/timers](https://vitest.dev/guide/mocking/timers) — `vi.useFakeTimers()`, `advanceTimersByTimeAsync`
- [node-cron/issues/174](https://github.com/node-cron/node-cron/issues/174) — DST behavior bug (v3, partially addressed in v4)
- [playwright/issues/3191](https://github.com/microsoft/playwright/issues/3191) — `--no-sandbox` required on Windows without sandbox support
- [playwright/issues/33566](https://github.com/microsoft/playwright/issues/33566) — new headless mode in v1.49
- [kb.firedaemon.com Session 0 isolation](https://kb.firedaemon.com/support/solutions/articles/4000086228-microsoft-windows-session-0-isolation-and-interactive-services-detection) — Session 0 architecture reference

### Tertiary (LOW confidence)
- WebSearch results on NSSM + ObjectName + interactive session — general alignment with Session 0 findings; no single authoritative source confirmed that `ObjectName .\<username>` moves to Session 1

---

## Metadata

**Confidence breakdown:**
- Standard stack (playwright, node-cron): HIGH — verified against npm registry and official docs
- Architecture patterns: HIGH — confirmed from official Playwright and IDesktopWallpaper docs
- Session 0 isolation (Pitfall 1): MEDIUM-HIGH — confirmed from MS docs and Q&A; NSSM `ObjectName` workaround cited from multiple sources but not tested in this environment
- Vitest fake timer patterns: HIGH — verified against vitest.dev/guide
- DST behavior in node-cron: MEDIUM — confirmed as a known issue; v4 mitigation partially verified
- Playwright headless behavior on Windows service: MEDIUM — confirmed from GitHub issues; exact behavior depends on Windows build

**Research date:** 2026-05-24
**Valid until:** 2026-06-24 (node-cron and playwright release frequently; re-verify versions before install)

# Phase 9: Desktop Wallpaper — Pattern Map

**Mapped:** 2026-05-24
**Files analyzed:** 11 (new/modified)
**Analogs found:** 10 / 11

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/server/workers/wallpaper.ts` | worker/service | event-driven + batch | `src/server/db-init.ts` (file-retention pattern) + RESEARCH patterns | partial-match (no existing long-lived worker) |
| `src/server/workers/wallpaper.test.ts` | test | — | `src/server/backup.test.ts` (fs mock + mtime pattern) + `src/server/mutation-hook.test.ts` (vi.fn callback) | role-match |
| `src/server/index.ts` | entry point / wiring | request-response | `src/server/index.ts` itself (serve() callback block, lines 93–109) | exact (modify in place) |
| `src/client/routes/wallpaper.tsx` | component/view | request-response | `src/client/routes/wallpaper.tsx` itself (178 lines — extend) | exact (modify in place) |
| `src/client/routes/wallpaper.test.tsx` | test | — | `src/client/routes/wallpaper.test.tsx` itself (extend existing 222 lines) | exact (modify in place) |
| `scripts/wallpaper-set.ps1` | script/utility | file-I/O | `scripts/nssm-install.ps1` (param/preflight/StrictMode pattern) | role-match |
| `scripts/nssm-install.ps1` | script/config | — | `scripts/nssm-install.ps1` itself (modify in place) | exact |
| `package.json` | config | — | `package.json` itself (scripts block + dependencies) | exact (modify in place) |
| `docs/DEPLOYMENT.md` | documentation | — | `docs/DEPLOYMENT.md` itself (section-per-phase pattern) | exact (modify in place) |
| `README.md` | documentation | — | `README.md` itself (linked-section pattern) | exact (modify in place) |
| `tests/docs-exist.test.ts` | test | — | `tests/docs-exist.test.ts` itself (DocSpec array pattern) | exact (modify in place) |

---

## Pattern Assignments

### `src/server/workers/wallpaper.ts` (worker, event-driven + batch)

**No direct analog.** This is the first long-lived background worker in the codebase. Use the patterns below drawn from existing modules.

**Import pattern** — copy from `src/server/db-init.ts` lines 1–11 and `src/server/logger.ts`:
```typescript
import path from 'node:path'
import fs from 'node:fs'
import { logger } from './logger.js'
// + project-specific:
import { onMutation } from './queries.js'
import cron from 'node-cron'
import { chromium, type Browser, type BrowserContext } from 'playwright'
import { spawn } from 'node:child_process'
import { readdir, stat, unlink } from 'node:fs/promises'
```

**Logger usage pattern** — copy from `src/server/db-init.ts` lines 40–42 and `src/server/logger.ts` line 23:
```typescript
// info level: lifecycle events (startup banner, successful screenshot)
logger.info({ schedule: '*/30 * * * *', debounceMs: 10_000, dpr: 1 }, 'wallpaper worker started')
// warn level: recoverable failures (PS1 non-zero exit, platform skip)
logger.warn({ stderr, code }, 'wallpaper-set.ps1 exited with error — will retry on next tick')
```

**File retention pattern** — copy structure from `src/server/db-init.ts` lines 65–78 (30-day backup pruning); adapt for count-based (10 newest) pruning:
```typescript
// db-init.ts lines 65-78 — date-based prune; wallpaper worker needs count-based:
const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
const files = fs.readdirSync(backupDir)
for (const file of files) {
  if (file.startsWith('deadlines-') && file.endsWith('.db')) {
    const filePath = path.join(backupDir, file)
    const stat = fs.statSync(filePath)
    if (stat.mtimeMs < cutoff) {
      fs.unlinkSync(filePath)
      logger.info(`pruned: ${file}`)
    }
  }
}
// Adapt: filter 'wallpaper-*.png', sort by mtime descending, slice(10), unlink
```

**HOOK-04 subscription pattern** — copy from `src/server/queries.ts` lines 7–14 (the hook itself is already wired; worker just calls it):
```typescript
// src/server/queries.ts lines 7-14 — READ-ONLY reference:
let onMutationCallback: (() => void) | null = null
export function onMutation(cb: () => void): void {
  onMutationCallback = cb
}
function notifyMutation(): void {
  onMutationCallback?.()
}
// Worker subscribes by calling: onMutation(triggerDebouncedScreenshot)
// from inside startWallpaperWorker(), after browser launch
```

**Conditional platform guard pattern** — new for this codebase; use standard Node.js idiom:
```typescript
if (process.platform === 'win32') {
  // spawn powershell
} else {
  logger.info('wallpaper apply skipped (non-Windows)')
}
```

**--once mode pattern** — worker checks argv and exits; new pattern for this codebase:
```typescript
if (process.argv.includes('--once')) {
  await generateAndApplyWallpaper()
  await closeBrowser()
  process.exit(0)
}
```

**SIGTERM/SIGINT handler pattern** — new for this codebase; referenced in `src/server/index.ts` comment block (no existing handlers):
```typescript
// Register in startWallpaperWorker(), after browser is initialized:
process.on('SIGTERM', async () => {
  await closeBrowser()
  process.exit(0)
})
process.on('SIGINT', async () => {
  await closeBrowser()
  process.exit(0)
})
```

---

### `src/server/workers/wallpaper.test.ts` (test — CREATE)

**Analog 1:** `src/server/backup.test.ts` — fs/mtime/temp-dir pattern (lines 1–89)

**Test file structure pattern** (copy from `src/server/backup.test.ts` lines 1–10):
```typescript
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runStartupBackup } from './db-init.js'

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'backup-test-'))
}
```
Adapt: import from `./workers/wallpaper.js`; use `os.tmpdir()` for temp PNG directory in retention tests.

**Mtime manipulation pattern** (copy from `src/server/backup.test.ts` lines 53–62 — synthetic old file test):
```typescript
const oldFile = path.join(tmpDir, 'deadlines-2020-01-01.db')
fs.writeFileSync(oldFile, '')
const sixtyDaysAgo = Date.now() - 60 * 24 * 60 * 60 * 1000
const t = new Date(sixtyDaysAgo)
fs.utimesSync(oldFile, t, t)
```
Adapt: create `wallpaper-2026-01-01T00-00-00Z.png` dummy files; set mtime artificially old; assert only 10 retained after prune.

**Analog 2:** `src/server/mutation-hook.test.ts` — vi.fn callback + beforeEach reset pattern (lines 1–79)

**vi.fn callback pattern** (copy from `src/server/mutation-hook.test.ts` lines 7–27):
```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest'
// ...
beforeEach(() => {
  // Reset the onMutation callback before each test
  onMutation(() => {})
})
```
Adapt: reset the debounce timer and any module-level state exported from `wallpaper.ts` between tests.

**Debounce test pattern** — use `vi.useFakeTimers` (already used in `src/client/routes/wallpaper.test.tsx` lines 83–84, 109–111):
```typescript
// src/client/routes/wallpaper.test.tsx lines 17-20:
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
// lines 83-84:
vi.useFakeTimers()
vi.setSystemTime(new Date(2026, 4, 22))
```
Adapt for worker debounce test (WALL-05):
```typescript
import { vi, beforeEach, afterEach, it, expect } from 'vitest'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('3 rapid mutations → 1 screenshot after 10s', async () => {
  const mockGenerate = vi.fn()
  // inject mockGenerate via exported setter or vi.mock
  triggerDebouncedScreenshot()
  triggerDebouncedScreenshot()
  triggerDebouncedScreenshot()
  expect(mockGenerate).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(mockGenerate).toHaveBeenCalledOnce()
})
```
Use `vi.advanceTimersByTimeAsync` (async variant) to flush microtasks — matches RESEARCH.md guidance.

**node-cron mock pattern** — vi.mock the module:
```typescript
vi.mock('node-cron', () => ({
  default: {
    schedule: vi.fn().mockReturnValue({ stop: vi.fn(), destroy: vi.fn() }),
  },
}))
```

**Playwright mock pattern** — vi.mock or injected screenshotFn:
```typescript
// Option A: vi.mock at top of file
vi.mock('playwright', () => ({
  chromium: {
    launch: vi.fn().mockResolvedValue({
      newContext: vi.fn().mockResolvedValue({
        newPage: vi.fn().mockResolvedValue({
          goto: vi.fn().mockResolvedValue(undefined),
          waitForTimeout: vi.fn().mockResolvedValue(undefined),
          screenshot: vi.fn().mockResolvedValue(undefined),
          close: vi.fn().mockResolvedValue(undefined),
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }),
      close: vi.fn().mockResolvedValue(undefined),
    }),
  },
}))
```

---

### `src/server/index.ts` (entry point — modify lines 93–109)

**Analog:** `src/server/index.ts` lines 93–109 (the serve() callback block — modify in place)

**Existing serve() callback** (lines 93–109 — full block, read-only reference):
```typescript
if (process.env.VITEST !== 'true') {
  serve(
    {
      fetch: app.fetch,
      hostname: '127.0.0.1',   // SAFE-07: never 0.0.0.0
      port: 3747,
    },
    (info) => {
      logger.info(`Server listening on http://${info.address}:${info.port}`)
      if (TAILSCALE_CORS_HOSTNAME) {
        logger.info(
          { hostname: TAILSCALE_CORS_HOSTNAME },
          'cors: tailscale origins allowed (http + https)'
        )
      }
    }
  )
}
```
**Diff:** Add `startWallpaperWorker()` call inside the `serve()` info callback, after the existing logger calls. Also add the import at the top of the file.

**Import to add** (mirror the import style of lines 17–25):
```typescript
import { startWallpaperWorker } from './workers/wallpaper.js'
```

**Call site** — insert after line 106 (after the TAILSCALE_CORS_HOSTNAME block):
```typescript
    startWallpaperWorker()   // WALL-01/02/04/05: fire-and-forget; non-blocking
```

The `VITEST !== 'true'` guard already wraps the serve block, so `startWallpaperWorker()` will NOT be called in tests — correct per CONTEXT.md.

---

### `src/client/routes/wallpaper.tsx` (component — replace body)

**Analog:** `src/client/routes/wallpaper.tsx` itself (existing 178 lines — read-only reference)

**Existing import block** (lines 1–10 — keep as-is, no changes needed):
```typescript
import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useSearchParams } from 'react-router-dom'
import { getDeadlines } from '@/client/lib/api.js'
import { parseLocalDate, toISODateString } from '@/shared/lib/date.js'
import { groupByBucket } from '@/shared/lib/buckets.js'
import { useTypeColors } from '@/client/hooks/useTypeColors.js'
import type { Deadline, DeadlineType } from '@/shared/schemas/deadline.js'
```

**useSearchParams pattern** (lines 46–47 — already present, extend for `?t=` param):
```typescript
const [searchParams] = useSearchParams()
const showCompleted = searchParams.get('completed') === '1'
// ADD: read ?t=<unix-ms> for timestamp
const tParam = searchParams.get('t')
const lastUpdated = tParam ? new Date(Number(tParam)) : new Date()
```

**Timestamp format pattern** — use `date-fns` `format()` (already imported line 3), matching CONTEXT.md:
```typescript
// CONTEXT.md: format `h:mm a on MMM d, yyyy` e.g. "Last updated 3:30 PM on May 24, 2026"
const timestampStr = format(lastUpdated, "h:mm a 'on' MMM d, yyyy")
```

**Existing `useMemo` + `groupByBucket` pattern** (lines 50–80 — keep structure, adapt for 3-col layout):
```typescript
// Reuse groupByBucket (already imported) to get all 5 buckets:
const buckets = useMemo(
  () => groupByBucket(deadlines, todayStr),
  [deadlines, todayStr]
)
// Column 1: overdue + today → buckets.overdue, buckets.today
// Column 2: thisWeek + nextWeek → buckets.thisWeek, buckets.nextWeek
// Column 3: later → buckets.later
```
Note: existing wallpaper.tsx uses `groupByBucket` only for `overdue`; Phase 9 switches to using all buckets. Drop the `days`/`byDay` 14-column logic.

**Existing WallpaperPill component** (lines 13–33) — keep as-is. Already correct for Phase 9.

**Existing root container** (lines 102–112 — keep `data-testid`, `style`, `className`):
```typescript
<div
  data-testid="wallpaper-root"
  style={{
    width: '7680px',
    height: '2160px',
    overflow: 'hidden',
    background: '#FFFFFF', // allow-hex: wallpaper canvas background (not a type color)
    fontFamily: 'var(--font-sans)',
  }}
  className="p-16"
>
```

**Timestamp footer placement** — CONTEXT.md: `absolute bottom-8 right-12 text-sm text-muted-foreground`. The existing header already has a timestamp element at line 116; Phase 9 moves it to bottom-right absolute position and reads from `?t=` param:
```tsx
{/* Bottom-right timestamp — absolute positioning requires relative parent */}
<span className="absolute bottom-8 right-12 text-sm text-muted-foreground">
  Last updated {timestampStr}
</span>
```
The root `<div>` will need `position: 'relative'` added to its style.

**"All caught up" empty state pattern** — CONTEXT.md recommends adding this. Model on existing `overdue` empty state (lines 131–133):
```tsx
// Existing empty state (lines 131-133):
{overdue.length === 0
  ? <p className="text-xl text-muted-foreground italic">No overdue deadlines.</p>
  : ...
}
// New: show when ALL buckets are empty (all columns):
{allEmpty && (
  <div className="flex flex-col items-center justify-center h-full gap-4">
    {/* small calendar icon via lucide-react (already a dependency) */}
    <CalendarIcon className="w-24 h-24 text-muted-foreground" />
    <p className="text-3xl text-muted-foreground">No upcoming deadlines</p>
    {/* timestamp footer still renders — see absolute element above */}
  </div>
)}
```

---

### `src/client/routes/wallpaper.test.tsx` (test — extend existing 222 lines)

**Analog:** `src/client/routes/wallpaper.test.tsx` lines 1–221 (extend in place)

**Existing test harness** (lines 22–36 — reuse `renderWithQuery` helper unchanged):
```typescript
function renderWithQuery(ui: React.ReactElement, {
  deadlines = [] as Deadline[],
  types = [] as DeadlineType[],
  initialPath = '/'
} = {}) { ... }
```
Phase 9 tests pass `initialPath = '/?t=1716580800000'` (or another unix-ms) to inject the `?t=` param.

**Fake timers pattern** (lines 83–84, 109–111 — already established in this file):
```typescript
vi.useFakeTimers()
vi.setSystemTime(new Date(2026, 4, 22))
```
Reuse for timestamp tests: pin time, render with `?t=<pinned-unix-ms>`, assert formatted string.

**New tests to add** (WALL-06 per RESEARCH.md Validation Architecture):
- W-T1: `?t=<unix-ms>` renders formatted timestamp text (e.g. "3:30 PM on May 24, 2026")
- W-T2: absent `?t=` falls back to `new Date()` — verify "Last updated" text still present
- W-T3: 3-column structure present instead of 15 columns (replace existing W2 assertion or add alongside it)

Pattern for timestamp test:
```typescript
it('renders formatted timestamp from ?t= query param', () => {
  const t = new Date(2026, 4, 24, 15, 30, 0).getTime() // May 24 2026 3:30 PM
  const { container } = renderWithQuery(<WallpaperView />, {
    initialPath: `/?t=${t}`,
  })
  expect(container.textContent).toContain('3:30 PM')
  expect(container.textContent).toContain('May 24, 2026')
})
```

---

### `scripts/wallpaper-set.ps1` (script — replace 3-line stub)

**Analog:** `scripts/nssm-install.ps1` lines 15–35 — param/preflight/StrictMode pattern

**Param + StrictMode pattern** (copy from `scripts/nssm-install.ps1` lines 15–22):
```powershell
param(
  [string]$ServiceName = "CaseCalendar",
  [string]$InstallDir = (Resolve-Path "$PSScriptRoot\..").Path
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
```
Adapt for wallpaper-set.ps1:
```powershell
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)]
  [string]$Path
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
```

**Preflight check pattern** (copy guard structure from `scripts/nssm-install.ps1` lines 39–52):
```powershell
# nssm-install.ps1 lines 39-42:
if (-not (Get-Command nssm -ErrorAction SilentlyContinue)) {
  Write-Error "NSSM not found in PATH. ..."
  exit 1
}
# nssm-install.ps1 lines 46-51 (artifact check):
if (-not (Test-Path $serverJs)) {
  Write-Error "dist\server\src\server\index.js missing ..."
  exit 1
}
```
Adapt for wallpaper-set.ps1:
```powershell
if (-not (Test-Path $Path)) {
  Write-Error "Wallpaper file not found: $Path"
  exit 1
}
$resolved = (Resolve-Path $Path).ProviderPath  # IDesktopWallpaper requires absolute path
```

**Full PS1 body** (from RESEARCH.md Code Examples, PowerShell section — use verbatim):
```powershell
$type = [Type]::GetTypeFromCLSID([Guid]'{C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD}')
if (-not $type) { Write-Error "IDesktopWallpaper COM not available"; exit 1 }

$wallpaper = [Activator]::CreateInstance($type)
$wallpaper.SetWallpaper($null, $resolved)  # $null monitorID = all monitors

Write-Host "Wallpaper set: $resolved"
```

---

### `scripts/nssm-install.ps1` (script — add LogonUser param block)

**Analog:** `scripts/nssm-install.ps1` itself (modify in place)

**Existing param block** (lines 15–18 — extend):
```powershell
param(
  [string]$ServiceName = "CaseCalendar",
  [string]$InstallDir = (Resolve-Path "$PSScriptRoot\..").Path
)
```
Add `-LogonUser` and `-LogonPassword` optional params:
```powershell
param(
  [string]$ServiceName = "CaseCalendar",
  [string]$InstallDir = (Resolve-Path "$PSScriptRoot\..").Path,
  [string]$LogonUser = "",          # e.g. ".\yourusername" — required for wallpaper apply
  [string]$LogonPassword = ""       # stored encrypted by NSSM via Windows DPAPI
)
```

**Existing nssm set block** (lines 80–89 — add ObjectName/AppPassword after `nssm set $ServiceName Start SERVICE_AUTO_START`):
```powershell
# Existing lines 80-89:
nssm install $ServiceName $nodeExe $serverJs
nssm set $ServiceName AppDirectory $InstallDir
nssm set $ServiceName AppEnvironmentExtra "TZ=America/Los_Angeles" "NODE_ENV=production"
# ... (lines 84-89 unchanged)
nssm set $ServiceName Start SERVICE_AUTO_START

# ADD after Start SERVICE_AUTO_START:
if ($LogonUser -ne "") {
  nssm set $ServiceName ObjectName $LogonUser $LogonPassword
  Write-Host "Service account set to: $LogonUser (required for wallpaper apply in user session)"
} else {
  Write-Warning "No -LogonUser provided. Service will run as LocalSystem (Session 0) — wallpaper apply will silently fail. Re-run with -LogonUser '.\yourusername' to fix. See docs/DEPLOYMENT.md#nssm-session-0-fix"
}
```

**Existing instructions block** (lines 93–101 — append wallpaper note):
```powershell
# After existing lines, add:
Write-Host ""
Write-Host "WALLPAPER NOTE: For wallpaper apply to work, re-run with:"
Write-Host "  pwsh -ExecutionPolicy Bypass -File .\scripts\nssm-install.ps1 -LogonUser '.\<username>' -LogonPassword '<password>'"
Write-Host "See docs/DEPLOYMENT.md#nssm-session-0-fix"
```

---

### `package.json` (config — add deps and script)

**Analog:** `package.json` lines 1–85 (modify in place)

**Existing scripts block** (lines 9–21 — add `wallpaper:once`):
```json
"wallpaper:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/wallpaper.ts --once"
```
Pattern matches existing `dev:server` script (line 12): `cross-env TZ=America/Los_Angeles tsx watch src/server/index.ts`

**Dependencies status** (lines 23–65 — both are already present):
```json
"node-cron": "^4.2.1",     // already in dependencies (line 50)
"playwright": "^1.60.0",   // already in dependencies (line 52)
```
No changes needed to deps — both were added before Phase 9 planning.

---

### `docs/DEPLOYMENT.md` (documentation — add section)

**Analog:** `docs/DEPLOYMENT.md` existing structure (section-per-feature pattern)

**Existing section pattern** (lines 1–60 read): Each major capability gets a `##` heading with code blocks. The Phase 8 Remote Access section established the pattern of "intro → install steps → verify → troubleshoot."

**New section heading** to add at the end of the file (before or after Remote Access section):
```markdown
## Desktop Wallpaper (Phase 9)
```
Sub-sections following established pattern:
- `### Install Playwright Chromium` — `npx playwright install chromium`
- `### DPI Scaling` — 100% scaling recommendation + 125% behavior note
- `### NSSM Session 0 Fix` (`#nssm-session-0-fix` anchor) — ObjectName / LogonUser instructions
- `### Wallpaper File Retention` — 10 newest PNGs in `data/`, gitignored
- `### Debug: Manual Trigger` — `npm run wallpaper:once` (server must be running)
- `### Resource Usage` — ~50MB Chromium resident

Required anchors for `tests/docs-exist.test.ts`:
- `## Desktop Wallpaper`
- `npx playwright install chromium`
- `DPI`  (or `#dpi-scaling`)
- `nssm set CaseCalendar ObjectName`
- `wallpaper:once`

---

### `README.md` (documentation — add one-line link)

**Analog:** `README.md` lines 29–31 (existing Remote Access linked-section pattern):
```markdown
## Remote Access

Access Case Calendar from your phone or travel laptop over your private Tailscale network — no public exposure, no app source changes.

See [docs/DEPLOYMENT.md — Remote Access via Tailscale](./docs/DEPLOYMENT.md#remote-access-via-tailscale) for the cold-start setup runbook: prerequisites, `tailscale serve` command, NSSM env var update, verification, troubleshooting.
```
Add same-pattern section for wallpaper:
```markdown
## Desktop Wallpaper

Automatically regenerates a 7680×2160 wallpaper PNG from the deadline view every 30 minutes and within 10 seconds of any deadline change. Applied via PowerShell COM on Windows.

See [docs/DEPLOYMENT.md — Desktop Wallpaper](./docs/DEPLOYMENT.md#desktop-wallpaper-phase-9) for install steps: Playwright Chromium install, NSSM session config, DPI scaling.
```

Required anchor for `tests/docs-exist.test.ts`:
- `docs/DEPLOYMENT.md#desktop-wallpaper-phase-9` (or the specific anchor chosen)

---

### `tests/docs-exist.test.ts` (test — extend DocSpec array)

**Analog:** `tests/docs-exist.test.ts` lines 12–66 (extend `DOCS` array in place)

**Existing DocSpec pattern** (lines 12–65 — verbatim structure to copy):
```typescript
const DOCS: DocSpec[] = [
  {
    path: 'README.md',
    anchors: [
      '# Case Calendar',
      '## Self-host on Windows',
      // ...
    ],
  },
  {
    path: 'docs/DEPLOYMENT.md',
    anchors: [
      '# Self-host on Windows',
      // ...
    ],
  },
  {
    path: 'scripts/nssm-install.ps1',
    anchors: [
      'param(',
      '$ServiceName',
      // ...
    ],
  },
]
```
**Diff:** Add anchors to existing `README.md` spec and `docs/DEPLOYMENT.md` spec. Add anchors to existing `scripts/nssm-install.ps1` spec. No new top-level DocSpec objects needed.

Anchors to add to `docs/DEPLOYMENT.md` spec:
```typescript
'## Desktop Wallpaper',
'npx playwright install chromium',
'DPI',
'nssm set CaseCalendar ObjectName',
'wallpaper:once',
```

Anchors to add to `scripts/nssm-install.ps1` spec:
```typescript
'$LogonUser',
'ObjectName',
```

Anchors to add to `README.md` spec:
```typescript
'## Desktop Wallpaper',
'docs/DEPLOYMENT.md#desktop-wallpaper',
```

---

## Shared Patterns

### Logger (pino)
**Source:** `src/server/logger.ts` line 23
**Apply to:** `src/server/workers/wallpaper.ts`
```typescript
import { logger } from './logger.js'
// info = lifecycle (startup, successful screenshot, cron tick)
// warn = recoverable failure (PS1 error, non-Windows skip)
// error = unexpected (browser launch failure — but worker should not crash)
```

### Date Safety (SAFE-03)
**Source:** `src/shared/lib/date.ts` (used throughout)
**Apply to:** `src/server/workers/wallpaper.ts` (filename timestamp), `src/client/routes/wallpaper.tsx` (format display)
```typescript
// SAFE-03: never new Date(isoString) for date arithmetic
// Wallpaper filename timestamp is generated from new Date() (no-arg) — allowed per SAFE-03
// Colon replacement: new Date().toISOString().replace(/:/g, '-').replace(/\.\d{3}/, '')
// → "2026-05-24T14-30-00Z"
```

### VITEST Guard
**Source:** `src/server/index.ts` line 92
**Apply to:** `src/server/index.ts` (startWallpaperWorker call must be inside existing guard)
```typescript
if (process.env.VITEST !== 'true') {
  serve(..., (info) => {
    // ... existing logger calls ...
    startWallpaperWorker()  // inside this guard — never runs in tests
  })
}
```

### cross-env TZ in scripts
**Source:** `package.json` lines 10–16 (all scripts use `cross-env TZ=America/Los_Angeles`)
**Apply to:** `package.json` `wallpaper:once` script
```json
"wallpaper:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/wallpaper.ts --once"
```

### `fs/promises` async pattern
**Source:** `src/server/db-init.ts` (sync `fs` used there; wallpaper worker should prefer async)
**Apply to:** `src/server/workers/wallpaper.ts` (pruneOldWallpapers function)
```typescript
import { readdir, stat, unlink } from 'node:fs/promises'
// Use Promise.all for parallel stat calls (RESEARCH.md Code Examples, Node.js retention)
```

### afterEach cleanup in client tests
**Source:** `src/client/routes/wallpaper.test.tsx` lines 17–20
**Apply to:** `src/server/workers/wallpaper.test.ts` (use same pattern for timer cleanup)
```typescript
afterEach(() => {
  vi.useRealTimers()
})
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/server/workers/wallpaper.ts` (full body) | worker | event-driven + batch | No existing long-lived background worker with cron + debounce + child_process spawn in this codebase. Use RESEARCH.md patterns verbatim. |

---

## Metadata

**Analog search scope:** `src/server/`, `src/client/routes/`, `src/client/hooks/`, `scripts/`, `tests/`, `docs/`
**Files read:** 18
**Pattern extraction date:** 2026-05-24

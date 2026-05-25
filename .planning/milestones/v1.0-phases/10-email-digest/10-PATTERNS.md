# Phase 10: Email Digest - Pattern Map

**Mapped:** 2026-05-24
**Files analyzed:** 10 (4 new, 6 modified)
**Analogs found:** 10 / 10

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/server/workers/email.ts` | worker | event-driven + CRUD | `src/server/workers/wallpaper.ts` | exact |
| `src/server/workers/email.test.ts` | test | — | `src/server/workers/wallpaper.test.ts` | exact |
| `src/server/workers/email-render.ts` | utility | transform | `src/shared/lib/buckets.ts` | role-match (pure transform fns) |
| `src/server/workers/email-render.test.ts` | test | — | `src/server/workers/wallpaper.test.ts` | partial (no mocks needed) |
| `.env.example` | config | — | none (first committed env template) | none |
| `src/server/index.ts` | server entry | request-response | itself (line 108 `startWallpaperWorker()`) | exact |
| `src/server/hooks.test.ts` | test | — | itself (lines 35-38 named-fn assertion) | exact |
| `package.json` | config | — | itself (line 20 `wallpaper:once` script) | exact |
| `docs/DEPLOYMENT.md` | docs | — | lines 270–394 Phase 9 section | exact |
| `README.md` | docs | — | lines 35-39 Phase 9 blurb | exact |
| `tests/docs-exist.test.ts` | test | — | itself (lines 52-59 anchor pattern) | exact |

---

## Pattern Assignments

### `src/server/workers/email.ts` (worker, event-driven)

**Analog:** `src/server/workers/wallpaper.ts`

**Imports pattern** (wallpaper.ts lines 10-17):
```typescript
import { fileURLToPath } from 'node:url'
import cron, { type ScheduledTask } from 'node-cron'
import { logger } from '../logger.js'
// Phase 10 adds:
import nodemailer from 'nodemailer'
import dotenv from 'dotenv'
import { getAllDeadlines, getAllDeadlineTypes } from '../queries.js'
import { filterDigest, renderPlainText, renderHTML, buildSubject } from './email-render.js'
```

**DI seam pattern** (wallpaper.ts lines 31-42):
```typescript
// wallpaper.ts DI seam — email.ts mirrors this exactly with SendMailFn
export type ApplyWallpaperFn = (absolutePath: string) => Promise<void>

let applyWallpaperImpl: ApplyWallpaperFn = async () => {
  /* default: no-op; Plan 03 will call setApplyWallpaper(spawnPowerShellApply) */
}

export function setApplyWallpaper(fn: ApplyWallpaperFn): void {
  applyWallpaperImpl = fn
}
```
Email analog:
```typescript
export type SendMailFn = (opts: nodemailer.SendMailOptions) => Promise<nodemailer.SentMessageInfo>

let sendMailImpl: SendMailFn = async () => { throw new Error('sendMailImpl not set') }

export function setSendMailImpl(fn: SendMailFn): void {
  sendMailImpl = fn
}
```

**Module-level state** (wallpaper.ts lines 44-50):
```typescript
let browser: Browser | null = null
let context: BrowserContext | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let cronTask: ScheduledTask | null = null
let isGenerating = false
```
Email analog — only cron task and transporter are stateful:
```typescript
let cronTask: ScheduledTask | null = null
let transporter: nodemailer.Transporter | null = null
```

**Cron schedule pattern** (wallpaper.ts lines 222-238):
```typescript
cronTask = cron.schedule(
  CRON_EXPR,
  () => {
    generateAndApplyWallpaper().catch((err) =>
      logger.error({ err }, 'wallpaper: cron callback rejected')
    )
  },
  {
    timezone: process.env.TZ ?? 'America/Los_Angeles',
    noOverlap: true,
    name: 'wallpaper-cron',
  }
)
```
Email cron differs in expression and handler name:
```typescript
cronTask = cron.schedule(
  '0 7 * * *',
  async () => {
    try {
      await sendDigest()
    } catch (err) {
      logger.warn({ err }, 'email digest send failed')
    }
  },
  {
    timezone: process.env.TZ ?? 'America/Los_Angeles',
    noOverlap: true,
    name: 'email-digest-cron',
  }
)
```
Note: wallpaper uses `logger.error` for cron callback rejection; email uses `logger.warn` (no-retry design per CONTEXT.md).

**Entry-point guard** (wallpaper.ts lines 259-267):
```typescript
// When wallpaper.ts is run directly (tsx src/server/workers/wallpaper.ts --once),
// import.meta.url resolves to this file's path which matches process.argv[1].
// Without this guard, tsx exits immediately after evaluating the module without
// ever calling startWallpaperWorker(), so --once would do nothing.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startWallpaperWorker()
}
```
Email analog is identical shape:
```typescript
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startEmailWorker()
}
```

**`__resetForTests` pattern** (wallpaper.ts lines 271-286):
```typescript
export function __resetForTests(): void {
  if (cronTask) {
    cronTask.destroy()
    cronTask = null
  }
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  browser = null
  context = null
  isGenerating = false
  applyWallpaperImpl = async () => { /* reset to default no-op */ }
}
```
Email analog (no debounce timer, no browser):
```typescript
export function __resetForTests(): void {
  if (cronTask) {
    cronTask.destroy()
    cronTask = null
  }
  transporter = null
  sendMailImpl = async () => { throw new Error('sendMailImpl not set') }
}
```

**Startup logger pattern** (wallpaper.ts lines 253-257):
```typescript
logger.info(
  { schedule: CRON_EXPR, debounceMs: DEBOUNCE_MS, dpr: 1, viewport: '7680x2160' },
  'wallpaper worker started'
)
```
Email analog:
```typescript
logger.info({ schedule: '0 7 * * *', tz: process.env.TZ ?? 'America/Los_Angeles' }, 'email digest worker started')
```

**`--once` mode in startWorker** (wallpaper.ts lines 206-214):
```typescript
if (process.argv.includes('--once')) {
  ;(async () => {
    await launchBrowser()
    await generateAndApplyWallpaper()
    await closeBrowser()
    process.exit(0)
  })()
  return
}
```
Email analog — no browser lifecycle, just one send:
```typescript
if (process.argv.includes('--once')) {
  ;(async () => {
    await sendDigest()
    process.exit(0)
  })()
  return
}
```

**Full `startEmailWorker` skeleton** (mirrors wallpaper.ts lines 199-257):
```typescript
export async function startEmailWorker(): Promise<void> {
  // 1. Load .env.local FIRST — before any process.env read (Pitfall 3)
  dotenv.config({ path: '.env.local' })

  // 2. Graceful no-op when unconfigured
  if (process.env.EMAIL_DIGEST_ENABLED !== 'true') {
    logger.info('email digest disabled (set EMAIL_DIGEST_ENABLED=true in .env.local)')
    return
  }
  const required = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_TO']
  const missing = required.filter((k) => !process.env[k])
  if (missing.length > 0) {
    logger.info({ missing }, 'email digest disabled (missing env vars)')
    return
  }

  // 3. --once mode: send one digest and exit
  if (process.argv.includes('--once')) {
    ;(async () => {
      await sendDigest()
      process.exit(0)
    })()
    return
  }

  // 4. Build transporter
  const smtpPort = Number(process.env.SMTP_PORT)
  transporter = nodemailer.createTransport(
    {
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpPort === 465,
      requireTLS: smtpPort !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    },
    { headers: { 'X-Mailer': 'Case Calendar/v1' } }
  )
  // Wire DI seam to real transporter
  sendMailImpl = (opts) => transporter!.sendMail(opts)

  // 5. Fast-fail verify — do NOT crash server on failure (Pitfall 8)
  try {
    await transporter.verify()
    logger.info('email: SMTP connection verified')
  } catch (err) {
    logger.warn({ err }, 'email: SMTP verify failed — digest disabled until config is fixed')
    return
  }

  // 6. Schedule cron
  cronTask = cron.schedule(
    '0 7 * * *',
    async () => {
      try { await sendDigest() }
      catch (err) { logger.warn({ err }, 'email digest send failed') }
    },
    {
      timezone: process.env.TZ ?? 'America/Los_Angeles',
      noOverlap: true,
      name: 'email-digest-cron',
    }
  )

  logger.info({ schedule: '0 7 * * *', tz: process.env.TZ ?? 'America/Los_Angeles' }, 'email digest worker started')
}
```

---

### `src/server/workers/email.test.ts` (test)

**Analog:** `src/server/workers/wallpaper.test.ts`

**File header + imports pattern** (wallpaper.test.ts lines 1-12):
```typescript
/**
 * Wallpaper worker tests — WALL-01, WALL-02, WALL-04, WALL-05
 *
 * Mock structure: playwright and node-cron are both vi.mock'd at the top.
 * All tests use vi.useFakeTimers() / vi.useRealTimers() per beforeEach/afterEach.
 * Module-level state is reset via wp.__resetForTests() in beforeEach.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
```

**vi.mock block topology** (wallpaper.test.ts lines 15-65 — adapt for email deps):
```typescript
// wallpaper mocks all external deps at top; email.test.ts does same for its deps
vi.mock('node-cron', () => ({
  default: {
    schedule: vi.fn().mockReturnValue({
      stop: vi.fn(),
      destroy: vi.fn(),
      execute: vi.fn(),
    }),
  },
}))
vi.mock('../queries.js', () => ({
  onMutation: vi.fn(),
}))
vi.mock('../logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
```
Email analog adds nodemailer and dotenv mocks (from RESEARCH.md Pattern section):
```typescript
vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      verify: vi.fn().mockResolvedValue(true),
      sendMail: vi.fn().mockResolvedValue({ messageId: 'test-msg-id' }),
    })),
  },
}))
vi.mock('dotenv', () => ({ default: { config: vi.fn() } }))
vi.mock('node-cron', () => ({
  default: { schedule: vi.fn().mockReturnValue({ stop: vi.fn(), destroy: vi.fn() }) },
}))
vi.mock('../queries.js', () => ({
  getAllDeadlines: vi.fn().mockReturnValue([]),
  getAllDeadlineTypes: vi.fn().mockReturnValue([]),
}))
vi.mock('../logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
```

**beforeEach/afterEach pattern** (wallpaper.test.ts lines 114-147):
```typescript
beforeEach(() => {
  vi.useFakeTimers()
  wp.__resetForTests()
  vi.clearAllMocks()
  // Re-establish default mock return values after clearAllMocks
  ;(cron.schedule as ReturnType<typeof vi.fn>).mockReturnValue({
    stop: vi.fn(),
    destroy: vi.fn(),
    execute: vi.fn(),
  })
  // ... re-establish other mocks
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
```

**Cron options assertion pattern** (wallpaper.test.ts lines 323-330):
```typescript
it('T10: cron.schedule options include timezone and noOverlap:true', () => {
  wp.startWallpaperWorker()

  const call = (cron.schedule as ReturnType<typeof vi.fn>).mock.calls[0]
  const opts = call[2] as { timezone?: string; noOverlap?: boolean }
  expect(typeof opts.timezone).toBe('string')
  expect(opts.noOverlap).toBe(true)
})
```

**env stub pattern for graceful-degradation tests:**
```typescript
it('EMAIL_DIGEST_ENABLED unset → startEmailWorker returns without scheduling', async () => {
  vi.stubEnv('EMAIL_DIGEST_ENABLED', '')
  await em.startEmailWorker()
  expect(cron.schedule).not.toHaveBeenCalled()
  expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('email digest disabled'))
})
```
Note: use `vi.stubEnv` (Vitest built-in) to set/restore process.env per test; `vi.unstubAllEnvs()` in afterEach or use auto-restore.

---

### `src/server/workers/email-render.ts` (utility, transform)

**Analog:** `src/shared/lib/buckets.ts` (pure transform functions with SAFE-03 compliance)

**SAFE-03 import pattern** (buckets.ts lines 1-3):
```typescript
// SAFE-03: All date construction uses parseLocalDate (local-noon Date) — never new Date(isoString).
import { parseLocalDate, toISODateString } from './date.js'
```
Email analog must use same pattern for date display:
```typescript
// SAFE-03: parseLocalDate from shared/lib/date.ts for any isoString → Date conversion
import { parseLocalDate } from '../../shared/lib/date.js'
import { format } from 'date-fns'
```

**Pure function signature pattern** (buckets.ts lines 65-76):
```typescript
export function classifyDeadline(
  d: { date: string; completedAt: string | null },
  todayStr: string
): Bucket {
  if (d.date < todayStr && d.completedAt === null) return 'overdue'
  // ...
}
```
Email analog — pure functions with no side effects, no nodemailer imports:
```typescript
export interface DigestDeadline {
  id: number
  date: string
  caseLabel: string
  typeName: string
  typeColor: string
  description: string | null
  completedAt: string | null
}

export interface DigestData {
  overdue: DigestDeadline[]
  grouped: { date: string; deadlines: DigestDeadline[] }[]
}

export function filterDigest(
  deadlines: DigestDeadline[],
  todayStr: string
): DigestData { /* ... */ }

export function renderPlainText(data: DigestData): string { /* ... */ }

export function renderHTML(data: DigestData): string { /* ... */ }

export function buildSubject(data: DigestData): string { /* ... */ }
```

**HTML escaping helper** (no analog — new pattern, but follows RESEARCH.md Pitfall 2):
```typescript
// Must appear at top of email-render.ts; applied to all user-provided fields
function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
```

**Date header formatting** (must use parseLocalDate, not new Date — SAFE-03):
```typescript
// Correct — uses parseLocalDate
function formatDateHeader(isoDate: string): string {
  const d = parseLocalDate(isoDate)
  if (!d) return isoDate
  return format(d, 'EEEE, MMMM d')  // "Monday, June 15"
}

// FORBIDDEN — violates SAFE-03:
// format(new Date(isoDate), 'EEEE, MMMM d')
```

---

### `src/server/workers/email-render.test.ts` (test, no mocks)

**Analog:** `src/server/workers/wallpaper.test.ts` (structure) — but email-render tests need NO mocks (pure functions)

**Pure function test pattern** (similar to `src/shared/lib/buckets.ts` test approach):
```typescript
import { describe, it, expect } from 'vitest'
import { filterDigest, renderPlainText, renderHTML, buildSubject } from './email-render.js'

// No vi.mock() calls — email-render.ts has no external dependencies

const TODAY = '2026-05-24'

const MOCK_DEADLINE: DigestDeadline = {
  id: 1,
  date: '2026-05-26',
  caseLabel: 'Smith v. Jones',
  typeName: 'Filing',
  typeColor: '#1D4ED8',
  description: 'Motion to compel',
  completedAt: null,
}

describe('filterDigest', () => {
  it('excludes completed deadlines', () => { /* ... */ })
  it('includes overdue (date < today, completedAt null), capped at 30', () => { /* ... */ })
  it('includes deadlines for next 14 days only', () => { /* ... */ })
  it('groups by date ascending, sorts by caseLabel within date', () => { /* ... */ })
})

describe('renderPlainText', () => {
  it('matches inline snapshot for single deadline', () => {
    // Use expect(...).toMatchInlineSnapshot() or toMatchSnapshot()
  })
  it('includes OVERDUE section header when overdue exist', () => { /* ... */ })
  it('outputs "No deadlines in the next 14 days." for empty data', () => { /* ... */ })
})

describe('renderHTML', () => {
  it('escapes & < > in caseLabel', () => {
    // Deadline with caseLabel: 'Smith & <Jones>'
    // Result must contain: 'Smith &amp; &lt;Jones&gt;'
  })
  it('contains 600px outer table width', () => { /* ... */ })
  it('type badge has correct inline style', () => { /* ... */ })
})

describe('buildSubject', () => {
  it('"N deadline" (singular) when count=1', () => { /* ... */ })
  it('"N deadlines" (plural) when count>1', () => { /* ... */ })
  it('"All clear in next 14 days" when count=0', () => { /* ... */ })
})
```

---

### `.env.example` (config, committed template)

**Analog:** None in codebase — first committed env template. Pattern from CONTEXT.md specifics + RESEARCH.md Gmail config example.

**Pattern to copy (RESEARCH.md "Gmail SMTP Config" section):**
```bash
# Copy to .env.local and fill in. DO NOT commit .env.local — it is gitignored.
# .env* is covered by .gitignore (line 11: `.env*`)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=youremail@gmail.com
SMTP_PASS=xxxx xxxx xxxx xxxx
SMTP_FROM=Case Calendar <youremail@gmail.com>
SMTP_TO=youremail@gmail.com
EMAIL_DIGEST_ENABLED=true
```

---

### `src/server/index.ts` (modified — add `startEmailWorker` call)

**Analog:** itself, line 108

**Existing pattern to copy** (index.ts lines 26-27 + 108):
```typescript
// Line 26-27: existing import at top
import { startWallpaperWorker } from './workers/wallpaper.js'

// Line 108: inside serve() callback, inside VITEST guard
startWallpaperWorker()   // WALL-01/02/04/05: fire-and-forget; non-blocking
```
Phase 10 adds parallel line:
```typescript
// New import alongside existing:
import { startEmailWorker } from './workers/email.js'

// Inside serve() callback alongside startWallpaperWorker:
startWallpaperWorker()   // WALL-01/02/04/05: fire-and-forget; non-blocking
startEmailWorker()       // EMAIL-01/02/03: fire-and-forget; no-op when unconfigured
```
Note: `startEmailWorker` returns `Promise<void>` (async); call with `.catch()` or fire-and-forget without await to match wallpaper pattern exactly:
```typescript
void startEmailWorker()  // or startEmailWorker().catch((err) => logger.error({ err }, 'email worker failed'))
```

---

### `src/server/hooks.test.ts` (modified — update assertion)

**Analog:** itself, lines 35-38 (Phase 9 WR-03 named-fn fix applied to wallpaper)

**Existing named-function assertion to copy** (hooks.test.ts lines 35-38):
```typescript
it('startWallpaperWorker is named (Phase 9: not the original anonymous no-op stub)', async () => {
  const { startWallpaperWorker } = await import('./workers/wallpaper.js')
  expect(startWallpaperWorker.name).toBe('startWallpaperWorker')
})
```
Phase 10 adds parallel assertion, AND replaces the current no-op test (lines 40-44):
```typescript
// Replace existing no-op test:
it('startEmailWorker is a no-op (returns undefined, does not throw)', async () => {
  const { startEmailWorker } = await import('./workers/email.js')
  expect(() => startEmailWorker()).not.toThrow()
  expect(startEmailWorker()).toBeUndefined()
})

// With named-function test (Phase 10 WR-03 equivalent):
it('startEmailWorker is named (Phase 10: not the original anonymous no-op stub)', async () => {
  const { startEmailWorker } = await import('./workers/email.js')
  expect(startEmailWorker.name).toBe('startEmailWorker')
})
```

---

### `package.json` (modified — add deps + `email:once` script)

**Analog:** itself, line 20 (wallpaper:once script)

**Existing script pattern** (package.json line 20):
```json
"wallpaper:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/wallpaper.ts --once",
```
Phase 10 adds:
```json
"email:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/email.ts --once",
```

**Dependency check:** `nodemailer` (line 54), `dotenv` (line 48), and `@types/nodemailer` (line 42) are **already present** in package.json as of the current state. No additions required — they were pre-installed. Verify before adding to avoid duplicates.

---

### `docs/DEPLOYMENT.md` (modified — new Phase 10 section)

**Analog:** itself, lines 270-394 (Phase 9 "Desktop Wallpaper" section)

**Section header pattern to copy** (line 270):
```markdown
## Desktop Wallpaper (Phase 9)
```
Phase 10 analog:
```markdown
## Email Digest (Phase 10)
```
Anchor target for `docs-exist.test.ts`: `## Email Digest (Phase 10)`

**Subsection structure to mirror** (Phase 9 has: Overview, Install, NSSM fix, DPI, File Retention, Manual Debug, Resource Usage):
Phase 10 sections:
```
## Email Digest (Phase 10)
### Overview
### Configure SMTP
### Gmail Setup (App Password)
### Manual Debug: email:once
### Troubleshooting
```

**`wallpaper:once` manual debug section to mirror** (lines 373-384):
```markdown
### Manual Debug: wallpaper:once

Use this to verify the full pipeline (screenshot + prune + apply) without waiting for the cron schedule:

```powershell
npm run wallpaper:once
```

**Requirement:** The Hono server must be running...
```
Phase 10 email analog:
```markdown
### Manual Debug: email:once

Use this to send one digest immediately without waiting for the 7:00 AM schedule:

```powershell
npm run email:once
```

**Requirement:** `.env.local` must exist with all SMTP vars set and `EMAIL_DIGEST_ENABLED=true`.
```

**Key DEPLOYMENT.md content requirements** (from CONTEXT.md + RESEARCH.md):
- Gmail App Password note (MUST NOT mention "Less Secure Apps" — removed Sept 2024)
- Exact env var names with descriptions
- TLS port table: 587 (STARTTLS) vs 465 (SMTPS)
- Windows file permissions note for `.env.local`
- `noOverlap: true` behavior explained

---

### `README.md` (modified — add Phase 10 link)

**Analog:** itself, lines 35-39 (Phase 9 Desktop Wallpaper blurb)

**Pattern to copy** (README.md lines 35-39):
```markdown
## Desktop Wallpaper

Your Windows desktop wallpaper auto-regenerates from the deadline view every 30 minutes — and within about 10 seconds of any deadline change...

See [docs/DEPLOYMENT.md — Desktop Wallpaper](./docs/DEPLOYMENT.md#desktop-wallpaper-phase-9) for the install runbook...
```
Phase 10 analog:
```markdown
## Email Digest

A daily 7:00 AM email digest lists all active deadlines for the next 14 days, grouped by date. Configure once with a Gmail App Password; runs automatically as part of the NSSM service.

See [docs/DEPLOYMENT.md — Email Digest](./docs/DEPLOYMENT.md#email-digest-phase-10) for setup: SMTP config, Gmail App Password, env vars, and `email:once` manual trigger.
```

---

### `tests/docs-exist.test.ts` (modified — add Phase 10 anchors)

**Analog:** itself, lines 52-59 (Phase 9 DEPLOYMENT.md anchor pattern)

**Existing anchor pattern to copy** (docs-exist.test.ts lines 52-59 within DEPLOYMENT.md spec):
```typescript
'## Desktop Wallpaper (Phase 9)',
'### NSSM Session 0 Fix',
'### DPI Scaling',
'npx playwright install chromium',
'nssm set $ServiceName ObjectName',
'wallpaper:once',
'Task Scheduler',
```
Phase 10 adds to the `docs/DEPLOYMENT.md` anchors array:
```typescript
'## Email Digest (Phase 10)',
'SMTP_HOST',
'SMTP_PORT',
'EMAIL_DIGEST_ENABLED',
'email:once',
'App Password',
'smtp.gmail.com',
```

**`.env.example` existence check — add to DOCS array:**
```typescript
{
  path: '.env.example',
  anchors: [
    'SMTP_HOST',
    'EMAIL_DIGEST_ENABLED',
    'DO NOT commit .env.local',
  ],
},
```
Also add README.md anchor for the new section:
```typescript
'## Email Digest',
'docs/DEPLOYMENT.md#email-digest-phase-10',
```

---

## Shared Patterns

### Pino Logger (info/warn levels)
**Source:** `src/server/logger.ts` + `src/server/workers/wallpaper.ts` lines 157-162, 177-179
**Apply to:** `email.ts` (success sends log at `info`; verify failures and send failures log at `warn`)
```typescript
// Success path
logger.info({ messageId: info.messageId, count, to: process.env.SMTP_TO }, 'email digest sent')

// Recoverable failure (no retry, next cron tick will retry)
logger.warn({ err }, 'email digest send failed')

// SMTP verify failure at startup
logger.warn({ err }, 'email: SMTP verify failed — digest disabled until config is fixed')
```

### VITEST Guard on Worker Startup
**Source:** `src/server/index.ts` lines 93-111
**Apply to:** `startEmailWorker()` call in index.ts must be inside the `if (process.env.VITEST !== 'true')` block (inside the `serve()` callback), not at module level.

### Worker Must Not Crash Server
**Source:** `src/server/workers/wallpaper.ts` lines 176-183 (catch block prevents server crash)
**Apply to:** `startEmailWorker` — `verify()` failure must `return` (not `throw`); cron callback wraps `sendDigest()` in try/catch.

### SAFE-03: No `new Date(isoString)`
**Source:** `src/shared/lib/date.ts` lines 1-2; `src/shared/lib/buckets.ts` lines 1-3
**Apply to:** `email-render.ts` — all date string → Date conversions must use `parseLocalDate()`. The `tests/date-guard.test.ts` test will catch violations automatically.

### Cron Options Shape
**Source:** `src/server/workers/wallpaper.ts` lines 228-234 (confirmed from `node_modules/node-cron` inspection per RESEARCH.md)
**Apply to:** `email.ts` cron.schedule call — use `{ timezone, noOverlap: true, name }` object shape verbatim.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/server/workers/email-render.ts` (HTML template) | utility | transform | Hand-rolled HTML email `<table>` templates have no analog in this codebase; use RESEARCH.md Pattern 7 (HTML Email Table Structure) as the reference |
| `.env.example` | config | — | First committed env template in the project; pattern comes from RESEARCH.md Gmail SMTP Config section |

---

## Key Observations for Planner

1. **`nodemailer`, `dotenv`, `@types/nodemailer` already in `package.json`** — lines 42, 48, 54 confirm they were pre-installed. The planner task to "add deps" should verify-then-skip rather than add blindly.

2. **`startEmailWorker` must be `async`** — unlike `startWallpaperWorker` (sync), the email worker calls `transporter.verify()` which is async. The function signature changes from `(): void` to `(): Promise<void>`. The call site in `index.ts` must handle this (void expression or `.catch()`).

3. **The existing `hooks.test.ts` test at line 40-44** currently asserts `startEmailWorker` is a no-op returning `undefined`. This test must be **replaced** (not added alongside) with the named-function assertion, because after Phase 10 `startEmailWorker()` is async and no longer returns `undefined` synchronously.

4. **cron expression is 5-field** — `0 7 * * *` (minute hour day month weekday). Not `0 0 7 * * *` (6-field with seconds). The wallpaper worker at line 224 uses `*/30 * * * *` — same 5-field format confirms node-cron's expected syntax.

5. **`email-render.ts` has zero external dependencies** — pure TypeScript functions. No nodemailer import, no queries import. This makes `email-render.test.ts` trivially simple: no `vi.mock()` calls needed at all.

---

## Metadata

**Analog search scope:** `src/server/workers/`, `src/shared/lib/`, `src/server/`, `tests/`, `docs/`
**Files scanned:** 12
**Pattern extraction date:** 2026-05-24

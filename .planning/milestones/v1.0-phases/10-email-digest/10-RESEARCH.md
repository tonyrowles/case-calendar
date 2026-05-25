# Phase 10: Email Digest — Research

**Researched:** 2026-05-24
**Domain:** SMTP email delivery, nodemailer 8.x, HTML email authoring, node-cron scheduling
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **Library** — `nodemailer` 8.x (latest, was discussed as 7.x but 8.x is current `latest`). Add to `dependencies`.
- **Config loader** — `dotenv` package, `dotenv.config({ path: '.env.local' })` at worker startup. `.env.local` is gitignored.
- **Required env vars** — `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_TO`, `EMAIL_DIGEST_ENABLED`
- **Graceful degradation** — When `EMAIL_DIGEST_ENABLED !== 'true'` OR any required var is missing, log `info: email digest disabled` and return without scheduling
- **TLS** — `secure: SMTP_PORT === '465'` (SMTPS); port 587 uses `secure: false` + `requireTLS: true` (STARTTLS)
- **Date window** — Next 14 days + overdue section (date < today, completedAt IS NULL, capped to 30)
- **Grouping** — date ascending; within date, sort by `caseLabel` alphabetically
- **Cron** — `cron.schedule('0 7 * * *', sendDigest, { timezone: process.env.TZ ?? 'America/Los_Angeles', noOverlap: true })`
- **MIME** — plain-text + inline-styled HTML multipart (NO MJML)
- **HTML layout** — single 600px-wide `<table>`, all CSS inline (no `<style>` tag)
- **Type badges** — `background: ${color}; color: #fff; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 600; text-transform: uppercase;` inline
- **Subject** — `Case Calendar digest — N deadline(s) in next 14 days`; `Case Calendar digest — All clear in next 14 days` when 0
- **Manual trigger** — `npm run email:once` runs `tsx src/server/workers/email.ts --once`; entry-point guard at module bottom
- **noOverlap: true** — prevents overlapping cron ticks
- **nodemailer.verify()** at worker startup for fast-fail
- **.env.example** committed; `.env.local` gitignored (`.env*` already in `.gitignore`)

### Claude's Discretion

- Whether to log a one-line `info` heartbeat after each successful send — recommend YES
- Whether to include `Message-ID` header — recommend YES (nodemailer default)
- Whether to set `Date` header explicitly — recommend default (nodemailer auto-sets)
- Whether to add `.env.example` template — recommend YES (committed, zero secrets)
- Whether SMTP_TO can be CSV of multiple recipients — recommend NO (single-user; v3 concern)
- Whether to add `X-Mailer: Case Calendar/v1` header — recommend YES (operational hygiene)

### Deferred Ideas (OUT OF SCOPE)

- Per-deadline alerts (T-minus-N notifications)
- Web UI for configuring SMTP
- Multiple recipients / mailing list
- Per-case digest filtering
- Email-to-task ingestion
- iCal attachment on digest
- MJML / HTML email framework
- Bounce handling / unsubscribe
- Tracking pixels / open tracking
- Catch-up send on startup
- Custom user time (7am hardcoded)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EMAIL-01 | Daily 7:00 AM digest via SMTP listing deadlines for next 14 days, grouped by date with type and case label | node-cron `0 7 * * *` with `noOverlap: true`; digest logic queries `getAllDeadlines()` + `getAllDeadlineTypes()`, filters by `date >= today AND date <= today+14 AND completedAt IS NULL` |
| EMAIL-02 | SMTP config (host/port/from/to) lives in `.env.local`, never committed | `dotenv.config({ path: '.env.local' })` at worker startup before any `process.env` read; `.env*` already in `.gitignore` |
| EMAIL-03 | Digest sent as both plain-text and HTML parts | nodemailer `sendMail({ text: '...', html: '...' })` — nodemailer automatically generates `multipart/alternative` when both are present |
</phase_requirements>

---

## Summary

Phase 10 wires the HOOK-02 `email.ts` stub into a working daily digest. The implementation is a close mirror of Phase 9's wallpaper worker: node-cron schedules a `0 7 * * *` job, a dependency-injection seam (`setSendMailImpl`) isolates tests from live SMTP, and an entry-point guard enables `npm run email:once`. The primary new surface is nodemailer 8.x SMTP transport and a hand-rolled HTML `<table>` email body.

The key version alert: CONTEXT.md referenced "nodemailer 7.x" but the npm registry `latest` tag is **8.0.8** (released 2026-05-23, one day before this research). The 8.0.0 release has exactly one breaking change: error code `'NoAuth'` renamed to `'ENOAUTH'`. The `createTransport`, `sendMail`, and `verify()` API surface is unchanged. Plan should target `nodemailer` at `^8.0.0` (current latest) and note this version upgrade from the CONTEXT.md decision.

The dotenv `path` option (`dotenv.config({ path: '.env.local' })`) is directly supported by dotenv 17.x. The ESM import-ordering constraint means dotenv must be called at the very top of the worker module body before any `process.env` reads — confirmed safe in this worker because email.ts is a leaf module (no static imports that read env at import time).

**Primary recommendation:** Mirror the Phase 9 wallpaper worker structure exactly — same DI seam pattern, same cron options shape, same test mock topology — and add nodemailer + dotenv as the only new runtime dependencies.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| SMTP transport / send | API / Backend (Hono server process) | — | Email is a server-side operation; client never touches SMTP credentials |
| Cron scheduling | API / Backend (node-cron in server process) | — | Same process as wallpaper worker; runs inside VITEST guard |
| Digest content query | Database / Storage (SQLite via better-sqlite3) | — | `getAllDeadlines()` + `getAllDeadlineTypes()` are synchronous better-sqlite3 calls |
| Env config loading | API / Backend (worker startup) | — | `dotenv.config()` runs once at worker init, before `serve()` is called |
| HTML rendering | API / Backend (email-render.ts pure functions) | — | Pure TS — no DOM, no browser; testable with vitest snapshot assertions |
| Plain-text rendering | API / Backend (email-render.ts pure functions) | — | Same as HTML |

---

## Standard Stack

### New Dependencies

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| nodemailer | 8.0.8 (latest) | SMTP client — createTransport, sendMail, verify | Industry standard for Node.js email; 14-year track record; supports MIME multipart, TLS, STARTTLS, OAuth2 natively |
| @types/nodemailer | 8.0.0 | TypeScript types for nodemailer | Official DefinitelyTyped package; aligned with nodemailer 8.x |
| dotenv | 17.4.2 (latest) | Load `.env.local` into `process.env` | Standard pattern; `path` option targets `.env.local` specifically |

### Already in Project (Reused)

| Library | Version | Purpose |
|---------|---------|---------|
| node-cron | 4.2.1 | `0 7 * * *` daily schedule — identical options shape as Phase 9 wallpaper worker |
| date-fns | 4.x | `addDays`, `format` for digest window and display dates |
| pino | 10.x | Structured logging (info on success, warn on recoverable failure) |
| better-sqlite3 / drizzle-orm | project deps | `getAllDeadlines()` + `getAllDeadlineTypes()` queries |

**Installation (new deps only):**
```bash
npm install nodemailer dotenv
npm install --save-dev @types/nodemailer
```

**Version verification (confirmed against npm registry on 2026-05-24):**
```
nodemailer    8.0.8   (latest, published 2026-05-23)
dotenv        17.4.2  (latest, published 2026-04-24)
@types/nodemailer  8.0.0  (latest, published ~2026-02)
```

---

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| nodemailer | npm | ~15 yrs (2011-01-21) | ~10M/wk | github.com/nodemailer/nodemailer | [OK] | Approved |
| dotenv | npm | ~10 yrs | ~50M/wk | github.com/motdotla/dotenv | [OK] | Approved |
| @types/nodemailer | npm | ~5 yrs | ~3M/wk | github.com/DefinitelyTyped | [OK] | Approved |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

No postinstall scripts detected on any of the three packages (`npm view <pkg> scripts.postinstall` returned empty for all).

---

## Architecture Patterns

### System Architecture Diagram

```
Server startup (index.ts)
  └─ startEmailWorker() [inside VITEST !== 'true' guard, parallel to startWallpaperWorker]
       │
       ├─ dotenv.config({ path: '.env.local' })   ← load SMTP creds
       ├─ validate required env vars
       ├─ if EMAIL_DIGEST_ENABLED !== 'true' → log info, return (no-op)
       ├─ createTransport(smtpOptions)            ← nodemailer transporter
       ├─ transporter.verify()                    ← fail-fast on bad creds
       │
       └─ cron.schedule('0 7 * * *', sendDigest, { timezone, noOverlap: true })
                │
                └─ sendDigest()
                     ├─ getAllDeadlines()          ← better-sqlite3 (sync)
                     ├─ getAllDeadlineTypes()      ← better-sqlite3 (sync)
                     ├─ filterAndGroup()          ← overdue (<=30) + 14-day window
                     ├─ renderPlainText()         ← email-render.ts pure fn
                     ├─ renderHTML()              ← email-render.ts pure fn
                     ├─ sendMailImpl({ from, to, subject, text, html })
                     └─ logger.info / logger.warn

Manual trigger (npm run email:once)
  └─ tsx src/server/workers/email.ts --once
       └─ entry-point guard at module bottom → runOnce()
            ├─ dotenv.config({ path: '.env.local' })
            └─ sendDigest() → process.exit(0)
```

### Recommended Project Structure

```
src/server/workers/
├── email.ts              # startEmailWorker, setSendMailImpl, runOnce, entry-point guard
├── email-render.ts       # renderPlainText(), renderHTML() — pure functions, no nodemailer
├── email.test.ts         # cron scheduling, DI seam, graceful degradation, verify() tests
├── email-render.test.ts  # snapshot/inline tests for rendering logic
├── wallpaper.ts          # existing Phase 9
└── wallpaper.test.ts     # existing Phase 9

.env.example              # committed; zero secrets; instructs copy-to-.env.local
docs/DEPLOYMENT.md        # new section: Phase 10: Email Digest
```

### Pattern 1: nodemailer SMTP Transport Setup

```typescript
// Source: nodemailer.com / nodemailer CHANGELOG.md (VERIFIED: npm registry + GitHub changelog)
import nodemailer from 'nodemailer'

const smtpPort = Number(process.env.SMTP_PORT)  // MUST cast: process.env values are strings

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpPort === 465,           // true = SMTPS (port 465); false = STARTTLS (port 587)
  requireTLS: smtpPort !== 465,       // force STARTTLS when NOT using 465
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,      // plain string — NO URL encoding needed; object API is not a URL parser
  },
  // Optional operational headers via defaults (additive in createTransport):
  // defaults: { headers: { 'X-Mailer': 'Case Calendar/v1' } }
})

// Fast-fail: call once at startup; resolves true on success, throws on auth/connection failure
await transporter.verify()
```

### Pattern 2: sendMail Multipart (text + html)

```typescript
// Source: mailtrap.io/blog/sending-emails-with-nodemailer (MEDIUM, cross-verified with nodemailer GitHub)
const info = await transporter.sendMail({
  from: process.env.SMTP_FROM,           // e.g. 'Case Calendar <user@gmail.com>'
  to: process.env.SMTP_TO,
  subject: buildSubject(deadlines),
  text: renderPlainText(deadlines, types),
  html: renderHTML(deadlines, types),
  // nodemailer automatically generates multipart/alternative when both text and html are set
  // Message-ID and Date headers are auto-generated by nodemailer (no manual override needed)
})
logger.info({ messageId: info.messageId, count: deadlines.length }, 'email digest sent')
```

### Pattern 3: DI Seam (mirror of Phase 9 setApplyWallpaper)

```typescript
// Source: wallpaper.ts pattern (VERIFIED: codebase)
export type SendMailFn = (opts: nodemailer.SendMailOptions) => Promise<nodemailer.SentMessageInfo>

let sendMailImpl: SendMailFn = async (opts) => transporter.sendMail(opts)

export function setSendMailImpl(fn: SendMailFn): void {
  sendMailImpl = fn
}
```

Tests override `setSendMailImpl(vi.fn().mockResolvedValue({ messageId: 'test-id' }))`.

### Pattern 4: Entry-Point Guard (Phase 9 CR-02 pattern applied prophylactically)

```typescript
// Source: wallpaper.ts (VERIFIED: codebase, confirmed fix in Phase 9 code review)
import { fileURLToPath } from 'node:url'

// At the bottom of email.ts (after all exports):
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startEmailWorker()
}
```

The guard fires only when tsx executes email.ts directly (`npm run email:once`). When email.ts is imported by index.ts, `import.meta.url !== process.argv[1]` and the guard is skipped.

### Pattern 5: dotenv Loading Order (ESM constraint)

```typescript
// Source: dotenv GitHub README + motdotla/dotenv npm page (VERIFIED: npm registry)
// email.ts — worker body (NOT module-level imports section)
import dotenv from 'dotenv'

// MUST call before any process.env read in this module's body.
// ESM hoisting: static imports execute before any module body code, but this
// module is a leaf (no static imports that read SMTP env vars), so calling
// dotenv.config() first in the function body is safe.
dotenv.config({ path: '.env.local' })

// process.env.SMTP_HOST etc. are now populated
```

**Override behavior:** dotenv does NOT override env vars already set in the OS environment by default. The NSSM service sets `TZ=America/Los_Angeles` via `AppEnvironmentExtra` — this is fine, SMTP vars are only in `.env.local`.

### Pattern 6: node-cron Schedule (confirmed from installed source)

```typescript
// Source: node-cron 4.2.1 dist/cjs/tasks/inline-scheduled-task.js (VERIFIED: codebase inspection)
import cron, { type ScheduledTask } from 'node-cron'

const cronTask: ScheduledTask = cron.schedule(
  '0 7 * * *',        // minute=0, hour=7, every day — NOT seconds-first format
  async () => {
    try {
      await sendDigest()
    } catch (err) {
      logger.warn({ err }, 'email digest send failed')
    }
  },
  {
    timezone: process.env.TZ ?? 'America/Los_Angeles',
    noOverlap: true,   // skips if prior send still in-flight at next 7am tick
    name: 'email-digest-cron',
  }
)
```

**Cron expression format:** node-cron uses standard 5-field POSIX cron (minute hour day month weekday). `0 7 * * *` = fire at minute 0 of hour 7 every day. NOT the 6-field (seconds) format used by some other schedulers.

### Pattern 7: HTML Email Table Structure (Outlook-safe)

```html
<!-- Source: sendhtml.email/blog/html-email-table-attributes + markaplugin.com/blog/html-email-best-practices-2026 (MEDIUM) -->
<table border="0" cellpadding="0" cellspacing="0" role="presentation"
       style="width:600px;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;font-size:14px;">
  <!-- Header row -->
  <tr>
    <td style="background:#1e3a5f;color:#fff;padding:16px 24px;">
      <strong>Case Calendar</strong> &mdash; Next 14 Days
    </td>
  </tr>
  <!-- Per-date header -->
  <tr>
    <td style="background:#f0f4f8;color:#374151;padding:8px 24px;font-weight:600;font-size:12px;">
      MONDAY, JUNE 15
    </td>
  </tr>
  <!-- Deadline row -->
  <tr>
    <td style="padding:10px 24px;border-bottom:1px solid #e5e7eb;">
      <strong>Smith v. Jones</strong>
      <span style="background:#1D4ED8;color:#fff;padding:2px 8px;border-radius:12px;
                   font-size:11px;font-weight:600;text-transform:uppercase;">Filing</span>
      <span style="color:#6b7280;font-size:13px;">Motion to compel</span>
    </td>
  </tr>
</table>
```

**Critical table attributes (all four are required for every structural table):**
- `border="0"` — prevents Outlook from rendering default borders
- `cellpadding="0"` — zeroes default cell padding (Outlook ignores CSS reset for this)
- `cellspacing="0"` — zeroes default cell spacing
- `role="presentation"` — accessibility: tells screen readers this is layout, not data

### Anti-Patterns to Avoid

- **`<style>` tag in `<head>`** — Outlook 2007-2024 strips `<head>` CSS entirely. ALL styling must be inline `style="..."` attributes.
- **CSS flexbox or grid in email** — Outlook renders via Microsoft Word's HTML engine (not a real browser); flex/grid are not supported.
- **`width > 600px` on outer table** — Breaks in Gmail's preview pane. 600px is the universally safe maximum.
- **`new Date(isoString)` in email-render.ts** — Violates SAFE-03. Must use `parseLocalDate()` from `src/shared/lib/date.ts` for any date-string-to-Date conversion.
- **`dotenv.config()` called after a `process.env` read** — The config must be the very first action in the worker startup path before any env var is consumed.
- **`Number(process.env.SMTP_PORT)` omitted** — `process.env` values are always strings; `port: process.env.SMTP_PORT` would pass the string `'587'` where nodemailer expects a number. Use `Number(process.env.SMTP_PORT)` explicitly.
- **Unescaped HTML in email body** — Case label, description, and other user data must have `&`, `<`, `>`, `"` HTML-escaped before insertion into the `html` string. Failure leaks raw user data as HTML structure.
- **Nodemailer connection string (URL) with special chars in password** — Use the object API (`{ auth: { user, pass } }`). URL-based connection strings require percent-encoding for `/`, `@`, `+` in passwords; the object API passes them as plain strings with no encoding required.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SMTP authentication + TLS | Custom TCP socket / TLS handshake | `nodemailer.createTransport()` | OAuth2, STARTTLS, SMTPS, DKIM, connection pooling, retry-on-connection-drop — all hidden behind a 3-line config |
| MIME multipart assembly | Manual `Content-Type: multipart/alternative` boundaries | `sendMail({ text, html })` | nodemailer generates correct boundary tokens, Content-Transfer-Encoding, character set headers |
| SMTP credential verification | Test-send or raw socket probe | `transporter.verify()` | Official method; does NOT send a real email; returns immediately on auth failure |
| Cron / DST scheduling | setTimeout loop or manual clock check | `node-cron` (already installed) | Handles "spring forward" (skip tick) and "fall back" (no double-fire) via `Intl.DateTimeFormat` |

**Key insight:** The MIME multipart layer is subtle — boundary tokens must be unpredictable, encoding must match charset, and content disposition headers have version-specific quirks in Outlook. None of this should be written by hand.

---

## Common Pitfalls

### Pitfall 1: SMTP_PORT String vs Number

**What goes wrong:** `createTransport({ port: process.env.SMTP_PORT })` passes the string `'587'`. Nodemailer accepts it silently in some versions but `secure` logic `smtpPort === 465` evaluates to `false` even for port 465 if `smtpPort` is `'465'` (string vs number strict equality).

**Why it happens:** All `process.env` values are strings; TypeScript may not catch this if types are loose.

**How to avoid:** Always `Number(process.env.SMTP_PORT)` before use. Also keep `secure` computation as `Number(process.env.SMTP_PORT) === 465`.

**Warning signs:** Email sends on port 465 but TLS isn't negotiated (plain SMTP on an encrypted port).

### Pitfall 2: HTML Injection via Unescaped User Data

**What goes wrong:** `<td>${deadline.caseLabel}</td>` — if `caseLabel` contains `&`, `<`, or `>`, the rendered HTML breaks structure. A label like `Smith & Jones` becomes `Smith & Jones` in some clients; `<Case>` would inject a spurious HTML tag.

**Why it happens:** The HTML is a template string; TypeScript has no built-in HTML escaping.

**How to avoid:** Write a tiny `escHtml(s: string): string` helper in `email-render.ts`:
```typescript
function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
```
Apply to every user-provided field: `caseLabel`, `description`, `type.name`.

**Warning signs:** Test case label containing `&` or `<` — renders broken or truncated.

### Pitfall 3: dotenv.config() Called After process.env Read

**What goes wrong:** If any code path reads `process.env.SMTP_HOST` before `dotenv.config()` runs, it gets `undefined`. In ESM, top-level `import` statements execute before any module body code — so if a static import dependency reads env at its module level, dotenv is too late.

**Why it happens:** ESM module evaluation order; dotenv is not magic — it only populates what was not already set.

**How to avoid:** Call `dotenv.config({ path: '.env.local' })` as the very first statement in `startEmailWorker()`, before any validation logic. `email.ts` is a leaf module (doesn't statically import other modules that read SMTP env vars), so worker-startup-time config is safe.

**Warning signs:** All SMTP vars are `undefined` even though `.env.local` exists.

### Pitfall 4: node-cron 6-Field vs 5-Field Cron Expression

**What goes wrong:** Some cron libraries use a 6-field format where the first field is seconds (`0 0 7 * * *`). node-cron uses 5-field POSIX (`0 7 * * *`). Using 6-field `0 0 7 * * *` in node-cron would mean "at second 0, minute 0, hour 7" — which node-cron would reject or misparse.

**Why it happens:** Muscle memory from libraries like `node-schedule` that support seconds fields.

**How to avoid:** `0 7 * * *` for node-cron. Confirmed from node-cron README and codebase (Phase 9 wallpaper uses `*/30 * * * *` — same 5-field format).

**Warning signs:** `cron.validate('0 0 7 * * *')` returns `false` in node-cron.

### Pitfall 5: nodemailer 8.x Error Code Change

**What goes wrong:** Phase 10 error-handling code that catches `err.code === 'NoAuth'` silently fails to catch authentication errors.

**Why it happens:** nodemailer 8.0.0 renamed the error code from `'NoAuth'` to `'ENOAUTH'`. Code written against 7.x examples uses the old code.

**How to avoid:** Use `err.code === 'ENOAUTH'` for authentication failures. Or, since Phase 10 doesn't differentiate error codes (just logs and moves on), this is only a pitfall if error code checks are added. CONTEXT.md specifies no-retry on failure, so generic `catch (err) { logger.warn }` is sufficient.

**Warning signs:** Auth failures silently swallowed if code checks for `'NoAuth'`.

### Pitfall 6: SAFE-03 Violation in email-render.ts

**What goes wrong:** `new Date(deadline.date)` in `email-render.ts` to format display dates. This violates SAFE-03 (date parsing prohibition) and produces off-by-one on DST boundaries.

**Why it happens:** Natural instinct to parse an ISO string with `new Date()`.

**How to avoid:** Use `parseLocalDate(deadline.date)` from `src/shared/lib/date.ts` for all date-string-to-Date conversions. For date arithmetic (14-day window), use `addDaysIso` pattern from `buckets.ts` or date-fns `addDays` with a `parseLocalDate` base.

**Warning signs:** `tests/date-guard.test.ts` would catch `new Date(isoString)` calls.

### Pitfall 7: Gmail and Less-Secure Apps (Historical Trap)

**What goes wrong:** DEPLOYMENT.md or user docs mention "Allow Less Secure Apps" in Gmail — a feature Google removed in September 2024.

**Why it happens:** Pre-2024 documentation and tutorials reference this setting.

**How to avoid:** DEPLOYMENT.md must state: "Google removed 'Less Secure Apps' in September 2024. You must use a Gmail App Password. Generate one at accounts.google.com/security → 2-Step Verification → App passwords. 2FA must be enabled on the account."

**Warning signs:** Any mention of "Less Secure Apps" in docs.

### Pitfall 8: verify() Throwing at Worker Startup

**What goes wrong:** `transporter.verify()` throws (bad SMTP creds) and crashes the entire Hono server process.

**Why it happens:** If `verify()` is called at top-level without try/catch, the unhandled rejection propagates to the server's error handler.

**How to avoid:** Wrap `verify()` in try/catch inside `startEmailWorker()`. On failure, log `warn` and either return (disable digest) or log and continue (let the cron tick fail-safe). CONTEXT.md implies fail-fast but server must NOT crash. Recommended: log warn + skip scheduling on verify failure.

```typescript
try {
  await transporter.verify()
  logger.info('email: SMTP connection verified')
} catch (err) {
  logger.warn({ err }, 'email: SMTP verify failed — digest disabled until config is fixed')
  return  // don't schedule the cron
}
```

---

## Code Examples

### nodemailer createTransport (complete, production-ready)

```typescript
// Source: nodemailer GitHub CHANGELOG.md (8.0.x API confirmed stable) + mailtrap.io guide
import nodemailer from 'nodemailer'

function buildTransporter() {
  const port = Number(process.env.SMTP_PORT)
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,  // force STARTTLS on 587; ignored when secure: true
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,  // no URL encoding — object API, not connection string
    },
  }, {
    // Defaults applied to every sendMail call from this transporter
    headers: { 'X-Mailer': 'Case Calendar/v1' },
  })
}
```

### Plain-Text Render Function (skeleton)

```typescript
// Source: CONTEXT.md specifics section (VERIFIED: locked decision)
// In email-render.ts
export function renderPlainText(
  grouped: { date: string; deadlines: DigestDeadline[] }[],
  overdue: DigestDeadline[]
): string {
  const lines: string[] = []
  if (overdue.length > 0) {
    lines.push('=== OVERDUE ===')
    for (const d of overdue) {
      lines.push(formatLine(d))
    }
    lines.push('')
  }
  for (const { date, deadlines } of grouped) {
    // format(parseLocalDate(date), 'EEEE, MMMM d') from date-fns
    lines.push(`=== ${formatDateHeader(date)} ===`)
    for (const d of deadlines) {
      lines.push(formatLine(d))
    }
    lines.push('')
  }
  return lines.join('\n')
}

function formatLine(d: DigestDeadline): string {
  const desc = d.description ? ` — ${d.description}` : ''
  return `[${d.date}] ${d.caseLabel} — ${d.typeName}${desc}`
}
```

### __resetForTests Pattern (mirror Phase 9)

```typescript
// Source: wallpaper.ts (VERIFIED: codebase)
let cronTask: ScheduledTask | null = null
let transporter: nodemailer.Transporter | null = null

export function __resetForTests(): void {
  if (cronTask) {
    cronTask.destroy()
    cronTask = null
  }
  transporter = null
  sendMailImpl = async () => { throw new Error('sendMailImpl not set') }
}
```

### Gmail SMTP Config (.env.local example)

```bash
# Copy to .env.local — DO NOT commit .env.local (gitignored)
# Source: mailtrap.io/blog/nodemailer-gmail + Google support (MEDIUM)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=youremail@gmail.com
SMTP_PASS=xxxx xxxx xxxx xxxx   # 16-char App Password — NOT your account password
SMTP_FROM=Case Calendar <youremail@gmail.com>
SMTP_TO=youremail@gmail.com
EMAIL_DIGEST_ENABLED=true
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Gmail "Allow Less Secure Apps" | Gmail App Password (2FA required) | Sept 2024 | All Gmail SMTP integrations must use App Passwords |
| nodemailer 7.x error code 'NoAuth' | nodemailer 8.x error code 'ENOAUTH' | Feb 2026 (8.0.0) | Only affects code that explicitly catches that error code |
| MJML / Mailchimp templates | Hand-rolled `<table>` for simple digests | — | For simple single-column digests, `<table>` is sufficient and zero-dep |
| CSS in `<style>` tag | All inline `style="..."` attributes | Permanent Outlook limitation | Outlook's Word rendering engine strips `<head>` CSS |

**Deprecated/outdated:**
- Gmail "Less Secure Apps Access": removed by Google September 2024; any documentation referencing it is stale
- nodemailer 7.x: still functional but `latest` is now 8.x; 8.0.0 breaking change is only the error code rename

---

## Validation Architecture

> `workflow.nyquist_validation` not explicitly false in config — section included.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.x |
| Config file | `vitest.config.ts` (project root) |
| Quick run command | `cross-env TZ=America/Los_Angeles vitest run src/server/workers/email` |
| Full suite command | `cross-env TZ=America/Los_Angeles vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| EMAIL-01 | Cron fires at 7am with noOverlap | unit (vi.mock node-cron) | `vitest run src/server/workers/email.test.ts` | ❌ Wave 0 |
| EMAIL-01 | sendDigest queries DB and renders | unit (vi.mock queries) | `vitest run src/server/workers/email.test.ts` | ❌ Wave 0 |
| EMAIL-01 | 14-day filter logic correct | unit (pure logic) | `vitest run src/server/workers/email-render.test.ts` | ❌ Wave 0 |
| EMAIL-01 | Overdue section (date < today, completedAt null, capped at 30) | unit | `vitest run src/server/workers/email-render.test.ts` | ❌ Wave 0 |
| EMAIL-01 | Grouping by date asc, sort by caseLabel within date | unit | `vitest run src/server/workers/email-render.test.ts` | ❌ Wave 0 |
| EMAIL-02 | Disabled gracefully when EMAIL_DIGEST_ENABLED unset | unit | `vitest run src/server/workers/email.test.ts` | ❌ Wave 0 |
| EMAIL-02 | verify() failure disables digest without crashing server | unit | `vitest run src/server/workers/email.test.ts` | ❌ Wave 0 |
| EMAIL-03 | renderPlainText produces correct line format | unit snapshot | `vitest run src/server/workers/email-render.test.ts` | ❌ Wave 0 |
| EMAIL-03 | renderHTML produces valid table structure | unit snapshot | `vitest run src/server/workers/email-render.test.ts` | ❌ Wave 0 |
| EMAIL-03 | renderHTML escapes special chars in caseLabel | unit | `vitest run src/server/workers/email-render.test.ts` | ❌ Wave 0 |
| EMAIL-03 | Subject line singular/plural, "All clear" when 0 | unit | `vitest run src/server/workers/email.test.ts` | ❌ Wave 0 |
| EMAIL-03 | DI seam: setSendMailImpl mock captures call args | unit | `vitest run src/server/workers/email.test.ts` | ❌ Wave 0 |
| — | hooks.test.ts: startEmailWorker is named function | update existing | `vitest run src/server/hooks.test.ts` | ✅ exists |
| — | docs-exist.test.ts: DEPLOYMENT.md Email section anchor | update existing | `vitest run tests/docs-exist.test.ts` | ✅ exists |
| — | docs-exist.test.ts: .env.example exists | add to existing | `vitest run tests/docs-exist.test.ts` | ✅ exists |

**Test topology (mirrors wallpaper.test.ts exactly):**

```typescript
// email.test.ts mock structure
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

`email-render.test.ts` needs NO mocks — pure functions with deterministic output.

### Sampling Rate

- **Per task commit:** `cross-env TZ=America/Los_Angeles vitest run src/server/workers/email`
- **Per wave merge:** `cross-env TZ=America/Los_Angeles vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `src/server/workers/email.test.ts` — covers EMAIL-01, EMAIL-02, DI seam, cron scheduling
- [ ] `src/server/workers/email-render.ts` — pure render functions (created in Wave 0 or Wave 1, must exist before render tests)
- [ ] `src/server/workers/email-render.test.ts` — covers EMAIL-03 render output, escape logic, subject line

*(No framework gaps — Vitest already configured. No new test infrastructure needed beyond the new files.)*

---

## Environment Availability

**Step 2.6: External SMTP is a runtime dependency, not a build-time one.**

The email worker gracefully no-ops when `EMAIL_DIGEST_ENABLED !== 'true'`, so SMTP availability is not a blocker for server startup or tests. The table below is informational only.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| nodemailer (npm) | email.ts SMTP transport | After `npm install` | 8.0.8 | — |
| dotenv (npm) | .env.local loading | After `npm install` | 17.4.2 | — |
| External SMTP server | Live email send | ✗ (not checked — user provides) | — | Worker no-ops when EMAIL_DIGEST_ENABLED unset |
| .env.local file | SMTP credentials | ✗ (intentionally not committed) | — | Worker no-ops and logs until file is created |

**Missing dependencies with no fallback:** None that block server startup or CI.

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No new auth surface — existing CORS + loopback binding unchanged |
| V3 Session Management | no | No sessions involved |
| V4 Access Control | no | No new routes — email is server-side only |
| V5 Input Validation | yes | Zod already validates deadline data at write time; digest reads DB-validated data |
| V6 Cryptography | no | TLS handled entirely by nodemailer + SMTP server negotiation |
| V7 Error Handling | yes | Errors logged at warn level; no SMTP error details sent to client (no client involved) |

### Threat Model for Phase 10

| Threat | Category (STRIDE) | Control |
|--------|-------------------|---------|
| SMTP credentials in .env.local | Information Disclosure | `.env*` in `.gitignore` (confirmed); `.env.example` contains no secrets; DEPLOYMENT.md instructs on file permissions |
| SMTP_PASS with special characters treated as URL | Tampering | Use object API (`auth: { user, pass }`) — NOT connection string URL; no encoding required |
| HTML injection via user deadline data | Tampering | `escHtml()` helper in email-render.ts for all user-provided fields |
| Email body exposes all deadline data to wrong recipient | Information Disclosure | `SMTP_TO` is a single env var controlled by the user; no CC/BCC fields; no multi-recipient logic |
| SMTP server misconfigured to relay to third parties | Information Disclosure | This is the user's SMTP provider responsibility; DEPLOYMENT.md should note to use trusted providers (Gmail, self-hosted) |
| verify() failure leaks internal error to server log | Information Disclosure | Logs use `logger.warn` (pino) — logs are local; no log shipping configured in Phase 1 |
| Duplicate email on cron overlap | Denial of Service | `noOverlap: true` prevents overlapping cron ticks |

**Windows file permissions note:** `.env.local` should be readable only by the user running the NSSM service. DEPLOYMENT.md should include: "On Windows, right-click `.env.local` → Properties → Security → restrict to the service account only."

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | nodemailer 8.x `createTransport`, `sendMail`, and `verify()` have the same API surface as 7.x | Standard Stack, Code Examples | Wrong: plan tasks use incorrect API; mitigated by slopcheck + GitHub changelog confirming only one breaking change (error code rename) |
| A2 | node-cron `Intl.DateTimeFormat`-based timezone correctly handles DST skip (spring forward) by firing at 8am once and "fall back" by not double-firing at 7am | Common Pitfalls | Wrong: DST edge case — low risk for a daily digest (missing one day vs. sending twice); no mitigation beyond documented behavior |
| A3 | Gmail will continue to accept App Password SMTP auth on smtp.gmail.com:587 in 2026 | DEPLOYMENT.md content | Wrong: Google may require OAuth2-only; mitigation: DEPLOYMENT.md should mention alternative providers (SendGrid, Postmark, self-hosted) |
| A4 | `dotenv.config({ path: '.env.local' })` called inside `startEmailWorker()` is early enough because email.ts has no static imports that read SMTP env vars at import time | Code Examples | Wrong: if a future static import reads env at module level; mitigated by calling dotenv first in startEmailWorker before all else |

---

## Open Questions

1. **nodemailer 7.x vs 8.x version target**
   - What we know: CONTEXT.md says "7.x"; npm `latest` is 8.0.8 (published 2026-05-23)
   - What's unclear: Whether the user explicitly pinned to 7.x or just used training-knowledge version number
   - Recommendation: Plan should target `^8.0.0` (current latest) and document the one breaking change (error code rename). No material API difference for this use case.

2. **dotenv already in project?**
   - What we know: `dotenv` is NOT currently in `package.json` (confirmed by reading package.json); node-cron was added in Phase 9 without dotenv
   - What's unclear: Nothing — dotenv is genuinely absent and must be added
   - Recommendation: Add `dotenv` to `dependencies` (not devDependencies — used at runtime by the worker)

---

## Sources

### Primary (HIGH confidence)
- `nodemailer` npm registry (`npm view nodemailer`) — version 8.0.8, published 2026-05-23, created 2011
- `dotenv` npm registry (`npm view dotenv`) — version 17.4.2, published 2026-04-24
- `@types/nodemailer` npm registry — version 8.0.0
- `node_modules/node-cron/dist/cjs/tasks/inline-scheduled-task.js` — confirmed `TaskOptions` type: `{ timezone?, name?, noOverlap?, maxExecutions?, maxRandomDelay? }` (VERIFIED: codebase inspection of installed 4.2.1)
- `node_modules/node-cron/dist/cjs/time/localized-time.js` — confirmed `Intl.DateTimeFormat` used for timezone (VERIFIED: codebase inspection)
- `node_modules/dotenv/lib/main.d.ts` — confirmed `path` option, `override` behavior (VERIFIED: codebase inspection of installed 17.4.2)
- `src/server/workers/wallpaper.ts` — DI seam pattern, entry-point guard, cron options, `__resetForTests` pattern (VERIFIED: codebase)
- GitHub nodemailer/nodemailer CHANGELOG.md — 8.0.0 breaking change = error code rename only (CITED: raw.githubusercontent.com/nodemailer/nodemailer/master/CHANGELOG.md)

### Secondary (MEDIUM confidence)
- sendhtml.email/blog/html-email-table-attributes — HTML email table attributes (border, cellpadding, cellspacing, role) verified against WooCommerce dev docs
- mailtrap.io/blog/nodemailer-gmail — Gmail SMTP settings, App Password requirement (cross-verified with dev.to/likhit article)
- mailtrap.io/blog/sending-emails-with-nodemailer — sendMail text+html example, verify() usage
- markaplugin.com/blog/html-email-best-practices-2026 — 600px width standard, inline CSS requirement

### Tertiary (LOW confidence)
- WebSearch result summary: node-cron DST behavior — marked [ASSUMED] in Assumptions Log (A2)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified against npm registry; API confirmed from CHANGELOG and installed source
- Architecture: HIGH — mirrors Phase 9 wallpaper worker exactly; DI seam and cron options inspected from installed node_modules
- HTML email pitfalls: MEDIUM — sourced from multiple 2025-2026 articles; Outlook behavior is well-documented and stable
- node-cron DST: LOW — implementation uses Intl.DateTimeFormat (confirmed) but DST skip/double-fire behavior not independently verified

**Research date:** 2026-05-24
**Valid until:** 2026-06-24 (nodemailer is actively released; check for 8.x patch versions before installing)

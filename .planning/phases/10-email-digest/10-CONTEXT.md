# Phase 10: Email Digest - Context

**Gathered:** 2026-05-24
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Wire the Phase 1 HOOK-02 `email.ts` stub into a working daily digest:

1. **nodemailer** SMTP client reads config from `.env.local` (gitignored); graceful no-op when unconfigured
2. **node-cron** triggers `0 7 * * *` daily (TZ-aware); mirrors Phase 9 wallpaper worker pattern
3. **Digest content** — next 14 days of active (non-completed) deadlines, grouped by date, sorted by case label within date
4. **MIME multipart** — plain-text + inline-styled HTML; HTML uses `<table>`-based layout for Outlook/Apple Mail compatibility; type badges colored from DB `deadline_types.color`
5. **`npm run email:once`** manual trigger script (applies Phase 9's entry-point guard fix)

NOT in this phase:
- Per-deadline alerts (digest only)
- Web UI for managing email settings (env-only configuration)
- Multiple recipients / mailing list
- Bounce handling / retry queue
- HTML email framework (MJML, Tailwind — too heavyweight)
- iCal attachment on digest (Phase 7 ICS feed covers that use case)
- NL Cmd+K → Phase 11

</domain>

<decisions>
## Implementation Decisions

### SMTP Client + Config Loading (EMAIL-02)

- **Library** — `nodemailer` ^8.0.0 (current latest per research; breaking change limited to error code `NoAuth` → `ENOAUTH` from 7.x → 8.x — irrelevant here). Industry standard, supports MIME multipart, auth, TLS, STARTTLS natively. Add to `dependencies`. Also add `dotenv` (NOT yet installed) and `@types/nodemailer` (dev).
- **Config loader** — `dotenv` package (add to dependencies), `dotenv.config({ path: '.env.local' })` at worker startup. `.env.local` is gitignored.
- **Required env vars** —
  - `SMTP_HOST` (e.g., `smtp.gmail.com`)
  - `SMTP_PORT` (e.g., `587` or `465`)
  - `SMTP_USER` (auth username; often the email)
  - `SMTP_PASS` (auth password / app-specific password)
  - `SMTP_FROM` (display From; e.g., `Case Calendar <user@example.com>`)
  - `SMTP_TO` (single recipient — the lawyer)
  - `EMAIL_DIGEST_ENABLED` (must equal `'true'` for the worker to schedule; default disabled)
- **Graceful degradation** — When `EMAIL_DIGEST_ENABLED !== 'true'` OR any required var is missing, `startEmailWorker()` logs `info: email digest disabled (set EMAIL_DIGEST_ENABLED=true in .env.local)` and returns without scheduling. Preserves current behavior. Server startup unaffected.
- **TLS handling** — `secure: SMTP_PORT === '465'` (SMTPS); when 587 (or other), use `secure: false` + `requireTLS: true` (STARTTLS). Document both common provider configs (Gmail 587, generic 465) in DEPLOYMENT.md.
- **No `.env.example` commit** required, but DEPLOYMENT.md will document the exact var names and one sample line.

### Digest Content & MIME (EMAIL-01, EMAIL-03)

- **Date window** — Next 14 days starting today (per ROADMAP success criterion 1). Compute via `addDays(today, 14)` from date-fns. Filter deadlines: `date >= today AND date <= today+14 AND completedAt IS NULL`.
- **Overdue section** — If any unfinished overdue exist (date < today AND completedAt IS NULL), prepend an "Overdue" section before the date groups. Caps to most recent 30 to avoid flooding.
- **Grouping + ordering** — Group by date ascending; within each date, sort by `caseLabel` alphabetically.
- **Line format (plain text)** — `[YYYY-MM-DD] {case} — {type} — {description}` (description omitted if empty). One deadline per line. Date headers `=== {weekday}, {Month D} ===` between groups.
- **Empty state (plain text)** — "No deadlines in the next 14 days." (Still send the email — the lawyer notices it didn't get sent vs. got sent with zero count; "all clear" is informative.)
- **HTML format** — Hand-rolled `<table>`-based layout, all CSS inline (Outlook strips `<style>` tags reliably). Structure:
  - Single 600px-wide table (Outlook-safe)
  - Header: app name + date range
  - Overdue table (if applicable) — red header bar
  - Per-date sub-tables: date header + rows
  - Each row: date column (12 chars), case (font-weight 600), colored type pill (background = `deadline_types.color`, white text), description (muted)
- **Subject line** — `Case Calendar digest — {N} deadline{s} in next 14 days` (singular/plural correct). When 0 deadlines: `Case Calendar digest — All clear in next 14 days`.
- **From header** — Uses `SMTP_FROM` env var verbatim. `Reply-To` = same as `SMTP_FROM` (single-user app).
- **No tracking pixels / open tracking** — Privacy.

### Scheduling, Worker Wiring & Manual Trigger

- **Cron schedule** — `cron.schedule('0 7 * * *', sendDigest, { timezone: process.env.TZ ?? 'America/Los_Angeles', noOverlap: true })`. 7:00 AM daily, DST-respecting.
- **Worker startup** — `startEmailWorker()` called fire-and-forget from `src/server/index.ts` after `serve()` succeeds, inside the existing `VITEST !== 'true'` guard (mirrors Phase 9 startWallpaperWorker pattern).
- **Manual trigger** — `npm run email:once` runs `tsx src/server/workers/email.ts --once`. Module-level entry-point guard at bottom: `if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { runOnce() }` (the Phase 9 CR-02 pattern applied prophylactically).
- **Failure handling** — nodemailer rejection → `logger.warn({ err }, 'email digest send failed')`. NO retry (avoid duplicate sends). Next 7am cron tick is the next attempt. `noOverlap: true` prevents the catastrophic case of an in-flight send overlapping with the next cron tick.
- **First-run behavior** — Schedule starts immediately; first digest fires at the next 7am LA-time after server boot. No catch-up send on startup.

### Claude's Discretion

- Whether to log a one-line `info` heartbeat after each successful send (`logger.info({ count, to: SMTP_FROM }, 'email digest sent')`) — recommend YES; helps debug "did the cron fire?"
- Whether to include a `Message-ID` header (nodemailer auto-generates) — recommend YES (default behavior)
- Whether to set `Date` header explicitly (nodemailer auto-sets) — recommend default
- Whether to add a `.env.example` template (committed) showing var names with empty/redacted values — recommend YES; it's a great onboarding hint and contains zero secrets
- Whether SMTP_TO can be a CSV of multiple recipients — recommend NO for v2 (single-user app; multi-recipient is a v3 use case)
- Whether to add an `X-Mailer: Case Calendar/v1` header — recommend YES (operational hygiene)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/server/workers/email.ts` — Phase 1 HOOK-02 stub `startEmailWorker(): void { /* no-op */ }`. Phase 10 fills the body.
- `src/server/queries.ts` — `getAllDeadlines()` for the digest data; type colors via `getAllDeadlineTypes()` (existing).
- `src/server/logger.ts` — pino logger; reuse same pattern as wallpaper worker.
- `src/server/index.ts` — Phase 9 already imports `startWallpaperWorker`; Phase 10 adds parallel `startEmailWorker` import + call.
- `src/server/hooks.test.ts` — existing assertions for hook stub presence; update like Phase 9 did.
- `src/shared/lib/buckets.ts` — `groupByBucket` provides Overdue / Today / ThisWeek / NextWeek / Later already; digest can reuse Overdue group + reconstruct the 14-day window.
- `src/shared/lib/date.ts` — `parseLocalDate`, `toISODateString`, etc. Reuse for date arithmetic.
- `node-cron` package — already in dependencies (Phase 9).
- `tsx` — already in dev dependencies for `wallpaper:once`.

### Established Patterns
- Workers in `src/server/workers/` with corresponding `.test.ts` files
- pino structured logging at `info` (success) / `warn` (recoverable failure) levels
- `process.platform` guards (not needed for email — cross-platform SMTP)
- Cross-env TZ pattern in npm scripts
- Dependency injection seam for testing (Phase 9 `setApplyWallpaper` pattern → Phase 10 `setSendMailImpl`)
- vi.useFakeTimers + vi.advanceTimersByTimeAsync for time-sensitive worker tests
- Phase 9 entry-point guard: `if (fileURLToPath(import.meta.url) === process.argv[1])` at module bottom

### Integration Points

NEW:
- `src/server/workers/email.test.ts` (CREATE)
- `src/server/workers/email-render.ts` (CREATE — pure functions for plain-text + HTML rendering; testable without nodemailer)
- `src/server/workers/email-render.test.ts` (CREATE)
- `.env.example` (CREATE — committed template; zero secrets)

MODIFIED:
- `src/server/workers/email.ts` — replace stub with full implementation
- `src/server/index.ts` — add `startEmailWorker()` call inside VITEST guard
- `src/server/hooks.test.ts` — update assertion to match named-function check (mirror Phase 9 CR-WR-03 fix)
- `package.json` — add `nodemailer`, `@types/nodemailer`, `dotenv` deps; add `email:once` script
- `docs/DEPLOYMENT.md` — new "Phase 10: Email Digest" section (Gmail SMTP example, app password notes, env vars, troubleshooting)
- `README.md` — link to new DEPLOYMENT.md section
- `tests/docs-exist.test.ts` — anchors for new section + `.env.example` exists check
- `.gitignore` — confirm `.env.local` is gitignored (likely already covered; verify)

</code_context>

<specifics>
## Specific Ideas

- The HTML email's 600px-wide outer table is the universally-supported width for Outlook 2007-2024 + Apple Mail; do not exceed it.
- Type-badge inline style: `background: ${color}; color: #fff; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 600; text-transform: uppercase;`
- The plain-text version uses `=== Monday, June 15 ===` as date headers (3 equals, weekday + month/day) — visually distinct in monospace mail readers.
- The "All clear" subject when zero deadlines is friendly + parseable — the lawyer can mute these via Gmail filters if desired.
- DEPLOYMENT.md must include the Gmail-specific notes: "Use an App Password from accounts.google.com/security (not your account password); 2FA must be enabled."
- nodemailer's `verify()` method can be called at worker startup to fail-fast if SMTP creds are bad — recommend calling it once and logging the result.
- `noOverlap: true` on the cron prevents the case where a slow SMTP server holds the worker past the next 7am tick. Without this, two emails could send.
- The `.env.example` should clearly state at the top: `# Copy to .env.local and fill in. DO NOT commit .env.local — it is gitignored.`

</specifics>

<deferred>
## Deferred Ideas

- **Per-deadline alerts (T-minus-N notifications)** — out of v2; PROJECT.md "Proactive alerts in Phase 1" is excluded; v3 if requested
- **Web UI for configuring SMTP** — env-only is simpler and matches the local-first ethos
- **Multiple recipients** — single-user tool; v3 if firms adopt
- **Per-case digest filtering** — v3
- **Email-to-task ingestion** — out of scope (this is one-way out, not in)
- **iCal attachment** — Phase 7 ICS feed already covers external-calendar sync; no need to duplicate in email
- **MJML / HTML email framework** — adds 1MB+ dep; hand-rolled `<table>` is sufficient
- **Bounce handling / unsubscribe** — single-recipient self-served context; no need
- **Tracking pixels / open tracking** — explicit privacy NO
- **Catch-up send on startup** — if server was down at 7am, no make-up send (would be confusing for the lawyer at, say, 11am)
- **Custom user time** — 7am hardcoded matches the goal explicitly; configurability is v3

</deferred>

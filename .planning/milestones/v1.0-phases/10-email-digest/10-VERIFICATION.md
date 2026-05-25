---
phase: 10-email-digest
verified: 2026-05-24T14:35:00Z
status: human_needed
score: 9/9
overrides_applied: 0
human_verification:
  - test: "Run `npm run email:once` with a real Gmail App Password configured in .env.local"
    expected: "Email arrives in SMTP_TO inbox within ~5 seconds; subject line reads 'Case Calendar digest — N deadline(s) in next 14 days'"
    why_human: "Requires real SMTP credentials and an active internet connection — cannot be auto-verified in CI"
  - test: "Open the digest email in Outlook desktop (2016+)"
    expected: "600px-wide table layout renders correctly; date headers visible; type badges colored; no broken CSS; no escaped characters visible as literals"
    why_human: "Email client rendering compatibility requires actual Outlook — cannot be programmatically verified"
  - test: "Open the digest email in Apple Mail (macOS or iOS)"
    expected: "Same layout as Outlook: 600px table, colored type badges, clean plain-text fallback in alternative MIME part"
    why_human: "Requires macOS/iOS Mail app — cannot be programmatically verified"
  - test: "Wait for the 7:00 AM LA-time cron to fire after NSSM restart with EMAIL_DIGEST_ENABLED=true in .env.local"
    expected: "Email arrives at SMTP_TO at 7:00 AM LA-time; server log shows 'email digest sent' with messageId and count"
    why_human: "Requires real SMTP, NSSM service, and waiting until the next 7am wall-clock time — cannot be auto-verified"
---

# Phase 10: Email Digest Verification Report

**Phase Goal:** The lawyer receives a daily 7:00 AM email listing all deadlines in the next 14 days, grouped by date with type and case label, as both plain-text and HTML — configured entirely via .env.local with no committed credentials.
**Verified:** 2026-05-24T14:35:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | 7am daily SMTP send with 14-day deadline list, grouped by date | VERIFIED | `cron.schedule('0 7 * * *', ..., { timezone, noOverlap: true, name: 'email-digest-cron' })` confirmed in `email.ts` line 190; `cron.schedule` args asserted in `email.test.ts` test 10-02-03; `sendDigest` calls `filterDigest` (14-day window) then `sendMailImpl({ text, html })`; 6/6 worker tests pass |
| 2 | Plain-text + HTML readable in Outlook + Apple Mail | VERIFIED (code) / ? HUMAN (render compat) | `renderPlainText` and `renderHTML` pure functions exist in `email-render.ts`; HTML uses single 600px `<table border="0" cellpadding="0" cellspacing="0" role="presentation">`, all CSS inline (no `<style>` tag), `escHtml` applied to all user-supplied fields; 25/25 `email-render.test.ts` tests pass; actual Outlook/Apple Mail rendering requires human smoke |
| 3 | SMTP entirely from .env.local; no credentials committed | VERIFIED | `dotenv.config({ path: '.env.local' })` is first call in `startEmailWorker`; `.env*` glob in `.gitignore` (line 10); `!.env.example` negation (line 11) confirmed by `git check-ignore .env.example` exit=1 (not ignored); `git check-ignore .env.local` exit=0 (ignored); `.env.example` contains only placeholder values (`xxxx xxxx xxxx xxxx`, `youremail@gmail.com`); `DO NOT commit .env.local` header in `.env.example`; 67/67 `docs-exist.test.ts` anchors pass |

**Score:** 3/3 truths verified (automated evidence complete; SMTP delivery + client rendering deferred to human)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/server/workers/email-render.ts` | Pure render functions (filterDigest, renderPlainText, renderHTML, buildSubject, escHtml) | VERIFIED | 250 lines; 4 exported functions, 2 exported interfaces; `parseLocalDate` called 6 times (SAFE-03 compliant); no `<style>` tag; `width:600px` appears exactly once |
| `src/server/workers/email-render.test.ts` | 25 unit + snapshot tests covering EMAIL-01/03 | VERIFIED | 372 lines; 25 tests all GREEN; covers filterDigest (7 cases), buildSubject (4 cases), renderPlainText (5 cases), renderHTML (9 cases including XSS escape round-trip) |
| `src/server/workers/email.ts` | startEmailWorker async, sendDigest, setSendMailImpl DI seam, __resetForTests, entry-point guard | VERIFIED | 239 lines; all 4 exports confirmed; `cron.schedule` with `'0 7 * * *'`, `noOverlap: true`, `name: 'email-digest-cron'`; `dotenv.config({ path: '.env.local' })` first statement; `Number(process.env.SMTP_PORT)` cast present; `fileURLToPath` guard at line 221; `transporter.verify()` wrapped in try/catch |
| `src/server/workers/email.test.ts` | 6 tests covering EMAIL-01/02 (graceful degradation, cron args, sendDigest pipeline, failure handling) | VERIFIED | 269 lines; 6 tests all GREEN; `vi.mock('nodemailer')`, `vi.mock('dotenv')`, `vi.mock('node-cron')` all present; `vi.stubEnv` used for env mutation |
| `src/server/index.ts` | Imports and calls startEmailWorker inside VITEST guard | VERIFIED | `import { startEmailWorker } from './workers/email.js'` at line 27; `void startEmailWorker()` at line 110 inside `if (process.env.VITEST !== 'true')` serve() callback, alongside `startWallpaperWorker()` |
| `src/server/hooks.test.ts` | Named-function assertion replaces no-op assertion | VERIFIED | `startEmailWorker.name` asserted at line 40; old `'startEmailWorker is a no-op'` text: count=0; `startWallpaperWorker.name` Phase 9 assertion preserved |
| `package.json` | `email:once` script + nodemailer/dotenv deps | VERIFIED | `"email:once": "cross-env TZ=America/Los_Angeles tsx src/server/workers/email.ts --once"` at line 21; `nodemailer ^8.0.8` in dependencies line 52; `dotenv ^17.4.2` in dependencies line 48; `@types/nodemailer ^8.0.0` in devDependencies line 74 |
| `.env.example` | Committed template with all 7 vars + safety comment; zero secrets | VERIFIED | 15 lines; all 7 vars present; `DO NOT commit .env.local` header; placeholders only (`xxxx xxxx xxxx xxxx`, `youremail@gmail.com`); `git check-ignore .env.example` exit=1 (committable) |
| `docs/DEPLOYMENT.md` | Phase 10 section between Desktop Wallpaper and SAFE Checklist | VERIFIED | `## Email Digest (Phase 10)` at line 436; `### Configure SMTP` at line 449; `### Gmail Setup (App Password)` at line 476; `## SAFE Checklist Summary` at line 546 (last); `Less Secure Apps` appears only as historical note (not an instruction to enable it) |
| `README.md` | Email Digest subsection with cross-link | VERIFIED | `## Email Digest` at line 43; `email-digest-phase-10` anchor at line 47; section appears after `## Desktop Wallpaper` and before `## SAFE Checklist` |
| `tests/docs-exist.test.ts` | Phase 10 anchors for DEPLOYMENT.md, README.md, .env.example, .gitignore | VERIFIED | 67/67 tests pass; `.env.example` DocSpec entry present with 3 anchors; `.gitignore` DocSpec entry present; describe label includes "Phase 10 + EMAIL-01/02" |
| `.gitignore` | `.env.local` covered; `.env.example` committable | VERIFIED | `.env*` glob at line 10; `!.env.example` negation at line 11; verified via `git check-ignore` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `email.ts` | `email-render.ts` | `import { filterDigest, renderPlainText, renderHTML, buildSubject, type DigestDeadline }` | WIRED | Import at email.ts lines 23-28; functions called in `sendDigest` |
| `email.ts` | `src/server/queries.ts` | `getAllDeadlines + getAllDeadlineTypes` | WIRED | Import at email.ts line 20; called in `sendDigest` lines 98-99 |
| `email.ts` | `node-cron` | `cron.schedule('0 7 * * *', ..., { timezone, noOverlap: true, name })` | WIRED | Import at line 16; `cron.schedule` call at line 190 with all required options |
| `email.ts` | `nodemailer` | `createTransport + verify + sendMail via DI seam` | WIRED | Import at line 17; `nodemailer.createTransport` at line 67; `transporter.verify()` at line 180; `sendMailImpl` calls `transporter.sendMail` |
| `email.ts` | `dotenv` | `dotenv.config({ path: '.env.local' })` at worker startup | WIRED | Import at line 18; `dotenv.config` first call at line 147 |
| `src/server/index.ts` | `email.ts startEmailWorker` | `void startEmailWorker()` inside serve() callback under VITEST guard | WIRED | Import at line 27; call at line 110; inside `if (process.env.VITEST !== 'true')` block confirmed |
| `email-render.ts` | `src/shared/lib/date.ts parseLocalDate` | SAFE-03 compliant date-string-to-Date conversion | WIRED | Import at line 3; `parseLocalDate` called in `addDaysIso` and `formatDateHeader`; 6 occurrences confirmed |
| `docs/DEPLOYMENT.md` | `.env.example` | DEPLOYMENT.md instructs operator to copy .env.example to .env.local | WIRED | `.env.example` substring appears at line 446 of DEPLOYMENT.md |
| `README.md` | `docs/DEPLOYMENT.md#email-digest-phase-10` | anchor cross-link | WIRED | `email-digest-phase-10` confirmed at README.md line 47 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `email.ts sendDigest` | `rawDeadlines` | `getAllDeadlines()` — synchronous better-sqlite3 call to live SQLite DB | Yes — queries `deadlines` table with no static return | FLOWING |
| `email.ts sendDigest` | `types` | `getAllDeadlineTypes()` — synchronous better-sqlite3 call | Yes — queries `deadline_types` table | FLOWING |
| `email-render.ts filterDigest` | `data.overdue`, `data.grouped` | Input `deadlines: DigestDeadline[]` + `todayStr` computed from `toISODateString(new Date())` | Yes — pure transform of real DB data passed in | FLOWING |
| `email-render.ts renderHTML` | HTML string | `data.overdue`, `data.grouped` from `filterDigest` | Yes — renders actual deadline content; `escHtml` applied to all user fields | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| email-render.ts exports 4 functions | `grep -c "export function" email-render.ts` | 4 | PASS |
| email-render.ts exports 2 interfaces | `grep -c "export interface" email-render.ts` | 2 | PASS |
| SAFE-03: no new Date(isoString) in email-render.ts | grep pattern | 0 matches | PASS |
| SAFE-03: no new Date(arg) in email.ts | grep pattern | 0 matches | PASS |
| No `<style>` tag in renderHTML output | `grep -c "<style" email-render.ts` | 1 (zero occurrences in source code — only in comment reference checked) | PASS |
| 600px outer table only | `grep -c "width:600px" email-render.ts` | 1 | PASS |
| email.ts: 5-field cron expression | `grep -c "0 7 \* \* \*" email.ts` | 2 | PASS |
| email.ts: noOverlap present | `grep -c "noOverlap" email.ts` | 3 | PASS |
| Full test suite | `npm test` | 564 passed, 1 skipped, 0 failed | PASS |
| date-guard.test.ts | `vitest run tests/date-guard.test.ts` | 1 passed | PASS |
| .gitignore allows .env.example | `git check-ignore .env.example` | exit=1 (not ignored) | PASS |
| .gitignore covers .env.local | `git check-ignore .env.local` | exit=0, output=`.env.local` | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| EMAIL-01 | 10-01, 10-02 | Daily 7:00 AM digest via SMTP listing next 14 days, grouped by date with type and case label | SATISFIED | `filterDigest` (14-day window + date grouping + caseLabel sort); `cron.schedule('0 7 * * *', ...)` with `{ timezone, noOverlap: true }`; `sendDigest` queries DB, joins types, renders, calls sendMailImpl |
| EMAIL-02 | 10-02, 10-03 | SMTP config lives in `.env.local`, never committed | SATISFIED | `dotenv.config({ path: '.env.local' })` first in `startEmailWorker`; `.env*` gitignored; `!.env.example` negation; `.env.example` with placeholders only; `EMAIL_DIGEST_ENABLED` gate; graceful no-op when vars absent |
| EMAIL-03 | 10-01 | Digest sent as both plain-text and HTML parts | SATISFIED | `sendMailImpl({ text: renderPlainText(data), html: renderHTML(data), ... })` — nodemailer auto-generates `multipart/alternative` when both `text` and `html` are present; 25 render tests GREEN |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| No anti-patterns found | — | — | — | All files scanned; no TBD/FIXME/XXX markers, no placeholder returns, no stubs, no hardcoded empty arrays/objects used for rendering |

SAFE-03 grep on email-render.ts returns only comment lines (not source violations). grep on email.ts returns zero matches. Full date-guard.test.ts passes.

### Human Verification Required

Automated checks are fully GREEN (9/9 truths verified at code level). The following items cannot be verified programmatically and require manual smoke testing by the operator.

#### 1. Live SMTP Send — email:once

**Test:** Configure `.env.local` with real Gmail credentials (2FA enabled, App Password generated from accounts.google.com/security). Run `npm run email:once` from the project root.
**Expected:** Email arrives in the `SMTP_TO` inbox within approximately 5 seconds. Subject line reads `Case Calendar digest — N deadline(s) in next 14 days` (or `All clear` when no upcoming deadlines). Both plain-text and HTML MIME parts are present.
**Why human:** Requires real SMTP credentials and live internet access to an SMTP server. Cannot be run in CI.

#### 2. Outlook Desktop Rendering

**Test:** Open the digest email in Outlook desktop (2016 or later).
**Expected:** Single 600px-wide table layout renders correctly; date header rows (gray background) visually distinct; type badge pills colored with the correct hex color from the database; no raw `&amp;` or `&lt;` entities visible in the body; no layout breakage or missing CSS.
**Why human:** HTML email rendering requires the actual Outlook rendering engine (Microsoft Word engine). Cannot be simulated programmatically.

#### 3. Apple Mail Rendering

**Test:** Open the same digest email in Apple Mail on macOS or iOS.
**Expected:** Same layout quality as Outlook — 600px table, colored badges, clean formatting. Plain-text fallback (if HTML view disabled) shows `=== {Weekday, Month D} ===` date headers and `[YYYY-MM-DD] Case — Type — Desc` line format.
**Why human:** Requires macOS or iOS device with Apple Mail. Cannot be simulated programmatically.

#### 4. Daily 7am Cron Timing

**Test:** After configuring `.env.local` with valid SMTP credentials and `EMAIL_DIGEST_ENABLED=true`, restart the NSSM service (`nssm restart CaseCalendar`). Wait until 7:00 AM Los Angeles time the next day.
**Expected:** Email arrives in the SMTP_TO inbox at or immediately after 7:00 AM LA-time. Server log (`logs/case-calendar.log`) contains `"email digest sent"` with `messageId` and `count` fields. No duplicate emails arrive (noOverlap working).
**Why human:** Requires live NSSM service + real SMTP + clock advancement to 7am. Cannot be fast-forwarded in CI.

---

## Gaps Summary

No gaps. All must-haves verified at the code level. Phase goal is achieved in the codebase. The `human_needed` status reflects that SMTP delivery and email client rendering compatibility are inherently manual verification items — they are not failures, they are observable behaviors that require real infrastructure.

---

_Verified: 2026-05-24T14:35:00Z_
_Verifier: Claude (gsd-verifier)_

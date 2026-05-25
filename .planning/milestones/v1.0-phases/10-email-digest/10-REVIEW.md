---
phase: 10-email-digest
reviewed: 2026-05-24T15:00:00Z
depth: standard
files_reviewed: 12
files_reviewed_list:
  - src/server/workers/email.ts
  - src/server/workers/email-render.ts
  - src/server/workers/email.test.ts
  - src/server/workers/email-render.test.ts
  - src/server/index.ts
  - src/server/hooks.test.ts
  - .env.example
  - .gitignore
  - docs/DEPLOYMENT.md
  - README.md
  - tests/docs-exist.test.ts
  - package.json
findings:
  critical: 0
  warning: 2
  info: 4
  total: 6
status: issues_found
---

# Phase 10: Code Review Report

**Reviewed:** 2026-05-24T15:00:00Z
**Depth:** standard
**Files Reviewed:** 12
**Status:** issues_found

## Summary

Phase 10 wires the email digest worker — nodemailer SMTP transport, node-cron daily scheduling, plain-text + HTML rendering, DI seam for tests, and dotenv-based credential loading. The architecture is sound and closely mirrors the Phase 9 wallpaper worker. All focus areas checked out: SAFE-03 is clean (no `new Date(isoString)` in email-render.ts), `escHtml` is applied to all user-supplied fields (caseLabel, typeName, description), `verify()` failure is caught and returns without crashing, TLS port logic is correct, cron options include `noOverlap: true` and timezone, and `.env.local` is gitignored while `.env.example` is committed with placeholder values only.

Two warnings are present: an unescaped CSS injection surface in type color badges (documented as accepted risk but not fully mitigated), and a control-flow ordering issue where `--once` mode is silently blocked by the `EMAIL_DIGEST_ENABLED` gate. Four info items cover test quality gaps. No blockers.

---

## Warnings

### WR-01: `typeColor` Is Interpolated Unescaped Into HTML `style` Attribute

**File:** `src/server/workers/email-render.ts:88`
**Issue:** `d.typeColor` is interpolated directly into a `style="background:${d.typeColor};..."` attribute without HTML-escaping. The rationale is "T-10-CSS accepted risk — DB-validated hex from `deadline_types.color`". The Zod schema at `src/shared/schemas/deadlineType.ts:8` constrains `color` to `/^#[0-9A-Fa-f]{6}$/`, which does prevent CSS injection from new deadlineType records.

However, the `#6b7280` fallback for unknown/deleted types is hardcoded (line 112 of email.ts) and safe. The risk window is narrow: a DB value that bypassed Zod validation at write time (e.g., via direct SQLite writes or a future schema migration that loosens the constraint). The code comment documents this as accepted, but the mitigation is only a regex pattern enforced at write time, not at render time.

**Fix:** Add escHtml to `typeColor` as defense-in-depth, or add an explicit hex-format assertion at render time:
```typescript
// In rowTemplate, replace:
`<span style="background:${d.typeColor};color:#fff;...`

// With a runtime assertion guard:
const safeColor = /^#[0-9A-Fa-f]{6}$/.test(d.typeColor) ? d.typeColor : '#6b7280'
`<span style="background:${safeColor};color:#fff;...`
```
This costs nothing and eliminates the accepted-risk window entirely. Alternatively, `escHtml(d.typeColor)` would also close it, since `#1D4ED8` contains no characters that escHtml transforms.

---

### WR-02: `--once` Is Gated Behind `EMAIL_DIGEST_ENABLED` — Silent No-Op Trap

**File:** `src/server/workers/email.ts:150-163`
**Issue:** The `EMAIL_DIGEST_ENABLED !== 'true'` guard (line 150) fires before the `--once` check (line 163). If a user runs `npm run email:once` with `EMAIL_DIGEST_ENABLED` absent or unset in `.env.local`, the function returns at line 152 printing "email digest disabled" — the email is never sent, and the exit code is 0 (the function returns normally). The process then hangs because `process.exit()` is never reached.

This inverts user expectation: `email:once` is a manual debug/test trigger, not a scheduled cron. It should not require the `EMAIL_DIGEST_ENABLED` flag to fire — that flag is meaningful for suppressing the 7am cron, not for ad-hoc sends.

By contrast, `wallpaper.ts` checks `--once` first (line 206) before any platform gates, matching the "manual trigger bypasses guards" semantic.

DEPLOYMENT.md line 511 documents the requirement (`EMAIL_DIGEST_ENABLED=true must be present`) and `.env.example` pre-sets it to `true`, which mitigates user surprise during normal setup. But the process does not call `process.exit(1)` on this path — it returns `void` — so any caller or CI script checking the exit code would see 0 (success) even though nothing was sent.

**Fix:** Move the `--once` check before the `EMAIL_DIGEST_ENABLED` guard:
```typescript
export async function startEmailWorker(): Promise<void> {
  dotenv.config({ path: '.env.local' })

  // --once: validate required vars then send immediately, bypassing enabled gate
  if (process.argv.includes('--once')) {
    const missing = REQUIRED_ENV.filter((k) => !process.env[k])
    if (missing.length > 0) {
      logger.error({ missing }, 'email digest --once: missing required env vars')
      process.exit(1)
    }
    await buildAndWireTransporter()
    try {
      await sendDigest()
      process.exit(0)
    } catch (err) {
      logger.error({ err }, 'email digest --once failed')
      process.exit(1)
    }
  }

  // Normal startup path: check enabled gate
  if (process.env.EMAIL_DIGEST_ENABLED !== 'true') {
    logger.info('email digest disabled (set EMAIL_DIGEST_ENABLED=true in .env.local)')
    return
  }
  // ... rest unchanged
}
```

---

## Info

### IN-01: `--once` Control Flow Has No Unit Test Coverage

**File:** `src/server/workers/email.test.ts`
**Issue:** The six tests cover graceful degradation, cron scheduling, `sendDigest` pipeline, and `verify()` failure. No test exercises the `--once` branch (lines 163-172 of email.ts). Since `--once` calls `process.exit()`, testing it requires either mocking `process.exit` or skipping it — but it is feasible with `vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('exit') })`.

The risk is low (the wallpaper worker has the same gap), but `--once` is the primary user-facing debug tool. A test would catch the WR-02 ordering issue automatically on future refactors.

**Fix:** Add a test using `vi.spyOn(process, 'exit')` to verify `--once` calls `sendDigest` and exits 0 on success, exits 1 on send failure:
```typescript
it('--once: calls sendDigest and exits 0 on success', async () => {
  setEnv()
  vi.spyOn(process, 'argv', 'get').mockReturnValue([...process.argv, '--once'])
  const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never)
  const sendSpy = vi.fn().mockResolvedValue({ messageId: 'x' })
  em.setSendMailImpl(sendSpy)

  await em.startEmailWorker()

  expect(sendSpy).toHaveBeenCalledTimes(1)
  expect(exitSpy).toHaveBeenCalledWith(0)
})
```

---

### IN-02: Test Uses Invalid Calendar Dates (April 31–35)

**File:** `src/server/workers/email-render.test.ts:49-58`
**Issue:** The overdue-cap test generates 35 deadlines with dates `2026-04-01` through `2026-04-35`. April has 30 days; `2026-04-31` through `2026-04-35` are not real calendar dates. `filterDigest` uses lexicographic string comparison (`d.date < todayStr`), so invalid date strings are treated as overdue and the test passes — but the comment on line 57 acknowledges this: "2026-04-35 doesn't exist but let's check ordering."

This is not a production bug (the DB enforces date format via Zod at write time), but tests should use valid data so the comment's caveat does not grow stale if the function is ever changed to use `parseLocalDate` for filtering.

**Fix:** Use dates `2026-03-01` through `2026-03-31` (31 days in March) plus four from a prior month for a total of 35 valid overdue dates:
```typescript
// Use March (31 days) + 4 days from February for exactly 35 valid overdue dates
for (let i = 1; i <= 31; i++) {
  overdueDates.push(mk({ id: i, date: `2026-03-${String(i).padStart(2, '0')}`, caseLabel: `Case ${i}` }))
}
for (let i = 1; i <= 4; i++) {
  overdueDates.push(mk({ id: 31 + i, date: `2026-02-${String(i).padStart(2, '0')}`, caseLabel: `Case ${31 + i}` }))
}
```

---

### IN-03: Test Assertions on `opts.from` / `opts.to` Use Weak `toBeTruthy()`

**File:** `src/server/workers/email.test.ts:239-240`
**Issue:** Test 10-02-04 asserts `expect(opts.from).toBeTruthy()` and `expect(opts.to).toBeTruthy()`. Since `setEnv()` stubs `SMTP_FROM='from@example.com'` and `SMTP_TO='to@example.com'`, stricter equality checks are both possible and more protective:

```typescript
// Replace:
expect(opts.from).toBeTruthy()
expect(opts.to).toBeTruthy()

// With:
expect(opts.from).toBe('from@example.com')
expect(opts.to).toBe('to@example.com')
```

The weak check would pass even if `sendDigest` accidentally swapped FROM and TO.

---

### IN-04: `.env.example` Pre-Sets `EMAIL_DIGEST_ENABLED=true`

**File:** `.env.example:15`
**Issue:** The template file ships with `EMAIL_DIGEST_ENABLED=true`. A user who copies `.env.example` to `.env.local` and fills in valid SMTP credentials will have the daily cron activated immediately on the next service restart without taking any deliberate opt-in action. The placeholder credentials (`xxxx xxxx xxxx xxxx`) cause `verify()` to fail gracefully (no cron is scheduled), so there is no harm from a partially-filled file. But once real credentials are filled in, the digest fires automatically — the user may expect to need to explicitly flip a flag.

DEPLOYMENT.md section "Configure SMTP" step 2 says "fill in all seven variables" which implicitly includes `EMAIL_DIGEST_ENABLED=true`, so this is arguably intentional. Noting for awareness: the comment block in `.env.example` says "If EMAIL_DIGEST_ENABLED is not 'true' ... the worker no-ops" which implies the default is disabled — but the actual value in the file contradicts that.

**Fix (optional):** Either set `EMAIL_DIGEST_ENABLED=false` in `.env.example` with an explicit comment "Change to true to enable", or add a comment above the current `true` line explaining it is intentionally pre-set:
```bash
# Set to 'true' when you're ready to start receiving daily emails:
EMAIL_DIGEST_ENABLED=true
```

---

## Checklist: Focus Areas

| # | Focus Area | Result |
|---|-----------|--------|
| 1 | SAFE-03: no `new Date(isoString)` in email-render.ts | PASS — `parseLocalDate` used throughout; `new Date()` (no args) in email.ts:95 is permitted |
| 2 | XSS: `escHtml` applied to all user-supplied fields | PASS — caseLabel, typeName, description all escaped; typeColor unescaped but schema-validated (WR-01) |
| 3 | Graceful degradation when `EMAIL_DIGEST_ENABLED` unset | PASS — returns with info log; no cron, no transport |
| 4 | `verify()` failure does not crash server | PASS — wrapped in try/catch; logs warn, returns |
| 5 | TLS port handling: `secure=true` on 465, `requireTLS=true` on non-465 | PASS — `smtpPort === 465` and `smtpPort !== 465` correctly cast via `Number()` |
| 6 | Cron: `0 7 * * *` + timezone + `noOverlap:true` | PASS — all three present; confirmed by test 10-02-03 |
| 7 | Entry-point guard: `fileURLToPath` pattern | PASS — matches wallpaper worker; guard skips on import |
| 8 | DI seam: `setSendMailImpl` for tests | PASS — seam present; default throws; reset in `__resetForTests` |
| 9 | No retry on send failure | PASS — catch in cron callback logs warn, no retry, stays scheduled |
| 10 | `.env.local` not committed | PASS — `.env*` glob in .gitignore line 11; `git check-ignore` verified |
| 11 | `.env.example` committed; no real credentials | PASS — placeholder values only; `!.env.example` negation in .gitignore |
| 12 | Outlook-safe HTML: 600px table, inline styles, no `<style>`, `role="presentation"` | PASS — all four attributes present; no `<style>` tag in output |
| 13 | Subject pluralization: 1 / N / "All clear" | PASS — three branches; tested |
| 14 | `dotenv.config({ path: '.env.local' })` first in startEmailWorker | PASS — line 147; before any `process.env` read |
| 15 | `--once` before `EMAIL_DIGEST_ENABLED` gate | FAIL — gate fires first; `email:once` silently no-ops if flag absent (WR-02) |

---

_Reviewed: 2026-05-24T15:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

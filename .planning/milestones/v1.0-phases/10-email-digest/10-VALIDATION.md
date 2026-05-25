---
phase: 10
slug: email-digest
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-24
---

# Phase 10 — Validation Strategy

> Per-phase validation contract.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `cross-env TZ=America/Los_Angeles npx vitest run src/server/workers/email` |
| **Full suite command** | `npm test` |
| **Estimated runtime** | ~14s (full suite) |

---

## Sampling Rate

- **After every task commit:** task-specific test file
- **After every plan wave:** `npm test`
- **Before `/gsd:verify-work`:** Full suite green
- **Max feedback latency:** 15s

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 10-01-01 | 01 | 1 | EMAIL-03 | — | Plain-text render line format | unit (snapshot) | `npx vitest run src/server/workers/email-render.test.ts` | ❌ W0 | ⬜ pending |
| 10-01-02 | 01 | 1 | EMAIL-03 | T-10-XSS | HTML render with inline-styled `<table>` + escape user data | unit (snapshot) | same file | ❌ W0 | ⬜ pending |
| 10-01-03 | 01 | 1 | EMAIL-01 | — | 14-day window filter + group + sort | unit (pure) | same file | ❌ W0 | ⬜ pending |
| 10-01-04 | 01 | 1 | EMAIL-01 | — | Overdue section cap at 30 most recent | unit | same file | ❌ W0 | ⬜ pending |
| 10-01-05 | 01 | 1 | EMAIL-03 | — | Subject pluralization + "All clear" | unit | same file | ❌ W0 | ⬜ pending |
| 10-02-01 | 02 | 2 | EMAIL-02 | T-10-ENV | Worker no-ops gracefully when EMAIL_DIGEST_ENABLED unset | unit (mock dotenv) | `npx vitest run src/server/workers/email.test.ts` | ❌ W0 | ⬜ pending |
| 10-02-02 | 02 | 2 | EMAIL-02 | — | nodemailer.verify() failure → digest disabled, server stays up | unit | same file | ❌ W0 | ⬜ pending |
| 10-02-03 | 02 | 2 | EMAIL-01 | — | cron.schedule called with `0 7 * * *` + TZ + noOverlap:true | unit (mock cron) | same file | ❌ W0 | ⬜ pending |
| 10-02-04 | 02 | 2 | EMAIL-01 | — | sendDigest queries DB and calls sendMail with text+html | unit (DI seam) | same file | ❌ W0 | ⬜ pending |
| 10-02-05 | 02 | 2 | EMAIL-02 | T-10-LEAK | sendMail rejection → logger.warn, no crash, no retry | unit | same file | ❌ W0 | ⬜ pending |
| 10-03-01 | 03 | 3 | EMAIL-02 | — | `.env.example` exists with all required var names | docs-exist | `npx vitest run tests/docs-exist.test.ts` | ✅ (extend) | ⬜ pending |
| 10-03-02 | 03 | 3 | EMAIL-01, EMAIL-02 | — | DEPLOYMENT.md has Phase 10 section + Gmail App Password note | docs-exist | same file | ✅ (extend) | ⬜ pending |
| 10-03-03 | 03 | 3 | EMAIL-02 | — | `.gitignore` covers `.env.local` (or `.env*` glob) | static check | `npx vitest run tests/docs-exist.test.ts` | ✅ (extend) | ⬜ pending |
| 10-03-04 | 03 | 3 | EMAIL-01 | — | hooks.test.ts updated to assert startEmailWorker is named function | unit | `npx vitest run src/server/hooks.test.ts` | ✅ (extend) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

New files:
- `src/server/workers/email-render.ts` (pure render functions)
- `src/server/workers/email-render.test.ts` (snapshot + unit)
- `src/server/workers/email.test.ts` (mocked nodemailer + node-cron)
- `.env.example` (committed template with all var names)

Tests to extend:
- `tests/docs-exist.test.ts` — anchors for Phase 10 DEPLOYMENT.md section + `.env.example` exists + `.gitignore` covers `.env.local`
- `src/server/hooks.test.ts` — replace stub assertion with named-function check (mirror Phase 9 WR-03 fix)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Daily 7am send actually arrives at user's inbox | EMAIL-01 | Requires real SMTP + waiting until 7am next day | Configure `.env.local` with real Gmail credentials + App Password. Restart NSSM service. Wait for next 7am. Verify email arrives. |
| `npm run email:once` sends a test email immediately | EMAIL-01 | Requires real SMTP | After configuring `.env.local`, run `npm run email:once` from project root. Verify email arrives in `SMTP_TO` inbox within ~5 seconds. |
| HTML renders correctly in Outlook | EMAIL-03 | Requires Outlook to render and visually inspect | Open the digest email in Outlook desktop (2016+). Verify: 600px max width, date headers, type badges colored, no broken layout, no missing CSS. |
| HTML renders correctly in Apple Mail | EMAIL-03 | Requires macOS or iOS Mail app | Open in Apple Mail. Verify same as Outlook: layout, badges, escaping. |
| Plain-text renders correctly in mutt / terminal mail readers | EMAIL-03 | Requires terminal mail reader | Open the same email in mutt or `mail` CLI. Verify line format `[YYYY-MM-DD] case — type — desc` displays cleanly. |
| `.env.local` permissions are restrictive on Windows | EMAIL-02 | OS-level file permission check | After creating `.env.local`, right-click → Properties → Security; confirm only your user has Read access (not Everyone or Users). |

---

## Validation Sign-Off

- [ ] All tasks have automated verify or manual procedure
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (3 new test/render files + .env.example)
- [ ] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter (after Wave 0 files are scaffolded)

**Approval:** pending

---
phase: 10-email-digest
plan: "03"
subsystem: docs
tags: [email, deployment, runbook, env-example, docs, gitignore, ci-gate]
dependency_graph:
  requires: ["10-02"]
  provides: ["EMAIL-01-operator-runbook", "EMAIL-02-env-template-gitignore"]
  affects: ["docs/DEPLOYMENT.md", "README.md", ".env.example", ".gitignore", "tests/docs-exist.test.ts"]
tech_stack:
  added: []
  patterns: ["docs-exist anchor convention", ".gitignore negation for .env.example"]
key_files:
  created:
    - .env.example
    - .planning/phases/10-email-digest/10-03-SUMMARY.md
  modified:
    - docs/DEPLOYMENT.md
    - README.md
    - tests/docs-exist.test.ts
    - .gitignore
decisions:
  - "Add !.env.example negation to .gitignore after .env* glob — preserves catch-all while allowing template to be committed"
  - "DEPLOYMENT.md Email Digest section uses same phase-insertion pattern as Phase 8 and 9"
  - "docs-exist.test.ts gains two new top-level DocSpec entries (.env.example and .gitignore)"
metrics:
  duration: "18m"
  completed: "2026-05-24"
  tasks_completed: 3
  files_changed: 5
---

# Phase 10 Plan 03: Env Template + Docs + CI Gates Summary

Closed the Phase 10 deployment loop by shipping the operator-facing artifacts that turn Plan 02's working email worker into something the lawyer can actually configure and run: a committed `.env.example` template, a DEPLOYMENT.md runbook section with Gmail App Password walkthrough, a README.md cross-link, and docs-exist.test.ts CI protection for all new anchors.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Create .env.example + verify .gitignore | 44cb5c2 | `.env.example` (created, 15 lines), `.gitignore` (+ `!.env.example` negation) |
| 2 | Add Email Digest section to DEPLOYMENT.md + README.md | e7e9c76 | `docs/DEPLOYMENT.md` (+ 110 lines), `README.md` (+ 8 lines) |
| 3 | Extend docs-exist.test.ts with Phase 10 anchors | c49468b | `tests/docs-exist.test.ts` (+ 25 lines, 1 deletion) |

## Files Created/Modified

| File | Change | Detail |
|------|--------|--------|
| `.env.example` | Created (15 lines) | All 7 SMTP vars + safety comment; placeholder values only; `DO NOT commit .env.local` header |
| `.gitignore` | Modified (1 line added) | `!.env.example` negation after `.env*` glob; `.env.local` still covered |
| `docs/DEPLOYMENT.md` | Modified (+110 lines) | New `## Email Digest (Phase 10)` section with 8 H3 subsections |
| `README.md` | Modified (+8 lines) | New `## Email Digest` subsection with cross-link to DEPLOYMENT.md#email-digest-phase-10 |
| `tests/docs-exist.test.ts` | Modified (+25 lines, -1 line) | Phase 10 anchors, 2 new DocSpec entries, updated describe label |

## DEPLOYMENT.md Phase 10 Section Structure

Inserted between `## Desktop Wallpaper (Phase 9)` and `## SAFE Checklist Summary`:

1. `## Email Digest (Phase 10)` — H2 overview paragraph
2. `### Overview` — cron schedule, digest scope, format, opt-in gate
3. `### Configure SMTP` — 7-row env var table + 2-row TLS port table
4. `### Gmail Setup (App Password)` — step-by-step; historical note on Less Secure Apps removal Sept 2024
5. `### Windows File Permissions for .env.local` — Security tab ACL instructions; NSSM LogonUser note
6. `### Manual Debug: email:once` — command, requirements, behavior; one-shot flag clarification
7. `### Troubleshooting` — 8 symptom/cause/fix rows
8. `### Resource Usage` — ~5 MB resident, no disk attachments, one connection/day

## docs-exist.test.ts Anchor Diff

### README.md entry (appended):
- `'## Email Digest'`
- `'docs/DEPLOYMENT.md#email-digest-phase-10'`

### docs/DEPLOYMENT.md entry (appended):
- `'## Email Digest (Phase 10)'`
- `'### Configure SMTP'`
- `'### Gmail Setup (App Password)'`
- `'SMTP_HOST'`
- `'EMAIL_DIGEST_ENABLED'`
- `'email:once'`
- `'App Password'`
- `'smtp.gmail.com'`

### New DocSpec entry — .env.example:
```
{ path: '.env.example', anchors: ['SMTP_HOST', 'EMAIL_DIGEST_ENABLED', 'DO NOT commit .env.local'] }
```

### New DocSpec entry — .gitignore:
```
{ path: '.gitignore', anchors: ['.env'] }
```

### describe label updated to include Phase 10 + EMAIL-01/02

## Requirements Addressed

| Requirement | Resolution |
|-------------|-----------|
| EMAIL-01 | Operator can now follow DEPLOYMENT.md runbook to enable daily 7am digest: Gmail App Password walkthrough, TLS port choice, `email:once` manual test |
| EMAIL-02 | `.env.example` committed as template; `.env.local` gitignored via `.env*` glob; `!.env.example` negation allows template through; Windows ACL section in DEPLOYMENT.md |

## Threat Dispositions

| Threat ID | Disposition | Evidence |
|-----------|-------------|---------|
| T-10-COMMIT | Mitigated | `.env*` glob covers `.env.local`; `!.env.example` negation verified; `DO NOT commit .env.local` anchored in docs-exist test |
| T-10-FAKE-CREDS | Mitigated | `.env.example` uses `youremail@gmail.com` and `xxxx xxxx xxxx xxxx` placeholders; no real domain or credential format |
| T-10-LSA | Mitigated | DEPLOYMENT.md states "Less Secure Apps was removed by Google in September 2024" as historical note; instructs App Password path; EAUTH row in Troubleshooting |
| T-10-WIN-ACL | Mitigated | `### Windows File Permissions for .env.local` subsection: Security tab → remove Users group → keep owner with Read |
| T-10-NEGATION | Accepted | Low likelihood; if `!.env.example` is removed, docs-exist.test.ts immediately reports `.env.example missing` |
| T-10-DOCDRIFT | Mitigated | 8 new anchors in docs-exist.test.ts protect all critical Phase 10 headings and content substrings |

## Manual Smoke Checklist (Operator Steps)

- [ ] Copy `.env.example` to `.env.local`; fill with real Gmail App Password (2FA must be enabled)
- [ ] Run `npm run email:once`; verify email arrives in inbox within ~5 seconds
- [ ] Open the email in Outlook desktop and Apple Mail; verify HTML renders and plain-text fallback is readable
- [ ] Confirm Windows ACL on `.env.local`: Properties → Security → restrict to your user account
- [ ] Restart NSSM service: `nssm restart CaseCalendar`
- [ ] Wait for next 7:00 AM LA-time; verify daily cron fires (check logs/case-calendar.log)

## Phase 10 Completion Summary

All three Phase 10 plans are now complete:

| Plan | Description | Requirements |
|------|-------------|-------------|
| 10-01 | Research + Nodemailer schema | EMAIL-03 (research) |
| 10-02 | Email worker implementation (node-cron + Nodemailer + dotenv + DI seam) | EMAIL-01, EMAIL-02 |
| 10-03 | Env template + docs + CI gates (this plan) | EMAIL-01, EMAIL-02 |

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check

All required files committed and present.

## Self-Check: PASSED

- `.env.example` exists: FOUND
- `SMTP_HOST` in `.env.example`: FOUND (1 occurrence)
- `EMAIL_DIGEST_ENABLED` in `.env.example`: FOUND (2 occurrences — comment + variable)
- `DO NOT commit .env.local` in `.env.example`: FOUND (1 occurrence)
- `!.env.example` in `.gitignore`: FOUND
- `## Email Digest (Phase 10)` in `docs/DEPLOYMENT.md`: FOUND (1 occurrence)
- `App Password` in `docs/DEPLOYMENT.md`: FOUND (5 occurrences)
- `## Email Digest` in `README.md`: FOUND (1 occurrence)
- `email-digest-phase-10` in `README.md`: FOUND (1 occurrence)
- All 67 docs-exist tests: PASSED
- Full suite (564 tests): PASSED
- Commits 44cb5c2, e7e9c76, c49468b: VERIFIED

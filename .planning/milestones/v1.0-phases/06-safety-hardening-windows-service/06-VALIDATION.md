---
phase: 6
slug: safety-hardening-windows-service
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-23
---

# Phase 6 — Validation Strategy

## Test Infrastructure

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 |
| Full suite | `cross-env TZ=America/Los_Angeles npm test` |
| Build test | excluded by default unless `INCLUDE_BUILD_TEST=1` (otherwise too slow) |

## Per-Task Verification Map

| Task | Plan | Wave | Requirement | Test File | Type |
|------|------|------|-------------|-----------|------|
| 06-01-01 | 01 | 0 | infrastructure | 5 W0 stub files | unit |
| 06-02-01 | 02 | 1 | OPS-02 (build) | tests/build-output.test.ts | exec (gated by env var) |
| 06-02-02 | 02 | 1 | OPS-02 (serve) | tests/serve-static.test.ts | unit |
| 06-02-03 | 02 | 1 | SAFE-07 | tests/safe-07-bind-loopback.test.ts | unit |
| 06-02-04 | 02 | 1 | SAFE-09 | tests/safe-09-no-external-network.test.ts | grep |
| 06-03-01 | 03 | 2 | NODE_ENV CORS | tests/cors.test.ts (extend) | unit |
| 06-03-02 | 03 | 2 | NODE_ENV logger | tests/logger.test.ts (new) | unit |
| 06-04-01 | 04 | 3 | OPS-03 (docs) | tests/docs-exist.test.ts | static |
| 06-04-02 | 04 | 3 | SAFE catalog | tests/safe-checklist.test.ts | catalog |
| 06-04-03 | 04 | 3 | OPS-04 (NSSM) | scripts/nssm-install.ps1 | manual smoke (Windows-only) |

## Wave 0 Stub Files

- [ ] `tests/build-output.test.ts`
- [ ] `tests/safe-07-bind-loopback.test.ts`
- [ ] `tests/safe-09-no-external-network.test.ts`
- [ ] `tests/safe-checklist.test.ts`
- [ ] `tests/serve-static.test.ts`

## Nyquist

| Check | Pass? |
|-------|-------|
| Every requirement (OPS-02/03/04 + SAFE catalog) has a row | ✅ |
| OPS-04 NSSM verification is manual-smoke (acceptable — Windows-only) | ✅ |
| Build test gated by env var to avoid slow CI | ✅ |

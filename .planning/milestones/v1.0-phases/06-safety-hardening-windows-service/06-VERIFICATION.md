---
phase: 06-safety-hardening-windows-service
verified: 2026-05-23T20:30:00Z
status: human_needed
score: 3/4 must-haves verified
overrides_applied: 0
gaps: []
human_verification:
  - test: "nssm-install.ps1 path bug — fix before running on Windows"
    expected: "Pre-flight check 3 must use 'dist\\server\\src\\server\\index.js', not 'dist\\server\\index.js'"
    why_human: "Windows-only; requires manual PS1 edit and re-test of NSSM install + reboot cycle"
  - test: "SC2 — after nssm install + full Windows reboot, open http://127.0.0.1:3747 without launching anything manually"
    expected: "Browser loads the SPA; nssm status CaseCalendar shows SERVICE_RUNNING; netstat shows 127.0.0.1:3747"
    why_human: "Requires rebooting the actual Windows machine; cannot simulate from WSL2"
  - test: "SC4 partial — physical netstat confirms 127.0.0.1:3747 (not 0.0.0.0) in production"
    expected: "netstat -ano | findstr 3747 shows exactly one line with 127.0.0.1:3747"
    why_human: "Requires running the production server on the Windows host and reading netstat output"
  - test: "SC4 partial — case field has no autofill in browser (no browser suggestions appear)"
    expected: "Typing in the Case label field does not trigger browser autocomplete suggestions"
    why_human: "UI property; DeadlineForm test confirms autocomplete=off attribute but browser rendering requires manual check"
---

# Phase 6: Safety Hardening & Windows Service — Verification Report

**Phase Goal:** The app survives a Windows reboot and is automatically listening on `127.0.0.1:3747` without manual intervention; the complete SAFE checklist passes end-to-end; a production build and NSSM service are documented as the supported always-on deployment.
**Verified:** 2026-05-23T20:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `npm run build` produces `dist/`; `npm run start` serves it from Hono in production mode with all features working | VERIFIED | `dist/client/index.html`, `dist/client/assets/index-LSDr8vdM.js`, `dist/server/src/server/index.js` all present; `package.json` start script uses correct path; `serve-static.test.ts` exercises production branch — 401 tests pass |
| 2 | After `nssm install` + Windows reboot, server listening on `127.0.0.1:3747` without manual intervention | human_needed | Windows-only; cannot run from WSL2. Additionally: `nssm-install.ps1` has a bug (`$serverJs = "dist\server\index.js"` — path does not exist after build; actual path is `dist\server\src\server\index.js`). Pre-flight check 3 will always abort; if bypassed, NSSM runs node against a non-existent file, causing restart loop. Fix required before human test can pass. |
| 3 | README documents NSSM setup step-by-step including `TZ=America/Los_Angeles` env var, log file paths, and post-install verification checklist | VERIFIED | `README.md` "Self-host on Windows" section links to `docs/DEPLOYMENT.md`; DEPLOYMENT.md has Prerequisites, Install, Verify, Post-Install Reboot Verification, Update, Troubleshoot, Uninstall, and SAFE Checklist Summary sections. PS1 script sets `AppEnvironmentExtra "TZ=America/Los_Angeles"` and `AppStdout/AppStderr` to `logs/` dir. Verification checklist is copy-pasteable PowerShell. `docs-exist.test.ts` enforces 32 anchors across all 4 doc artifacts. |
| 4 | Full SAFE acceptance checklist passes: date round-trip LA/Chicago/NY, DST boundaries, WAL startup log, backup file, 500-on-save persistent error, netstat 127.0.0.1, no autofill, no external network | VERIFIED (automated); human_needed (manual items) | 401 tests pass including all 10 SAFE proof files. WAL log confirmed in test run (`pragmas: journal_mode=wal synchronous=1`). SAFE-07 loopback bind test GREEN. SAFE-09 external-hostname grep guard GREEN. DST/TZ round-trip tests GREEN. Autofill: `DeadlineForm.test.tsx` confirms `autocomplete="off"`. Manual checks (physical netstat, browser autofill rendering) require human. |

**Score:** 3/4 truths verified (SC2 is human_needed; SC4 is verified for automated assertions, human_needed for manual items)

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `package.json` build/start scripts | Split build + production start | VERIFIED | `build: concurrently npm:build:client npm:build:server`; `start: cross-env TZ=America/Los_Angeles NODE_ENV=production node dist/server/src/server/index.js` |
| `vite.config.ts` | `build.outDir: 'dist/client'` | VERIFIED | Lines 9-10 confirmed |
| `tsconfig.server.json` | Excludes test files from server compilation | VERIFIED | Exclude array covers `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.*` |
| `src/server/index.ts` | Production block: serveStatic + SPA fallback | VERIFIED | Lines 45-83; `isProduction` guards `serveStatic` mounts and `notFound` SPA handler |
| `src/server/cors.ts` | NODE_ENV-aware CORS allowlist | VERIFIED | `PROD_ORIGINS = ['http://127.0.0.1:3747']`; `DEV_ORIGINS` = 4-entry list |
| `src/server/logger.ts` | `buildLoggerOptions(env)` pino transport gating | VERIFIED | Production: `transport: undefined` (JSON stdout); dev: `pino-pretty` |
| `scripts/nssm-install.ps1` | Idempotent NSSM install with SERVICE_AUTO_START | VERIFIED (structure); FAILED (path) | 90-line script with 3 pre-flights + 9 NSSM settings. Bug: `$serverJs = "dist\server\index.js"` (wrong — actual path is `dist\server\src\server\index.js`). Pre-flight check 3 always fires and aborts the script. |
| `docs/DEPLOYMENT.md` | Cold-start Windows runbook (8 sections) | VERIFIED (structure); path defect noted | All 8 required sections present. Troubleshoot section documents wrong path `dist\server\index.js` instead of `dist\server\src\server\index.js`. |
| `README.md` | Self-host section + SAFE Checklist table | VERIFIED | H1, "Self-host on Windows", "SAFE Checklist" sections present; 10-row SAFE table with all ✓ marks |
| `tests/safe-checklist.test.ts` | 10-row SAFE_PROOF_MAP + 20 assertions | VERIFIED | All 10 SAFE IDs mapped; all proof files confirmed via `fs.existsSync` — 20 tests GREEN |
| `tests/docs-exist.test.ts` | Static anchor checks on 4 docs | VERIFIED | 32 tests GREEN covering README.md, docs/README.md, docs/DEPLOYMENT.md, scripts/nssm-install.ps1 |
| `tests/safe-07-bind-loopback.test.ts` | SAFE-07 loopback bind proof | VERIFIED | Imports `app` from `index.ts`, calls `serve({hostname:'127.0.0.1', port:0})`, asserts `address === '127.0.0.1'` — GREEN |
| `tests/safe-09-no-external-network.test.ts` | SAFE-09 external hostname grep guard | VERIFIED | Scans `src/client/**/*.{ts,tsx}` for external http(s) URLs; `allow-external:` escape hatch; 1 test GREEN |
| `tests/serve-static.test.ts` | OPS-02 serveStatic + SPA fallback | VERIFIED | 3 tests GREEN: asset cache header immutable, SPA fallback returns HTML, `/api/*` returns JSON 404 |
| `tests/build-output.test.ts` | OPS-02 build artifact assertions | VERIFIED (skipped by default) | `describe.skip` unless `INCLUDE_BUILD_TEST=1`; assertions check `dist/server/src/server/index.js` (correct path) |
| `dist/client/index.html` | Vite SPA output | VERIFIED | File exists on disk |
| `dist/client/assets/index-LSDr8vdM.js` | Hashed JS bundle | VERIFIED | File exists under `dist/client/assets/` |
| `dist/server/src/server/index.js` | Compiled Hono server entry | VERIFIED | File exists; `npm run start` correctly references this path |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `src/server/index.ts` | `dist/client/` | `serveStatic({ root: './dist/client' })` in production block | VERIFIED | Lines 63, 74: two serveStatic mounts; notFound SPA fallback |
| `src/server/cors.ts` | `src/server/index.ts` | `import { CORS_ORIGINS }` + `cors({ origin: [...CORS_ORIGINS] })` | VERIFIED | Spread-to-mutable at call site confirmed |
| `src/server/logger.ts` | `src/server/index.ts` | `import { logger }` — used in production error log | VERIFIED | Production transport = JSON stdout (no pino-pretty) |
| `scripts/nssm-install.ps1` | `dist/server/src/server/index.js` | `$serverJs` variable → `nssm install` | FAILED | `$serverJs` uses wrong path `dist\server\index.js`; file does not exist after build. NSSM install script blocked by its own pre-flight check 3. |
| `package.json "start"` | `dist/server/src/server/index.js` | `node dist/server/src/server/index.js` | VERIFIED | Correct path used in npm start script |

---

### Data-Flow Trace (Level 4)

Not applicable — Phase 6 artifacts are infrastructure/ops (build pipeline, CORS config, logger config, NSSM script, docs). No new dynamic data-rendering components were introduced.

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `dist/client/index.html` exists after build | `ls dist/client/index.html` | `/home/fatduck/case-calendar/dist/client/index.html` | PASS |
| `dist/server/src/server/index.js` exists after build | `ls dist/server/src/server/index.js` | `/home/fatduck/case-calendar/dist/server/src/server/index.js` | PASS |
| Compiled server starts with correct ESM header | `head -1 dist/server/src/server/index.js` | Valid JS comment (DATA-06 note) | PASS |
| Full test suite | `TZ=America/Los_Angeles npx vitest run` | `401 passed | 1 skipped` — 0 failing | PASS |
| CORS prod allowlist: single origin in production | `grep "PROD_ORIGINS" src/server/cors.ts` | `['http://127.0.0.1:3747']` | PASS |
| Logger prod transport: JSON stdout | `grep "isProd ? undefined" src/server/logger.ts` | `transport: isProd ? undefined : { target: 'pino-pretty' }` | PASS |
| nssm-install.ps1 SERVER_AUTO_START present | `grep "SERVICE_AUTO_START" scripts/nssm-install.ps1` | Found on line 79 | PASS |
| nssm-install.ps1 $serverJs path correct | `grep "serverJs = " scripts/nssm-install.ps1` | `"dist\server\index.js"` — WRONG (should be `dist\server\src\server\index.js`) | FAIL |

---

### Probe Execution

No `probe-*.sh` files defined for Phase 6. Phase 6 is a build/ops/docs phase; runnable probes were not declared in PLAN.md or VALIDATION.md. Skipped.

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| OPS-02 | 06-02 | `npm run build` produces dist/; `npm run start` runs Hono in production mode serving dist/ via serveStatic | SATISFIED | Build artifacts confirmed on disk; `serve-static.test.ts` 3 tests GREEN; `build-output.test.ts` correct assertions (skip-by-default) |
| OPS-03 | 06-04 | README section documents NSSM installation including `TZ=America/Los_Angeles`, `AppStdout`/`AppStderr` log paths, and post-install verification checklist | SATISFIED | `README.md` → `docs/DEPLOYMENT.md` chain covers all required content; `docs-exist.test.ts` enforces 32 anchors; PS1 sets `TZ=America/Los_Angeles` via `AppEnvironmentExtra`; log paths present in Verify section |
| OPS-04 | 06-04 | App survives Windows reboot: after `nssm install` + reboot, server listening on `127.0.0.1:3747` without manual intervention | NEEDS HUMAN + BUG | Windows-only; `nssm-install.ps1` pre-flight blocks at wrong path — fix required before human test |

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `scripts/nssm-install.ps1` | 47 | `$serverJs = Join-Path $InstallDir "dist\server\index.js"` — path does not exist after `npm run build` | WARNING | Pre-flight check 3 always aborts the install script; SC2 cannot pass on Windows until fixed. Fix: change to `"dist\server\src\server\index.js"` |
| `scripts/nssm-install.ps1` | 70 | `nssm install $ServiceName $nodeExe $serverJs` — `$serverJs` is wrong path | WARNING | Even if pre-flight were bypassed, NSSM would start node against a missing file → restart loop |
| `docs/DEPLOYMENT.md` | 108 | Troubleshoot section says `` `dist\server\index.js` `` missing or corrupted | WARNING | Operator misled — right file to check is `dist\server\src\server\index.js` |
| `src/server/index.ts` | 78 | `p.startsWith('/api/')` — bare `/api` path (no trailing slash) falls through to SPA HTML 200 | WARNING | Functional defect: `/api` returns HTML instead of JSON 404. Low production impact (no UI links to bare /api) but violates API contract |
| `tests/safe-09-no-external-network.test.ts` | 18 | `import { globSync } from 'tinyglobby'` — undeclared transitive dependency | WARNING | Reliability risk: SAFE-09 gate silently breaks if transitive dep is pruned. Fix: `npm install -D tinyglobby` |
| `tests/build-output.test.ts` | 7 | JSDoc comment says `dist/server/index.js`; assertion on line 39 correctly checks `dist/server/src/server/index.js` | INFO | Stale comment only; test assertion is correct. No functional impact. |

No `TBD`, `FIXME`, or `XXX` debt markers found in any Phase 6 modified file.

The word "placeholder" appears in SAFE-10 description text ("req.user middleware placeholder") in DEPLOYMENT.md, README.md, and safe-checklist.test.ts. This is a factual description of SAFE-10's design intent (req.user is intentionally a placeholder for Phase 8), not a code stub indicator. Not a blocker.

---

### Human Verification Required

#### 1. Fix nssm-install.ps1 path before running Windows test

**Test:** Edit `scripts/nssm-install.ps1` line 47: change `"dist\server\index.js"` to `"dist\server\src\server\index.js"`. Also fix `docs/DEPLOYMENT.md` line 108 troubleshoot text to reference the same correct path. Then run the install script on Windows.
**Expected:** Pre-flight check 3 passes (file exists); `nssm install CaseCalendar` succeeds; `nssm status CaseCalendar` shows `SERVICE_RUNNING`; `netstat -ano | findstr 3747` shows `127.0.0.1:3747`.
**Why human:** Requires editing the PS1 source, then running on a real Windows machine with NSSM installed and admin PowerShell.

#### 2. SC2 — Windows reboot survival (OPS-04)

**Test:** After running the corrected `nssm-install.ps1` and starting the service (`nssm start CaseCalendar`), perform a full Windows reboot. After login, open `http://127.0.0.1:3747` in a browser **without launching anything manually**.
**Expected:** Page loads. `nssm status CaseCalendar` = `SERVICE_RUNNING`. Log file at `logs/case-calendar.log` contains `Server listening on http://127.0.0.1:3747`.
**Why human:** Requires rebooting the Windows machine; WSL2 cannot simulate a Windows service reboot.

#### 3. SC4 physical netstat check

**Test:** Run `npm run start` (or confirm the NSSM service is running). In PowerShell, run `netstat -ano | findstr 3747`.
**Expected:** Exactly one line containing `127.0.0.1:3747`. No line containing `0.0.0.0:3747`.
**Why human:** `safe-07-bind-loopback.test.ts` proves Hono's `hostname` parameter works in an OS-assigned port test, but the actual production listener on port 3747 must be confirmed on the Windows host.

#### 4. SC4 no autofill in browser

**Test:** Open `http://127.0.0.1:3747`, click the Case label input field, and begin typing a case name.
**Expected:** No browser autocomplete/autofill dropdown appears for that field.
**Why human:** `DeadlineForm.test.tsx` confirms `autocomplete="off"` attribute on the input element, but actual browser autocomplete suppression depends on browser version and settings. This is a visual/behavioral check.

---

### Gaps Summary

No items are classified as hard BLOCKERS that prevent proceeding to human verification. The nssm-install.ps1 path bug (CR-01 from 06-REVIEW.md) is a pre-condition defect for SC2 — it means the human SC2 test will necessarily fail unless the path is corrected first. This is surfaced as item 1 in Human Verification Required above so the developer knows to fix it before running the Windows test.

The three critical issues from `06-REVIEW.md` were not addressed in code before this verification:
- **CR-01** (nssm-install.ps1 wrong path): Requires one-line fix in PS1 before Windows test
- **CR-02** (DEPLOYMENT.md wrong path in troubleshoot): Documentation fix
- **CR-03** (bare `/api` SPA fallback returns HTML): Functional defect in `src/server/index.ts` — low production risk but should be fixed

All automated success criteria (SC1: build/serve, automated portions of SC4: SAFE catalog) are VERIFIED. SC2 and manual SC4 items are human_needed per the objective's explicit guidance.

---

_Verified: 2026-05-23T20:30:00Z_
_Verifier: Claude (gsd-verifier)_

---
phase: 06-safety-hardening-windows-service
fixed_at: 2026-05-23T20:35:00Z
review_path: .planning/phases/06-safety-hardening-windows-service/06-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
---

# Phase 6: Code Review Fix Report

**Fixed at:** 2026-05-23T20:35:00Z
**Source review:** .planning/phases/06-safety-hardening-windows-service/06-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 6 (3 Critical + 3 Warning; 1 Info excluded by fix_scope)
- Fixed: 6
- Skipped: 0

## Fixed Issues

### CR-01: NSSM script pre-flight and launch use wrong dist/server path

**Files modified:** `scripts/nssm-install.ps1`, `tests/docs-exist.test.ts`
**Commit:** 734d9cd (ps1 fix), a93bb91 (docs-exist anchor updated alongside WR-03)
**Applied fix:** Changed `$serverJs = Join-Path $InstallDir "dist\server\index.js"` to `"dist\server\src\server\index.js"` on line 47. Also updated the Write-Error message on line 49 to reference the correct path. The `tests/docs-exist.test.ts` anchor for the nssm-install.ps1 path was updated from `dist\\server\\index.js` to `dist\\server\\src\\server\\index.js` to match — this was a necessary consequential fix since that test was asserting the old (wrong) path string existed in the file.

---

### CR-02: DEPLOYMENT.md documents the same wrong dist/server path

**Files modified:** `docs/DEPLOYMENT.md`
**Commit:** 36a4aae
**Applied fix:** Updated line 108 in the Troubleshoot section from "The most common cause is `dist\server\index.js` missing or corrupted" to "The most common cause is `dist\server\src\server\index.js` missing or corrupted." No other wrong-path occurrences were found in the document.

---

### CR-03: SPA notFound handler does not guard bare `/api` path

**Files modified:** `src/server/index.ts`, `tests/serve-static.test.ts`
**Commit:** f56f97a
**Applied fix:** Changed the notFound guard condition from `p.startsWith('/api/') || p.startsWith('/assets/')` to `p.startsWith('/api/') || p === '/api' || p.startsWith('/assets/')`. Added a new test case in `tests/serve-static.test.ts` "returns JSON 404 for bare /api path (no trailing slash) — CR-03" that asserts GET `/api` returns 404 JSON rather than 200 HTML. All 4 serve-static tests pass.

---

### WR-01: nssm stop → nssm remove without waiting for STOPPED state

**Files modified:** `scripts/nssm-install.ps1`
**Commit:** b46b6bd
**Applied fix:** Replaced the simple `nssm stop $ServiceName` + immediate `nssm remove` sequence with a polling loop: `nssm stop $ServiceName confirm` followed by a `while` loop (max 30 seconds, 1-second sleep intervals) that checks `nssm status $ServiceName` for `SERVICE_STOPPED` before calling `nssm remove`. This matches the REVIEW.md suggestion but uses a 30-second timeout (vs the 10-second example) for robustness with slow-stopping services.

---

### WR-02: CORS dev allowlist includes localhost:3747 but production does not

**Files modified:** `src/server/cors.ts`, `tests/serve-static.test.ts`
**Commit:** a65e738
**Applied fix:** Added a 14-line comment block in `cors.ts` above `PROD_ORIGINS` documenting the intentional dev/prod asymmetry — explaining why `localhost:3747` is in DEV_ORIGINS but not PROD_ORIGINS, and what to do if CORS failures are observed in production against the localhost variant. Added an integration test in `tests/serve-static.test.ts` using the already-available production-mode `app` fixture: "production CORS rejects Origin: http://localhost:3747 (not in production allowlist) — WR-02". This exercises the actual CORS middleware stack in production mode, not just the allowlist array. All 5 serve-static tests pass.

---

### WR-03: tinyglobby relied upon as a transitive dependency in SAFE-09 test

**Files modified:** `package.json`, `package-lock.json`, `tests/docs-exist.test.ts`
**Commit:** a93bb91
**Applied fix:** Ran `npm install -D tinyglobby` which promoted the transitive dependency to an explicit `devDependencies` entry (`"tinyglobby": "^0.2.16"`). The SAFE-09 test continues to pass. The `tests/docs-exist.test.ts` anchor update for the nssm-install.ps1 path (consequential fix from CR-01) was included in this same commit since both were unstaged file changes to test infrastructure.

---

_Fixed: 2026-05-23T20:35:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

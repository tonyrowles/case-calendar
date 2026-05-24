---
phase: 06-safety-hardening-windows-service
reviewed: 2026-05-23T00:00:00Z
depth: standard
files_reviewed: 15
files_reviewed_list:
  - src/server/index.ts
  - src/server/cors.ts
  - src/server/cors.test.ts
  - src/server/logger.ts
  - src/server/logger.test.ts
  - package.json
  - tsconfig.server.json
  - scripts/nssm-install.ps1
  - docs/DEPLOYMENT.md
  - README.md
  - tests/safe-checklist.test.ts
  - tests/safe-07-bind-loopback.test.ts
  - tests/safe-09-no-external-network.test.ts
  - tests/serve-static.test.ts
  - tests/build-output.test.ts
findings:
  critical: 3
  warning: 3
  info: 1
  total: 7
status: issues_found
---

# Phase 6: Code Review Report

**Reviewed:** 2026-05-23T00:00:00Z
**Depth:** standard
**Files Reviewed:** 15
**Status:** issues_found

## Summary

Phase 6 delivers production build pipeline, Hono serveStatic + SPA fallback, NODE_ENV-aware CORS and pino transport, NSSM Windows service install script, deployment runbook, and a full SAFE checklist catalog. The safety architecture (CORS allowlist, loopback bind, no-external-network guard) is structurally sound, and the SAFE-01..10 proof catalog is complete with all proof files present on disk.

Three blockers were found: the NSSM install script references the wrong path for the compiled server entry point (service will always fail pre-flight or crash on start); the SPA fallback does not catch a bare `/api` request (no trailing slash), returning HTML instead of a JSON 404; and DEPLOYMENT.md and the NSSM script's own error message both document the same wrong path, compounding the operational confusion.

Two further warnings and one info item round out the review.

## Critical Issues

### CR-01: NSSM script pre-flight and launch use wrong dist/server path — service cannot start

**File:** `scripts/nssm-install.ps1:47`

**Issue:** The script sets `$serverJs = Join-Path $InstallDir "dist\server\index.js"` (line 47), checks that path with `Test-Path` (line 48), and passes it directly to `nssm install` (line 70). However, `tsconfig.server.json` has `outDir: "./dist/server"` and `include` contains both `src/server/**/*` and `drizzle/**/*`. Because the common root of those includes is the project root, TypeScript preserves the full directory structure under `outDir`. The actual compiled entry point is `dist/server/src/server/index.js` — confirmed on disk. The path `dist/server/index.js` does not exist after a build. Consequence: the pre-flight check on line 48-51 always fires (`Write-Error … exit 1`) and blocks the install. If that guard were bypassed, NSSM would attempt to run `node dist\server\index.js`, which would immediately exit with `Cannot find module`, triggering the restart loop described in DEPLOYMENT.md's own troubleshooting section.

**Fix:**
```powershell
# Line 47: change to the real tsc output path
$serverJs = Join-Path $InstallDir "dist\server\src\server\index.js"
```

---

### CR-02: DEPLOYMENT.md documents the same wrong dist/server path — operator is misled

**File:** `docs/DEPLOYMENT.md:108`

**Issue:** The troubleshooting section says: _"The most common cause is `dist\server\index.js` missing or corrupted."_ This path does not exist after `npm run build`. An operator following this runbook would look for the wrong file, further confused because `npm run start` correctly uses `dist/server/src/server/index.js` (package.json line 16). The incorrect path also appears in `tests/build-output.test.ts` line 7 (comment only, not an assertion), but the actual test assertion on line 39-40 is correct: `dist/server/src/server/index.js`. The documentation divergence is a standalone correctness defect.

**Fix:**
```markdown
<!-- docs/DEPLOYMENT.md line 108: replace -->
The most common cause is `dist\server\src\server\index.js` missing or corrupted.
```

---

### CR-03: SPA notFound handler does not guard bare `/api` path — returns HTML instead of JSON 404

**File:** `src/server/index.ts:78`

**Issue:** The `notFound` handler checks `p.startsWith('/api/')` (with trailing slash). A request to exactly `/api` (no trailing slash) falls through: `'/api'.startsWith('/api/')` is `false`. The handler then returns `c.html(INDEX_HTML!, 200)` — a 200 HTML response for what should be a 404 on the API namespace. In production the route handlers mount under `/api` via `app.route('/api', …)`, so there is no explicit route for the bare `/api` path; Hono forwards it to `notFound`. The result is a client-side fetch to `/api` in an error-recovery or health-check scenario receiving an HTML document with status 200 instead of a JSON error, which can cause silent parse failures in any caller that inspects `Content-Type`.

**Fix:**
```typescript
// src/server/index.ts line 78
if (p.startsWith('/api/') || p === '/api' || p.startsWith('/assets/')) {
  return c.json({ error: { code: 'not_found', message: 'Not found' } }, 404)
}
```

---

## Warnings

### WR-01: nssm stop → nssm remove executed without waiting for STOPPED state — race condition on reinstall

**File:** `scripts/nssm-install.ps1:59`

**Issue:** Lines 59-60 run `nssm stop $ServiceName` immediately followed by `nssm remove $ServiceName confirm` with no synchronization. On Windows, `nssm stop` sends a stop request to the SCM and returns while the service transitions to `SERVICE_STOP_PENDING`. `nssm remove` may then encounter a service still in a running or pending state and fail silently (suppressed by `Out-Null`). If the remove call fails, the subsequent `nssm install` call on line 70 will fail because a service with that name already exists. With `ErrorActionPreference = "Stop"` in effect, `nssm install` returning a non-zero exit code via a native-executable call does not throw; the script continues, leaving the system in an inconsistent half-installed state that requires manual `sc delete CaseCalendar` to recover.

**Fix:**
```powershell
# Replace lines 59-60 with:
Write-Host "Stopping existing $ServiceName service..."
nssm stop $ServiceName confirm 2>$null | Out-Null
# Poll until fully stopped (max 10 seconds)
$waited = 0
while ($waited -lt 10) {
  $status = (nssm status $ServiceName 2>$null)
  if ($status -match 'SERVICE_STOPPED') { break }
  Start-Sleep -Seconds 1
  $waited++
}
nssm remove $ServiceName confirm | Out-Null
```

---

### WR-02: CORS dev allowlist includes `localhost:3747` but production allowlist does not — browser behavior diverges between environments

**File:** `src/server/cors.ts:10`

**Issue:** In dev mode `CORS_ORIGINS` includes `http://localhost:3747` (line 10). In production it does not (PROD_ORIGINS is `['http://127.0.0.1:3747']` only). This is intentional per the comment, but creates an untested asymmetry: any browser that resolves `localhost` to `127.0.0.1` (standard behaviour on Windows via the hosts file) will make a cross-origin request from `localhost:3747` and receive no `Access-Control-Allow-Origin` header in production, causing same-origin requests made with an `Origin` header (e.g. from certain fetch configurations or browser extensions) to fail. The CORS test suite validates that `localhost:3747` is explicitly rejected in production (line 94-95 of cors.test.ts), which confirms the design is intentional, but the production behavior of `localhost` → success in dev, rejection in production is a subtle source of confusion that could surface as a "works on my machine" report when testing the production build locally via `localhost`. The risk is low for this single-user app but the asymmetry should at minimum be confirmed by a serve-static test using `localhost` as the origin.

**Fix:** Add a test case to `tests/serve-static.test.ts` confirming that a production-mode request with `Origin: http://localhost:3747` does not receive a permissive CORS header (to document the intentional behavior rather than leave it untested).

---

### WR-03: `tinyglobby` relied upon as a transitive dependency in SAFE-09 test — no explicit declaration

**File:** `tests/safe-09-no-external-network.test.ts:18`

**Issue:** The test imports `{ globSync }` from `'tinyglobby'` (line 18). The comment on line 14 notes it is "already installed as transitive dep". `tinyglobby` is not listed in `package.json` dependencies or devDependencies. Transitive dependencies are not guaranteed to be resolvable by Node's module resolution when the parent package that requires them is removed or changes its own deps. If a future `npm install` prunes or hoists differently, or if lock-file reconciliation removes the transitive package, this test will throw at import time and the SAFE-09 safety gate will silently stop running (Vitest will report a collection error rather than a test failure, which can be missed in CI output scanning for test counts). For a safety-critical test, this is a reliability risk.

**Fix:** Add `tinyglobby` explicitly to `devDependencies`:
```bash
npm install -D tinyglobby
```

---

## Info

### IN-01: build-output.test.ts comment documents wrong artifact path (comment only, assertion is correct)

**File:** `tests/build-output.test.ts:7`

**Issue:** The JSDoc comment on line 7 says `dist/server/index.js` as an expected artifact. The actual test assertion on line 39-40 correctly checks `dist/server/src/server/index.js`. The comment is stale and inconsistent with the assertion below it. Low risk (the test would catch a missing file regardless), but the comment will mislead the next reader who tries to verify the path manually.

**Fix:**
```typescript
// Line 7: update comment to match actual assertion
 *   dist/server/src/server/index.js
```

---

_Reviewed: 2026-05-23T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

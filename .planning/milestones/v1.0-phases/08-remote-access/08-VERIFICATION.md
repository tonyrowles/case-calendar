---
phase: 08-remote-access
verified: 2026-05-24T00:22:00Z
status: human_needed
score: 7/7
overrides_applied: 0
human_verification:
  - test: "Open the app from a phone or travel laptop over the Tailscale tailnet"
    expected: "The Case Calendar SPA loads; deadlines render; no CORS errors in the browser console"
    why_human: "Real tailnet device required; Vitest cannot simulate WireGuard tunnel or Tailscale Serve proxy path"
  - test: "Visit /api/identity from the tailnet device (not the host machine)"
    expected: "Response is {\"user\":\"<your-tailnet-email>\"} — confirming Tailscale-User-Login header injection is working"
    why_human: "Tailscale Serve identity header injection requires the real tailscaled proxy; cannot be simulated in test"
  - test: "Open /api/identity from the host machine directly via http://127.0.0.1:3747/api/identity"
    expected: "Response is {\"user\":\"local\"} — confirming correct fallback on direct loopback"
    why_human: "Completes the bidirectional verification story; the automated test covers the header-present case but the operational smoke confirms the real proxy path"
---

# Phase 8: Remote Access — Verification Report

**Phase Goal:** The app is reachable from the lawyer's phone (read-only) and travel laptop via Tailscale, with CORS updated to allow the Tailscale hostname and the req.user placeholder wired to the Tailscale identity header.
**Verified:** 2026-05-24T00:22:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | TAILSCALE_HOSTNAME env var extends production CORS allowlist with http+https tailnet origins | VERIFIED | `cors.ts` line 21-27: reads `process.env.TAILSCALE_HOSTNAME?.trim()`, conditionally pushes both `http://` and `https://` variants to `PROD_ORIGINS`. REMOTE-03 test suite (4 describe blocks, 11 tests) all pass. |
| 2 | When TAILSCALE_HOSTNAME is unset or empty, production CORS baseline unchanged (SAFE-08 preserved) | VERIFIED | `cors.ts` conditional: `if (TAILSCALE_HOSTNAME)` guards the push. SAFE-08 (production) test block asserts `toHaveLength(1)` and still passes with no env leakage. |
| 3 | Dev mode CORS allowlist unaffected by TAILSCALE_HOSTNAME | VERIFIED | `REMOTE-03: dev mode ignores TAILSCALE_HOSTNAME` describe block confirms: DEV_ORIGINS path taken regardless of env var value. 3 tests pass. |
| 4 | Operator sees startup log announcing Tailscale CORS origin when TAILSCALE_HOSTNAME is set | VERIFIED | `index.ts` lines 101-106: conditional `logger.info({ hostname: TAILSCALE_CORS_HOSTNAME }, 'cors: tailscale origins allowed (http + https)')` after the main startup log. DEPLOYMENT.md documents the log-grep verification step. |
| 5 | Requests with Tailscale-User-Login header populate c.get('user') with the header value; missing/empty header falls back to 'local' (SAFE-10 preserved) | VERIFIED | `user-context.ts` lines 8-9: `const tailscaleLogin = c.req.header('Tailscale-User-Login')?.trim()` then `c.set('user', tailscaleLogin \|\| 'local')`. REMOTE-04 describe block (3 tests: present / absent / empty-string) all pass. SAFE-10 test still passes. |
| 6 | GET /api/identity returns { user: <resolved-value> } for operator verification from a tailnet device | VERIFIED | `index.ts` line 40: `app.get('/api/identity', (c) => c.json({ user: c.get('user') }))` registered before `app.route('/api', deadlinesRouter)` at line 43. REMOTE-04 describe block in `api.test.ts` (2 tests: no-header → 'local', with-header → email) both pass. |
| 7 | DEPLOYMENT.md and README.md document complete Tailscale Serve setup; docs-exist.test.ts enforces anchor presence | VERIFIED | `docs/DEPLOYMENT.md` has `## Remote Access via Tailscale` section (line 141) before `## SAFE Checklist Summary` (line 270), containing all required anchors. `README.md` has `## Remote Access` (line 27) with cross-link. `tests/docs-exist.test.ts` asserts 7 new Phase 8 anchors (5 DEPLOYMENT.md + 2 README.md). docs-exist test runs 39 tests, all pass. |

**Score:** 7/7 truths verified

### Deferred Items

None. All Phase 8 truths are verified in code. The human verification items below are operational smoke checks — not gaps in the implementation.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/server/cors.ts` | TAILSCALE_HOSTNAME env read + PROD_ORIGINS extension + TAILSCALE_CORS_HOSTNAME export | VERIFIED | Lines 18-39: comment + env read + conditional push + export. Substantive: 40 lines, not a stub. |
| `src/server/cors.test.ts` | 4 REMOTE-03 describe blocks (set / empty / unset / dev) | VERIFIED | Lines 103-249: 4 describe blocks, 11 new tests across them. Each block correctly saves/restores env and calls `vi.resetModules()`. |
| `src/server/index.ts` | Import of TAILSCALE_CORS_HOSTNAME + conditional startup log | VERIFIED | Line 23: `import { CORS_ORIGINS, TAILSCALE_CORS_HOSTNAME } from './cors.js'`. Lines 101-106: conditional pino log in serve() callback. `grep -c "TAILSCALE_CORS_HOSTNAME"` returns 3 (import + conditional + log call). |
| `src/server/middleware/user-context.ts` | Tailscale-User-Login header read + fallback to 'local' | VERIFIED | Lines 8-9: trim + `\|\|` fallback. AppVariables type unchanged. Stale Phase 1 comment replaced. |
| `src/server/user-middleware.test.ts` | REMOTE-04 describe block with 3 cases | VERIFIED | Lines 20-59: describe block with present / absent / empty-string cases. All 4 tests pass (1 SAFE-10 + 3 REMOTE-04). |
| `src/server/api.test.ts` | REMOTE-04 describe block for /api/identity (2 cases) | VERIFIED | Lines 90-104: no-header and with-header cases. Both pass alongside existing 4 end-to-end tests. |
| `docs/DEPLOYMENT.md` | "Remote Access via Tailscale" section with full runbook | VERIFIED | Lines 141-267: complete section covering prerequisites, enable, CORS config, verify, optional HTTPS, troubleshooting, SAFE-07 reaffirmation. All 5 plan-required anchors present. |
| `README.md` | "Remote Access" subsection with DEPLOYMENT.md cross-link | VERIFIED | Lines 27-32: subsection between "Self-host on Windows" (line 17) and "SAFE Checklist" (line 35). Cross-link with `#remote-access-via-tailscale` anchor present. |
| `tests/docs-exist.test.ts` | Phase 8 anchors added to DOCS array | VERIFIED | Lines 22-23 (README.md): 2 new anchors. Lines 45-49 (DEPLOYMENT.md): 5 new anchors. Describe label updated to `OPS-03 + REMOTE-01/02`. All 39 anchor tests pass. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `cors.ts` | `process.env.TAILSCALE_HOSTNAME` | module-load `?.trim() ?? ''` | VERIFIED | Line 21: `const TAILSCALE_HOSTNAME = process.env.TAILSCALE_HOSTNAME?.trim() ?? ''` — at module scope, not request-time |
| `index.ts` | `cors.ts` TAILSCALE_CORS_HOSTNAME export | named import | VERIFIED | Line 23: `import { CORS_ORIGINS, TAILSCALE_CORS_HOSTNAME } from './cors.js'` |
| `user-context.ts` | `c.req.header('Tailscale-User-Login')` | case-insensitive Hono header read + `?.trim()` | VERIFIED | Line 8: header read with trim; line 9: `\|\|` fallback to `'local'` |
| `index.ts` | `/api/identity` GET handler | `app.get('/api/identity', ...)` registered before router calls | VERIFIED | Line 40 (identity) vs line 43 (deadlinesRouter) — correct precedence |
| `README.md Remote Access` | `docs/DEPLOYMENT.md#remote-access-via-tailscale` | Markdown link | VERIFIED | Link present at line 31; anchor `## Remote Access via Tailscale` exists at DEPLOYMENT.md line 141 |
| `DEPLOYMENT.md Remote Access` | `TAILSCALE_HOSTNAME` env var (PLAN 01) | NSSM set command in runbook | VERIFIED | DEPLOYMENT.md lines 177-178: exact `nssm set CaseCalendar AppEnvironmentExtra ... TAILSCALE_HOSTNAME=...` command with format warning |
| `DEPLOYMENT.md Remote Access` | `/api/identity` endpoint (PLAN 02) | verification step in runbook | VERIFIED | DEPLOYMENT.md lines 191-193: operator verification step using `/api/identity` and `Tailscale-User-Login` header explanation |

### Data-Flow Trace (Level 4)

Not applicable — Phase 8 adds middleware and documentation, not data-rendering components. The `/api/identity` endpoint is a debug endpoint returning `c.get('user')` which is set by `userContextMiddleware` on every request. The flow is: request header → middleware → context variable → JSON response, verified by `api.test.ts` REMOTE-04 describe block.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full test suite | `npx cross-env TZ=America/Los_Angeles npm test` | 476 passed, 1 skipped | PASS |
| cors.test.ts REMOTE-03 blocks (11 tests) | `npx vitest run src/server/cors.test.ts` | 22 passed | PASS |
| user-middleware.test.ts REMOTE-04 block (3 tests) | `npx vitest run src/server/user-middleware.test.ts` | 4 passed (1 SAFE-10 + 3 REMOTE-04) | PASS |
| api.test.ts REMOTE-04 block (2 tests) | `npx vitest run src/server/api.test.ts` | 6 passed | PASS |
| docs-exist.test.ts all anchors (39 tests) | `npx vitest run tests/docs-exist.test.ts` | 39 passed | PASS |
| SAFE-07 invariant — hostname: '127.0.0.1' unchanged | `grep -c "hostname: '127.0.0.1'" src/server/index.ts` | 1 | PASS |
| No 0.0.0.0 in CORS or index files | `grep -c "0.0.0.0" src/server/cors.ts src/server/index.ts` | 0 each | PASS |
| /api/identity registered before app.route('/api') | Line number check | identity at line 40, deadlinesRouter at line 43 | PASS |

### Probe Execution

No conventional `scripts/*/tests/probe-*.sh` probes declared or discovered for this phase. Phase 8 verification is covered by the Vitest suite.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| REMOTE-01 | 08-03 | App reachable from phone/travel laptop via Tailscale | VERIFIED (docs) + HUMAN | Documentation fully present in DEPLOYMENT.md. Operational reach requires human verification on real tailnet. |
| REMOTE-02 | 08-03 | Setup documented as single `tailscale serve` command; no app code changes | VERIFIED | `tailscale serve --bg http://127.0.0.1:3747` documented in DEPLOYMENT.md line 158. Anchor confirmed by docs-exist test. App source files require zero modification — all config via env var. |
| REMOTE-03 | 08-01 | CORS origin list updated to include Tailscale hostname | VERIFIED | `cors.ts` env-var-driven CORS extension; 4 describe blocks + 11 tests in `cors.test.ts` confirm all cases (set/empty/unset/dev). |
| REMOTE-04 | 08-02 | req.user optionally populated from Tailscale identity header | VERIFIED | `user-context.ts` reads `Tailscale-User-Login` with fallback to `'local'`; 3-case REMOTE-04 describe block in `user-middleware.test.ts`; `/api/identity` endpoint with 2-case coverage in `api.test.ts`. |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (none) | — | No debt markers, no stubs, no empty returns in Phase 8 modified files | — | — |

No `TBD`, `FIXME`, or `XXX` markers found in any Phase 8 modified files. The only comment referencing a past phase ("SAFE-10: placeholder for Phase 8 auth") was explicitly replaced per the plan with the accurate REMOTE-04 comment, confirmed by `grep -c "placeholder for Phase 8" src/server/middleware/user-context.ts` returning 0.

### Human Verification Required

#### 1. Tailnet Reachability from Phone

**Test:** On the phone (signed into the same tailnet as the host), open `http://<tailnet-hostname>` in a browser.
**Expected:** Case Calendar SPA loads; deadline list renders; no CORS errors in the browser Network/Console tab.
**Why human:** Requires a real Tailscale tailnet and device. Vitest cannot simulate the WireGuard tunnel or Tailscale Serve proxy path.

#### 2. Tailscale-User-Login Header Injection Confirmed

**Test:** From the tailnet device, open `http://<tailnet-hostname>/api/identity`.
**Expected:** Response body is `{"user":"<your-tailnet-email>"}` (the email you used to sign into Tailscale). Confirms the `Tailscale-User-Login` header is being injected by Tailscale Serve on the proxy path.
**Why human:** Tailscale Serve identity-header injection only occurs on the real tailscaled proxy path; automated tests cover the header-present case with a synthetic header, not the real injection.

#### 3. Direct Loopback Identity Fallback (Operational Smoke)

**Test:** From the host machine, open `http://127.0.0.1:3747/api/identity` in a browser (direct loopback, bypassing Tailscale Serve).
**Expected:** Response body is `{"user":"local"}` — confirming the correct fallback when the header is absent. This is explicitly documented in DEPLOYMENT.md as expected behavior and distinguishes the two paths.
**Why human:** Completes the bidirectional smoke that DEPLOYMENT.md tells operators to perform. The automated test covers this behavior, but operators need to observe it in context of the real deployment.

### Gaps Summary

No gaps. All 7 must-have truths are VERIFIED in the codebase. The human verification items above are operational smoke checks required for REMOTE-01's network-reachability clause — they do not indicate missing implementation. The code, tests, and documentation are complete and substantive.

---

_Verified: 2026-05-24T00:22:00Z_
_Verifier: Claude (gsd-verifier)_

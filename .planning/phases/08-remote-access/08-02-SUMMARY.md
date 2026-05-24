---
phase: 08-remote-access
plan: "02"
subsystem: server/middleware
tags:
  - middleware
  - tailscale
  - identity
  - api
  - remote-access

dependency_graph:
  requires:
    - "08-01: cors.ts Tailscale origins (CORS allowlist for tailnet devices)"
  provides:
    - "userContextMiddleware reads Tailscale-User-Login header with fallback to 'local'"
    - "GET /api/identity endpoint echoes resolved user identity for operator verification"
  affects:
    - "All Hono route handlers that call c.get('user') — now receive email string when tailnet header present"

tech_stack:
  added: []
  patterns:
    - "c.req.header('Tailscale-User-Login')?.trim() || 'local' — header read with trim+falsy fallback"
    - "/api/identity GET-only endpoint registered before app.route() sub-router delegations"

key_files:
  created:
    - ".planning/phases/08-remote-access/08-02-SUMMARY.md"
  modified:
    - "src/server/middleware/user-context.ts"
    - "src/server/user-middleware.test.ts"
    - "src/server/index.ts"
    - "src/server/api.test.ts"

decisions:
  - "Header name Tailscale-User-Login (exact Tailscale-documented spelling, case-insensitive read via Hono)"
  - "Fallback literal 'local' preserved — SAFE-10 contract unbroken for Phase 1 local use"
  - "No header value validation — SAFE-07 loopback bind + Tailscale Serve strip make it unnecessary"
  - "AppVariables type { user: string } unchanged — email value is still a string"
  - "/api/identity returns { user: ... } only — no timestamp, version, or env info"

metrics:
  duration: "~4 minutes execution"
  completed: "2026-05-24"
  tasks_completed: 3
  tasks_total: 3
  files_changed: 4
---

# Phase 08 Plan 02: Tailscale-User-Login Middleware + /api/identity Summary

**One-liner:** Wired `Tailscale-User-Login` header into `userContextMiddleware` with `?.trim() || 'local'` fallback, and mounted a GET-only `/api/identity` debug endpoint for operator verification from tailnet devices.

## What Was Built

### Task 1 — Extend userContextMiddleware (commit `3ba3d67`)

**File:** `src/server/middleware/user-context.ts`

Replaced the static `c.set('user', 'local')` body with a two-line header read:

```typescript
const tailscaleLogin = c.req.header('Tailscale-User-Login')?.trim()
c.set('user', tailscaleLogin || 'local')
```

The `||` operator handles all three cases atomically:
- Header absent → `undefined?.trim()` → `undefined` → `'local'`
- Empty string → `''.trim()` → `''` → `'local'`
- Whitespace-only → `'   '.trim()` → `''` → `'local'`
- Valid email → kept as-is (e.g. `'lawyer@example.com'`)

Updated inline comment from stale `SAFE-10: placeholder for Phase 8 auth` to `SAFE-10 + REMOTE-04: Tailscale-User-Login when present (injected by Tailscale Serve), else 'local' fallback`.

### Task 2 — REMOTE-04 test describe block (commit `63f2e1f`)

**File:** `src/server/user-middleware.test.ts`

Added `describe('REMOTE-04: user context middleware — Tailscale identity', ...)` block after the existing SAFE-10 block. Three new `it()` cases:
1. Header present (`lawyer@example.com`) → `c.get('user')` returns `'lawyer@example.com'`
2. Header absent → `c.get('user')` returns `'local'`
3. Empty-string header → `c.get('user')` returns `'local'`

Test counts: 1 (before) → 4 (after). SAFE-10 block byte-for-byte unchanged.

### Task 3 — Mount /api/identity + api.test.ts coverage (commit `a19fc90`)

**File:** `src/server/index.ts`

Inserted at line 40 (BEFORE `app.route('/api', deadlinesRouter)` at line 43):

```typescript
// REMOTE-04 debug: echoes resolved user identity (Tailscale-User-Login or 'local'). Useful for verifying the tailnet header path from a phone. GET-only, no DB.
app.get('/api/identity', (c) => c.json({ user: c.get('user') }))
```

Registration order confirmed correct: after `app.use('*', userContextMiddleware)` (line 34) and `app.onError(createErrorHandler())` (line 37), before any `app.route('/api', ...)` calls.

**File:** `src/server/api.test.ts`

Added `describe('REMOTE-04: GET /api/identity debug endpoint', ...)` with two cases:
1. No header → `{ user: 'local' }` with HTTP 200
2. Header `lawyer@example.com` → `{ user: 'lawyer@example.com' }` with HTTP 200

No `beforeEach` in new describe block — endpoint is DB-free. Test counts: 4 (before) → 6 (after).

## Test Results

| Test file | Before | After | Status |
|-----------|--------|-------|--------|
| `user-middleware.test.ts` | 1 (SAFE-10) | 4 (1 SAFE-10 + 3 REMOTE-04) | All green |
| `api.test.ts` | 4 | 6 (4 existing + 2 REMOTE-04) | All green |
| `cors.test.ts` | 22 | 22 (unchanged) | All green |
| Full suite | 469 | 469 | All green |

## Acceptance Criteria Verification

| Criterion | Result |
|-----------|--------|
| `grep -c "Tailscale-User-Login" src/server/middleware/user-context.ts` >= 1 | 2 (comment + code) |
| `grep -c "tailscaleLogin \|\| 'local'" src/server/middleware/user-context.ts` = 1 | 1 |
| `grep -c "placeholder for Phase 8" src/server/middleware/user-context.ts` = 0 | 0 |
| `grep -c "/api/identity" src/server/index.ts` = 1 | 1 |
| `grep -c "/api/identity" src/server/api.test.ts` = 3 | 3 |
| `grep -c "hostname: '127\.0\.0\.1'" src/server/index.ts` = 1 | 1 (SAFE-07 unchanged) |
| SAFE-10 fallback preserved (no header → 'local') | Confirmed (SAFE-10 test still green) |
| AppVariables type unchanged | Confirmed (`export type AppVariables = { user: string }`) |
| /api/identity registered before app.route('/api', deadlinesRouter) | Line 40 < line 43 |

## Deviations from Plan

None — plan executed exactly as written.

## Threat Surface Scan

The `/api/identity` endpoint is a new network-accessible GET endpoint. It is documented in the plan's STRIDE threat register (T-8-07: Information Disclosure, disposition: accept) — returning the requesting user's own email or 'local', low sensitivity. No new unplanned threat surface introduced.

## Self-Check: PASSED

Files exist:
- `src/server/middleware/user-context.ts` — FOUND
- `src/server/user-middleware.test.ts` — FOUND
- `src/server/index.ts` — FOUND
- `src/server/api.test.ts` — FOUND

Commits exist:
- `3ba3d67` (Task 1 — middleware) — FOUND
- `63f2e1f` (Task 2 — tests) — FOUND
- `a19fc90` (Task 3 — route + api tests) — FOUND

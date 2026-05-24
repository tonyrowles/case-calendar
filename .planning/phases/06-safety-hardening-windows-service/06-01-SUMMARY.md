---
phase: 06-safety-hardening-windows-service
plan: 01
subsystem: testing
tags: [vitest, wave-0, test-stubs, safety, OPS-02, SAFE-07, SAFE-09]

# Dependency graph
requires:
  - phase: 01-scaffold-save
    provides: existing 333-test suite (date-guard, type-color-source patterns)
provides:
  - tests/build-output.test.ts — OPS-02 build artifact RED stub (gated by INCLUDE_BUILD_TEST=1)
  - tests/serve-static.test.ts — OPS-02 serveStatic + SPA fallback RED stubs (2 it() stubs)
  - tests/safe-07-bind-loopback.test.ts — SAFE-07 bind-loopback RED stub
  - tests/safe-09-no-external-network.test.ts — SAFE-09 external hostname grep guard RED stub
  - tests/safe-checklist.test.ts — SAFE-01..10 catalog coverage RED stub
affects: [06-02-PLAN, 06-03-PLAN, 06-04-PLAN]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Wave 0 RED stubs: each stub calls expect.fail() with a MISSING message naming the responsible wave and the exact assertion contract"
    - "Environment-gated describe.skip: build-output.test.ts uses INCLUDE_BUILD_TEST=1 guard"

key-files:
  created:
    - tests/build-output.test.ts
    - tests/serve-static.test.ts
    - tests/safe-07-bind-loopback.test.ts
    - tests/safe-09-no-external-network.test.ts
    - tests/safe-checklist.test.ts
  modified: []

key-decisions:
  - "Wave 0 stubs use expect.fail() (not it.todo()) so failures surface explicit MISSING contract messages for Wave 1/3 implementers"
  - "build-output.test.ts guarded by INCLUDE_BUILD_TEST=1 env var to keep fast test cycle under 10s"
  - "No new dependencies installed — tinyglobby is already a transitive dep for Wave 1 use"

patterns-established:
  - "Phase 6 test stubs: describe(<REQ-ID>: <desc>) + it() + expect.fail('MISSING — Wave N will implement: <contract>')"

requirements-completed: [OPS-02, OPS-03, OPS-04]

# Metrics
duration: 8min
completed: 2026-05-23
---

# Phase 6 Plan 01: Wave 0 RED Test Stubs Summary

**Five Vitest RED stubs created in tests/ covering OPS-02 build artifacts, serveStatic/SPA fallback, SAFE-07 loopback bind, SAFE-09 external hostname grep guard, and SAFE-01..10 catalog — 333 existing tests unaffected**

## Performance

- **Duration:** 8 min
- **Started:** 2026-05-23T19:49:00Z
- **Completed:** 2026-05-23T19:57:30Z
- **Tasks:** 1
- **Files modified:** 5 (all new)

## Accomplishments

- Created five Wave 0 RED stub test files that fail with explicit MISSING contract messages
- build-output.test.ts correctly skips when INCLUDE_BUILD_TEST is unset (describe.skip)
- All 333 pre-existing tests still pass (confirmed: `5 failed | 333 passed | 1 skipped`)
- Every Phase 6 implementation task (Plans 02-04) now has a concrete RED test pointing at its contract

## Task Commits

1. **Task 1: Create five Wave 0 test stubs in tests/** - `d69e8ba` (test)

## Files Created

- `tests/build-output.test.ts` — OPS-02 build artifact stub; skipped unless `INCLUDE_BUILD_TEST=1`; MISSING message: Plan 02 will run `npm run build` via execSync (timeout 90_000) and assert dist/client/index.html, dist/client/assets/*.js, dist/server/index.js
- `tests/serve-static.test.ts` — OPS-02 serveStatic + SPA fallback; 2 it() stubs; MISSING messages: (1) Plan 02 will set NODE_ENV=production and assert immutable cache header on /assets/test.js; (2) Plan 02 will write fixture index.html and assert /settings → 200 HTML, /api/unknown → JSON 404
- `tests/safe-07-bind-loopback.test.ts` — SAFE-07; 1 it() stub; MISSING message: Plan 02 will import serve() from @hono/node-server, call serve({ port: 0, hostname: '127.0.0.1' }), assert server.address().address === '127.0.0.1', then server.close()
- `tests/safe-09-no-external-network.test.ts` — SAFE-09; 1 it() stub; MISSING message: Plan 02 will use globSync, scan each line for external http(s):// URLs, honor // allow-external: escape hatch, assert offenders === []
- `tests/safe-checklist.test.ts` — SAFE-01..10 catalog; 1 it() stub; MISSING message: Plan 04 will parse SAFE-01..10 from REQUIREMENTS.md, assert each SAFE-XX has fs.existsSync(<test-file>) or smoke: tag; SAFE-09 must reference tests/safe-09-no-external-network.test.ts; SAFE-07 must reference tests/safe-07-bind-loopback.test.ts

## Verification Output

```
Test Files  4 failed | 1 skipped (5)
      Tests  5 failed | 1 skipped (6)
```

Grep for MISSING messages: `grep -c 'MISSING — Wave' /tmp/06-01-verify.txt` → **5**

Full suite: `Tests  5 failed | 333 passed | 1 skipped (339)` — 333 pre-existing tests unaffected.

## Decisions Made

- Used `expect.fail()` over `it.todo()` so failures surface explicit contract messages (Plan 02 implementers see exactly what assertion they must write)
- build-output test uses `INCLUDE_BUILD_TEST=1` guard (not `SKIP_BUILD_TEST=1` as the CONTEXT.md mentioned, because the PLAN.md spec uses the positive opt-in form)
- No new npm dependencies installed; tinyglobby already present as transitive dep

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Wave 1 (Plan 02) can begin immediately: every implementation task has a concrete RED test
- VALIDATION.md Wave 0 stubs checklist: all 5 boxes ready to check
- Plan 02 target: turn `tests/build-output.test.ts`, `tests/serve-static.test.ts`, `tests/safe-07-bind-loopback.test.ts`, `tests/safe-09-no-external-network.test.ts` GREEN
- Plan 04 target: turn `tests/safe-checklist.test.ts` GREEN

## Self-Check: PASSED

- tests/build-output.test.ts: FOUND
- tests/serve-static.test.ts: FOUND
- tests/safe-07-bind-loopback.test.ts: FOUND
- tests/safe-09-no-external-network.test.ts: FOUND
- tests/safe-checklist.test.ts: FOUND
- Commit d69e8ba: FOUND

---
*Phase: 06-safety-hardening-windows-service*
*Completed: 2026-05-23*

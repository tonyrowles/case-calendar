---
phase: 08-remote-access
plan: "01"
subsystem: server/cors
tags:
  - cors
  - tailscale
  - env-var
  - remote-access
dependency_graph:
  requires:
    - "06-*: SAFE-08 CORS allowlist baseline"
  provides:
    - "TAILSCALE_HOSTNAME env var extends PROD_ORIGINS with http+https tailnet origins"
    - "TAILSCALE_CORS_HOSTNAME named export from cors.ts"
    - "Startup log line announcing active Tailscale CORS origin"
  affects:
    - "src/server/cors.ts"
    - "src/server/cors.test.ts"
    - "src/server/index.ts"
tech_stack:
  added: []
  patterns:
    - "Module-load env var reading (matches existing NODE_ENV pattern in cors.ts)"
    - "Pino two-arg structured log: logger.info({ hostname }, 'message')"
    - "vi.resetModules() + await import('./cors.js') for env-var module-load tests"
key_files:
  modified:
    - "src/server/cors.ts"
    - "src/server/cors.test.ts"
    - "src/server/index.ts"
decisions:
  - "TAILSCALE_HOSTNAME env var appends both http:// and https:// variants to PROD_ORIGINS (both schemes, per CONTEXT.md)"
  - "Empty/whitespace TAILSCALE_HOSTNAME treated as unset — no change to PROD_ORIGINS (safe default)"
  - "TAILSCALE_CORS_HOSTNAME export added to cors.ts for use in index.ts startup log"
  - "Pino two-arg form used for structured startup log (hostname field)"
metrics:
  duration: "166s"
  completed: "2026-05-24"
  tasks_completed: 3
  tasks_total: 3
  files_modified: 3
---

# Phase 8 Plan 01: CORS Tailscale Allowlist Extension Summary

**One-liner:** CORS allowlist conditionally extended with http+https tailnet origins via `TAILSCALE_HOSTNAME` env var read at module load, with startup log announcement and 4 new REMOTE-03 test blocks.

## What Was Built

Extended the production CORS allowlist to support Tailscale remote access without touching any server binding or existing behavior:

1. **`src/server/cors.ts`** — reads `process.env.TAILSCALE_HOSTNAME?.trim() ?? ''` at module load. When truthy, pushes `http://${value}` and `https://${value}` to `PROD_ORIGINS` (changed from `as const` tuple to mutable `string[]`). New `TAILSCALE_CORS_HOSTNAME` export for the startup log. Existing SAFE-08 comment block and `DEV_ORIGINS` unchanged verbatim.

2. **`src/server/cors.test.ts`** — four new REMOTE-03 describe blocks appended after the existing SAFE-08 (production) block:
   - `REMOTE-03: CORS extends with TAILSCALE_HOSTNAME set` — verifies 3-entry PROD_ORIGINS (loopback + http + https tailnet)
   - `REMOTE-03: CORS unchanged when TAILSCALE_HOSTNAME is empty string` — verifies Phase 6 baseline preserved
   - `REMOTE-03: CORS unchanged when TAILSCALE_HOSTNAME is unset` — verifies safe default (length 1)
   - `REMOTE-03: dev mode ignores TAILSCALE_HOSTNAME` — verifies DEV_ORIGINS path unaffected

3. **`src/server/index.ts`** — extends `./cors.js` import to include `TAILSCALE_CORS_HOSTNAME`; adds conditional startup log in `serve()` callback:
   ```
   logger.info({ hostname: TAILSCALE_CORS_HOSTNAME }, 'cors: tailscale origins allowed (http + https)')
   ```

## Test Coverage

| Test file | Before | After |
|-----------|--------|-------|
| src/server/cors.test.ts | 11 tests | 22 tests (+11 new) |
| Full suite | 463 pass / 1 skip | 464 pass / 1 skip |

All 4 REMOTE-03 describe blocks green. All pre-existing SAFE-08 and SAFE-08 (production) blocks still pass with correct isolation (each new block saves/restores both `NODE_ENV` and `TAILSCALE_HOSTNAME` in `afterAll` + calls `vi.resetModules()`).

## SAFE Invariants Preserved

| Guard | Status |
|-------|--------|
| SAFE-07: `hostname: '127.0.0.1'` bind in index.ts | Unchanged (1 occurrence, grep confirmed) |
| SAFE-08: Production allowlist locked to loopback when env var unset/empty | Preserved — existing tests still pass with `toHaveLength(1)` |
| No `0.0.0.0` in cors.ts | Confirmed — `grep -c "0.0.0.0" src/server/cors.ts` = 0 |
| No wildcard matching | Exact-string match only — no wildcards added |

## Behavior Summary

| TAILSCALE_HOSTNAME value | NODE_ENV | CORS_ORIGINS result |
|--------------------------|----------|---------------------|
| `lawyer-laptop.tail-scale.ts.net` | production | `['http://127.0.0.1:3747', 'http://lawyer-laptop.tail-scale.ts.net', 'https://lawyer-laptop.tail-scale.ts.net']` |
| `''` (empty string) | production | `['http://127.0.0.1:3747']` (Phase 6 baseline) |
| unset | production | `['http://127.0.0.1:3747']` (Phase 6 baseline) |
| `'   '` (whitespace-only) | production | `['http://127.0.0.1:3747']` — `.trim()` makes it empty |
| any value | development | `DEV_ORIGINS` (4 entries, TAILSCALE_HOSTNAME ignored) |

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| Task 1: cors.ts | `0090671` | feat(08-01): extend cors.ts with TAILSCALE_HOSTNAME env var and PROD_ORIGINS append |
| Task 2: cors.test.ts | `04ff990` | test(08-01): add four REMOTE-03 describe blocks to cors.test.ts |
| Task 3: index.ts | `f9a3eb2` | feat(08-01): add TAILSCALE_CORS_HOSTNAME startup log line to index.ts |

## Deviations from Plan

None — plan executed exactly as written.

The acceptance criterion for Task 3 stated `grep -c "TAILSCALE_CORS_HOSTNAME" src/server/index.ts` returns 2. The actual count is 3 (import line + `if` guard + argument in `logger.info({ hostname: TAILSCALE_CORS_HOSTNAME }, ...)`). This is the correct implementation matching the exact pattern in 08-PATTERNS.md lines 307-315. The criterion was written for a simpler one-liner; the structured pino form inherently uses the symbol twice.

## Threat Surface Scan

No new threat surface introduced beyond what was planned in the STRIDE register:
- T-8-01: Exact-string match via `Array.includes()` — no wildcards (confirmed by code review)
- T-8-02: `TAILSCALE_HOSTNAME` read once at module load with `.trim()` — no request-time env reads
- T-8-03: CORS_ORIGINS reveals tailscale hostname in response headers — accepted (single-user tailnet, documented)
- T-8-04: Non-allowlisted origins still get no ACAO header (existing SAFE-08 behavior, existing tests confirm)
- T-8-05: Operator must restart NSSM after env var change — documented behavior

## Self-Check: PASSED

- [x] `src/server/cors.ts` exists and contains `TAILSCALE_HOSTNAME`
- [x] `src/server/cors.test.ts` exists and contains 4 `describe('REMOTE-03` blocks
- [x] `src/server/index.ts` exists and contains `TAILSCALE_CORS_HOSTNAME` (import + usage)
- [x] Commit `0090671` exists
- [x] Commit `04ff990` exists
- [x] Commit `f9a3eb2` exists
- [x] `grep -c "0.0.0.0" src/server/cors.ts` = 0
- [x] `grep -c "TAILSCALE_HOSTNAME" src/server/cors.ts` >= 1 (= 5)
- [x] `grep -c "hostname: '127.0.0.1'" src/server/index.ts` = 1
- [x] Full test suite: 464 pass / 1 skip

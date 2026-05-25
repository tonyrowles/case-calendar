---
phase: 07-polish-quick-wins
plan: 01
subsystem: api
tags: [ical, hono, etag, drizzle, clipboard, settings, rfc5545]

requires:
  - phase: 01-scaffold-save
    provides: Hono server with deadlinesRouter, better-sqlite3 DB, Drizzle ORM schema
  - phase: 03-list-view-filters
    provides: settings page layout, AddTypeRow pattern for client state machines

provides:
  - "GET /api/deadlines.ics: RFC 5545 VCALENDAR feed with Drizzle-filtered, ETag-cached iCal output"
  - "registerIcsRoute() function extending deadlinesRouter with per-route etag() middleware"
  - "SubscribeIcalItem component: clipboard copy state machine with 2s/5s timeout revert"
  - "Calendar Subscription section in settings page"
  - "tests/fixtures/sample-calendar.ics: CRLF-correct snapshot fixture with masked timestamps"

affects: [07-02, 07-03, 07-04, phase-end-verification]

tech-stack:
  added:
    - "ics@3.12.0 (added to package.json dependencies; was already installed)"
    - "hono/etag middleware (per-route only; not global)"
  patterns:
    - "registerIcsRoute(router) — extend existing router, not a new Hono instance"
    - "sqliteTimestampToUnixMs() — convert SQLite 'YYYY-MM-DD HH:MM:SS' UTC to unix ms for ics"
    - "etag() applied per-route on GET /deadlines.ics (Pitfall 5: never globally)"
    - "SubscribeIcalItem state machine: 'idle|copied|failed' with ref-tracked timeout cleanup"
    - "vi.mock hoisted to module top level (vitest module mocking requirement)"

key-files:
  created:
    - src/server/routes/deadlines.ics.ts
    - src/server/routes/deadlines.ics.test.ts
    - src/client/components/settings/SubscribeIcalItem.tsx
    - src/client/components/settings/SubscribeIcalItem.test.tsx
    - tests/fixtures/sample-calendar.ics
  modified:
    - src/server/routes/deadlines.ts
    - src/client/routes/settings.tsx
    - package.json

key-decisions:
  - "hono/etag import path is 'hono/etag' not 'hono/middleware/etag' (package.json exports key)"
  - "ics line folding uses CRLF+TAB (not CRLF+SPACE); test regex updated to /\\r\\n[\\t ]/)"
  - "Snapshot fixture UID masked before comparison — SQLite autoincrement not reset on DELETE"
  - "ics@3.12.0 sync createEvents API used (fits Hono synchronous handler style)"
  - "STATUS:CONFIRMED always; NEVER STATUS:CANCELLED (calendar clients hide cancelled events)"
  - "WEBCAL_URL hardcoded constant per SAFE-07 (never parameterized)"

patterns-established:
  - "ICS handler as registerIcsRoute(router) — keeps deadlines.ts focused on JSON CRUD"
  - "Per-route ETag middleware pattern (not global) to avoid ETags on mutation endpoints"
  - "Clipboard state machine with useRef timeout cleanup for unmount safety"

requirements-completed: [POLISH-01]

duration: 70min
completed: 2026-05-24
---

# Phase 07 Plan 01: iCal Feed + Subscribe Settings Item Summary

**RFC 5545 iCal feed at GET /api/deadlines.ics with Drizzle filters, ETag 304 caching, and a webcal:// clipboard copy item in the settings panel**

## Performance

- **Duration:** 70 min
- **Started:** 2026-05-24T02:19:23Z
- **Completed:** 2026-05-24T05:28:54Z
- **Tasks:** 2 (each with TDD RED + GREEN cycles)
- **Files modified:** 7 (5 created, 2 modified) + package.json

## Accomplishments
- GET /api/deadlines.ics returns valid RFC 5545 VCALENDAR with all-day VEVENTs
- Three filters: ?case= (exact match), ?type= (CSV of integers, capped at 50), ?showCompleted=1
- ETag round-trip: Hono etag() middleware SHA-1 hashes body; If-None-Match returns 304 with no body
- Settings panel "Calendar Subscription" section with SubscribeIcalItem row
- Copy button: webcal://localhost:3747/api/deadlines.ics to clipboard; Check icon 2s; failure shows raw URL 5s
- All 13 server integration tests + 5 client jsdom tests pass; full suite 421 tests green

## Task Commits

Each task was committed atomically with RED/GREEN TDD cycles:

1. **Task 1 RED: iCal handler tests** - `3e81014` (test)
2. **Task 1 GREEN: iCal handler + fixture** - `03dbb60` (feat)
3. **Task 2 RED: SubscribeIcalItem tests** - `d3bc9af` (test)
4. **Task 2 GREEN: SubscribeIcalItem + settings wire** - `d27e1a0` (feat)

**Plan metadata:** (this SUMMARY commit)

## Files Created/Modified
- `/home/fatduck/case-calendar/src/server/routes/deadlines.ics.ts` - iCal feed handler: registerIcsRoute(), Drizzle filter, createEvents(), etag() per-route
- `/home/fatduck/case-calendar/src/server/routes/deadlines.ics.test.ts` - 13 integration tests for all behaviors
- `/home/fatduck/case-calendar/src/server/routes/deadlines.ts` - import + mount registerIcsRoute(deadlinesRouter) at end
- `/home/fatduck/case-calendar/src/client/components/settings/SubscribeIcalItem.tsx` - clipboard copy state machine
- `/home/fatduck/case-calendar/src/client/components/settings/SubscribeIcalItem.test.tsx` - 5 jsdom tests
- `/home/fatduck/case-calendar/src/client/routes/settings.tsx` - Calendar Subscription section added
- `/home/fatduck/case-calendar/tests/fixtures/sample-calendar.ics` - CRLF snapshot fixture with MASKED timestamps
- `/home/fatduck/case-calendar/package.json` - ics@3.12.0 added to dependencies

## Decisions Made

1. **hono/etag import path** — The correct import is `'hono/etag'` not `'hono/middleware/etag'`. The hono package.json exports map uses `./etag` as the key. Research docs referenced `hono/middleware/etag` which is incorrect for this hono version.

2. **ics line folding uses CRLF+TAB** — RFC 5545 §3.1 allows either SPACE or HTAB after CRLF for line continuation. The ics@3.12.0 library uses HTAB (`\t`), not SPACE. Test 13 regex updated to `/\r\n[\t ]/` to match either.

3. **Snapshot fixture UID masking** — SQLite autoincrement counters don't reset on `DELETE FROM deadlines`. The UID in the fixture (`1@case-calendar.local`) would never match later test runs where the counter had already been incremented. Added UID masking alongside timestamp masking in the snapshot comparison. UID stability is separately verified in Test 3.

4. **vi.mock at top level** — vitest warns (and will error in future versions) when `vi.mock()` is nested inside `it()` blocks. Moved the API mock to top-level in the test file so hoisting works correctly.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected hono etag middleware import path**
- **Found during:** Task 1 (GREEN phase implementation)
- **Issue:** Plan and RESEARCH.md documented `import { etag } from 'hono/middleware/etag'` but this specifier is not in hono's package.json exports map. Vite threw `Missing "./middleware/etag" specifier in "hono" package`.
- **Fix:** Changed import to `'hono/etag'` — the correct key in hono's exports map (verified from node_modules/hono/package.json).
- **Files modified:** src/server/routes/deadlines.ics.ts
- **Verification:** Tests passed; etag middleware applied correctly, 304 returned on If-None-Match.
- **Committed in:** 03dbb60 (Task 1 GREEN commit)

**2. [Rule 1 - Bug] Fixed test 13 line folding assertion for HTAB vs SPACE**
- **Found during:** Task 1 (GREEN phase) — Test 13 failing after handler was implemented
- **Issue:** Plan specified `/\r\n /` regex for RFC 5545 line folding but ics@3.12.0 outputs `\r\n\t` (CRLF+HTAB). Both are valid per RFC 5545 §3.1 but the test was too strict.
- **Fix:** Updated regex to `/\r\n[\t ]/` to accept either continuation character.
- **Files modified:** src/server/routes/deadlines.ics.test.ts
- **Verification:** Test 13 passes.
- **Committed in:** 03dbb60 (Task 1 GREEN commit — test fix bundled)

**3. [Rule 1 - Bug] Fixed snapshot test UID comparison for autoincrement drift**
- **Found during:** Task 1 (GREEN phase) — Test 12 failing after fixture was generated
- **Issue:** SQLite AUTOINCREMENT counters persist across DELETE operations in the test DB. The fixture was generated with id=1 but the test runner's DB had already inserted many rows from prior tests, producing id=67+. Fixture comparison failed with `UID:1@case-calendar.local` vs `UID:67@case-calendar.local`.
- **Fix:** Added UID normalization (`UID:MASKED@case-calendar.local`) to both the response body and fixture before comparison. UID stability is tested independently in Test 3.
- **Files modified:** src/server/routes/deadlines.ics.test.ts
- **Verification:** Test 12 passes across all test runs regardless of row count.
- **Committed in:** 03dbb60 (Task 1 GREEN commit — test fix bundled)

**4. [Rule 2 - Missing Critical] Moved vi.mock to module top level**
- **Found during:** Task 2 (GREEN phase) — vitest warning about nested vi.mock
- **Issue:** Plan's test boilerplate placed `vi.mock('@/client/lib/api.js', ...)` inside the Test 5 `it()` block. Vitest warns this will become an error in future versions (mocks are hoisted regardless, but nested placement is misleading).
- **Fix:** Moved `vi.mock` to module top level; removed redundant nested mock call.
- **Files modified:** src/client/components/settings/SubscribeIcalItem.test.tsx
- **Verification:** No more vitest warning; all 5 tests pass.
- **Committed in:** d27e1a0 (Task 2 GREEN commit — bundled fix)

---

**Total deviations:** 4 auto-fixed (3 Rule 1 bugs, 1 Rule 2 missing critical)
**Impact on plan:** All fixes necessary for correctness. No scope creep. SAFE-03 and SAFE-07 invariants maintained.

## Issues Encountered

- **Fixture generation workflow** — Can't run `tsx` scripts outside the project directory (node_modules lookup fails). Resolution: created a temporary vitest test file inside src/ that generated the fixture via app.request() in the test environment, then deleted the temp file. This is the correct approach since the test DB only exists during vitest runs.

## Known Stubs

None — all code paths are fully wired. The iCal handler reads real data from the SQLite DB. The clipboard URL is hardcoded per SAFE-07 (not a stub, an intentional constant).

## Threat Flags

No new security surfaces beyond what was modeled in the plan's `<threat_model>`:
- T-7-02 (Drizzle parameterized queries for ?case= and ?type=): implemented correctly
- T-7-03 (type CSV cap at 50): implemented via `.slice(0, 50)`
- T-7-04 (ETag 304 for poll caching): implemented via Hono etag() middleware
- T-7-05 (hardcoded webcal URL): implemented as module constant WEBCAL_URL

## SAFE-03 Gate (required)

`grep -n "new Date(" src/server/routes/deadlines.ics.ts`:
- Line 19: `new Date(ts.replace(' ', 'T') + 'Z')` — converts SQLite timestamp to full UTC ISO datetime (NOT a bare date string — SAFE-03 compliant)
- Line 72: `new Date(y, m - 1, day + 1)` — three-argument local-time constructor for date arithmetic (SAFE-03 compliant)

No `new Date(isoDateString)` patterns introduced.

## Next Phase Readiness
- Plan 07-02 (Jump-to-Date), 07-03 (Density Badge), 07-04 (Quick Duplicate) can proceed independently
- iCal feed is ready for external calendar subscription (Outlook/Apple Calendar)
- Settings panel subscription item UI is live

## Self-Check

**Files created:**
- src/server/routes/deadlines.ics.ts: EXISTS
- src/server/routes/deadlines.ics.test.ts: EXISTS
- src/client/components/settings/SubscribeIcalItem.tsx: EXISTS
- src/client/components/settings/SubscribeIcalItem.test.tsx: EXISTS
- tests/fixtures/sample-calendar.ics: EXISTS

**Commits:**
- 3e81014: EXISTS (test: RED phase Task 1)
- 03dbb60: EXISTS (feat: GREEN phase Task 1)
- d3bc9af: EXISTS (test: RED phase Task 2)
- d27e1a0: EXISTS (feat: GREEN phase Task 2)

## Self-Check: PASSED

---
*Phase: 07-polish-quick-wins*
*Completed: 2026-05-24*

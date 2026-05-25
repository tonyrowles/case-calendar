---
phase: 11-natural-language-quick-add
plan: "02"
subsystem: nl-parser-route
tags: [nl-parser, route, hono, zod, NL-02, tdd]
dependency_graph:
  requires: [11-01]
  provides: [POST /api/deadlines/parse HTTP contract]
  affects: [src/server/routes/deadlines.ts]
tech_stack:
  added: []
  patterns: [zod-validator middleware, instanceof error dispatch, SAFE-03 date validation]
key_files:
  created:
    - src/server/routes/deadlines.parse.test.ts
  modified:
    - src/server/routes/deadlines.ts
decisions:
  - "Pre-flight env check (503 before parseDeadline call) ensures parseDeadline is never invoked with empty API key, satisfying T-11-02-AUTH and test 11-02-08 assertion"
  - "Comment containing 'new Date(parsed.date)' reworded to avoid triggering SAFE-03 grep guard (changed to parseLocalDate description)"
  - "npm install run in project root to install @anthropic-ai/sdk — it was listed in package.json from Plan 11-01 but not yet installed; without it, all test files importing deadlines.ts (transitively) failed"
metrics:
  duration: "~267s"
  completed: "2026-05-24"
  tasks_completed: 2
  files_changed: 2
---

# Phase 11 Plan 02: POST /api/deadlines/parse Route Summary

**One-liner:** HTTP route mounting Plan 01's parseDeadline with Zod input validation, SAFE-03 date round-trip, case-insensitive type resolution, and 503/422/504 error class dispatch.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Write deadlines.parse.test.ts (RED) | 702ea0b | src/server/routes/deadlines.parse.test.ts (created, 215 lines) |
| 2 | Mount POST /api/deadlines/parse (GREEN) | 1587d94 | src/server/routes/deadlines.ts (modified, +102 lines) |

## Test Coverage

12 integration test cases via `app.request()` against the assembled Hono app:

| Test | Path | Status Code | Assertion |
|------|------|-------------|-----------|
| 11-02-01 | Happy path | 200 | Deposition typeName resolves to id=2 |
| 11-02-02 | Null description | 200 | description is null, not undefined |
| 11-02-03 | Case-insensitive match | 200 | 'deposition' → id=2 |
| 11-02-04 | Other fallback | 200 | 'Motion' (unknown) → id=9 (Other) |
| 11-02-05 | Invalid calendar date | 422 parse_failed | '2026-13-99' passes regex but parseLocalDate returns null |
| 11-02-06 | ParserFailedError thrown | 422 parse_failed | error.code='parse_failed' |
| 11-02-07 | ParserTimeoutError thrown | 504 parser_timeout | error.code='parser_timeout' |
| 11-02-08 | API key unset | 503 parser_unconfigured | parseDeadline NOT called (mock.calls.length===0) |
| 11-02-09 | Missing text field | 422 validation_failed | {} body |
| 11-02-10 | Empty text | 422 validation_failed | text='' |
| 11-02-11 | Text >500 chars | 422 validation_failed | text='a'.repeat(501) |
| 11-02-12 | Non-string text | 422 validation_failed | text=123 |

All 12 passed GREEN. Full suite: 68 test files passed (1 skipped, 0 failed).

## Requirements Addressed

- **NL-02**: POST /api/deadlines/parse route mounted with public HTTP contract (request/response/error shapes) that Plan 03's client helper will consume.

## Threat Dispositions

| Threat ID | Disposition | Implementation |
|-----------|-------------|----------------|
| T-11-02-INPUT | Mitigated | `z.string().min(1).max(500)` via zValidator; 422 validation_failed on failure |
| T-11-02-HALLUCINATE-DATE | Mitigated | Regex + `parseLocalDate` round-trip (SAFE-03); never `new Date(string)` |
| T-11-02-HALLUCINATE-TYPE | Mitigated | Case-insensitive match + "Other" fallback; tests 11-02-03/04 confirm |
| T-11-02-AUTH | Mitigated | Pre-flight env check returns 503 before parseDeadline is called; test 11-02-08 asserts mock.calls.length===0 |
| T-11-02-DOS | Accepted | Single-user 127.0.0.1; 500-char max; maxRetries:0 inherited from Plan 01 |
| T-11-02-LEAK | Accepted | logger.info logs inputLength/caseLabel/typeId/date, NOT raw text |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] npm install to make @anthropic-ai/sdk available**
- **Found during:** Task 2 GREEN run (full suite check)
- **Issue:** `@anthropic-ai/sdk` was in `package.json` dependencies (added by Plan 11-01) but `npm install` had not been run. All test files that transitively imported `deadlines.ts` → `nl-parser.ts` → `@anthropic-ai/sdk` were failing with "Cannot find package '@anthropic-ai/sdk'". This is a blocking issue for the full suite.
- **Fix:** Ran `npm install` in `/home/fatduck/case-calendar/` (project root). The SDK was installed (163 packages updated). After install, all 68 test files pass.
- **Files modified:** None (node_modules only)
- **Commit:** N/A (node_modules not committed)

**2. [Rule 1 - Bug] Comment triggered SAFE-03 grep guard**
- **Found during:** Post-implementation verification
- **Issue:** Comment "Never use new Date(parsed.date) directly" caused `grep -c "new Date(parsed" src/server/routes/deadlines.ts` to return 1 (should be 0 per plan verification criteria).
- **Fix:** Rewrote comment to "SAFE-03: always use parseLocalDate(isoString), not the Date constructor with a string arg"
- **Files modified:** src/server/routes/deadlines.ts

## Known Stubs

None. The route is fully wired: input validation → env check → parseDeadline (mocked in tests, real in production) → type resolution → date validation → structured JSON response.

## Threat Flags

None. No new network endpoints, auth paths, file access patterns, or schema changes beyond what was planned.

## Hand-off to Plan 03

**Public HTTP contract for Plan 03's `parseDeadline` client helper:**

```
POST /api/deadlines/parse
Content-Type: application/json
Body: { "text": "Smith deposition June 15" }   (1-500 chars)

200 OK:
{ "caseLabel": "Smith v. Jones", "typeId": 2, "date": "2026-06-15", "description": "10am" | null }

422 Unprocessable Entity (validation):
{ "error": { "code": "validation_failed", "message": "text must be a string between 1 and 500 characters." } }

422 Unprocessable Entity (parse):
{ "error": { "code": "parse_failed", "message": "Could not parse the deadline. Try rewording." } }

503 Service Unavailable:
{ "error": { "code": "parser_unconfigured", "message": "Set ANTHROPIC_API_KEY in .env.local to enable NL parsing." } }

504 Gateway Timeout:
{ "error": { "code": "parser_timeout", "message": "Parser timed out. Try again." } }
```

typeId in the 200 response is always a valid DB id (resolved via case-insensitive match or "Other" fallback).

## Self-Check: PASSED

- [x] `src/server/routes/deadlines.parse.test.ts` exists: confirmed (215 lines)
- [x] `src/server/routes/deadlines.ts` modified: confirmed (route at `/deadlines/parse`)
- [x] RED commit exists: 702ea0b
- [x] GREEN commit exists: 1587d94
- [x] All 12 parse tests pass: confirmed
- [x] Full suite 68 files pass: confirmed
- [x] SAFE-03 grep guard: `grep -c "new Date(parsed"` = 0
- [x] `grep -c "/deadlines/parse"` = 3 (definition, comment, test path)
- [x] `grep -c "ParserUnconfiguredError\|ParserFailedError\|ParserTimeoutError"` = 5

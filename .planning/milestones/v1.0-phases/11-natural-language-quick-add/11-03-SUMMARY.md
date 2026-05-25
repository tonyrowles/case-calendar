---
phase: 11-natural-language-quick-add
plan: 03
subsystem: ui
tags: [cmdk, command-palette, nl-quick-add, tanstack-query, useMutation, prefill, nlSource, review-save-banner, NL-01, NL-03]

# Dependency graph
requires:
  - phase: 11-02
    provides: "POST /api/deadlines/parse route returning { caseLabel, typeId, date, description }"
  - phase: 07-polish
    provides: "POLISH-04 prefillValues prop on DeadlineForm — reused without changes"
provides:
  - "parseDeadline(text) API helper in api.ts with ApiError code branching"
  - "ParsedDeadlineResult interface (caseLabel, typeId, date, description | null)"
  - "CommandPaletteShell: full NL behavior — controlled input, Enter handler, useMutation, error/loading states, onParsed callback"
  - "App.tsx nlSource state + merged prefillValues useMemo (nlSource > duplicateSource precedence)"
  - "Amber Review & save banner above DeadlineForm when nlSource is active (NL-03)"
  - "13 CommandPaletteShell tests covering: Enter capture, success/error paths, palette open/close, input preservation"
affects:
  - "11-04 (if any): nlSource wiring is complete; future plans can set nlSource to prefill the form"
  - "verify-work: user must press Cmd+K, type a deadline, and verify form opens prefilled"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "nlSource mirrors duplicateSource in App.tsx (same useMemo precedence pattern)"
    - "useMutation with ApiError code branching for per-error user messages in CommandPaletteShell"
    - "shouldFilter={false} on cmdk Command to prevent Enter intercept by cmdk keyboard controller"
    - "Amber banner rendered inline in formSlot conditional (no DeadlineForm.tsx changes)"

key-files:
  created:
    - "src/client/components/help/CommandPaletteShell.test.tsx — full NL behavior tests (13 tests)"
  modified:
    - "src/client/lib/api.ts — added ParsedDeadlineResult interface + parseDeadline() helper"
    - "src/client/components/help/CommandPaletteShell.tsx — complete NL rewrite with useMutation"
    - "src/client/App.tsx — nlSource state, expanded prefillValues, amber banner, onParsed wiring"

key-decisions:
  - "shouldFilter={false} on cmdk Command is mandatory — prevents Enter from being intercepted by cmdk's keyboard controller even when no CommandItems exist"
  - "ApiError used (not plain Error) so CommandPaletteShell can branch on err.code for per-error messages"
  - "Amber Review & save banner lives in App.tsx formSlot (not DeadlineForm.tsx) — DeadlineForm.tsx unchanged"
  - "nlSource takes precedence over duplicateSource in prefillValues useMemo — mutual exclusion enforced"
  - "onParsed in App.tsx clears both duplicateSource and selected deadline (returns form to create mode)"
  - "vi.clearAllMocks() added to afterEach to prevent mock call count bleed between tests"

patterns-established:
  - "NL prefill pattern: palette onParsed → setNlSource → prefillValues useMemo → DeadlineForm"
  - "Review & save banner: conditional render in formSlot, role=status aria-live=polite"
  - "Error message mapping function declared at module scope outside React component"

requirements-completed: [NL-01, NL-03]

# Metrics
duration: 4min
completed: 2026-05-24
---

# Phase 11 Plan 03: CommandPaletteShell + App.tsx nlSource Wiring Summary

**End-to-end NL quick-add: Cmd+K palette captures Enter, fires parseDeadline mutation, closes on success and opens DeadlineForm prefilled via nlSource state with amber Review & save banner enforcing NL-03**

## Performance

- **Duration:** 4 min
- **Started:** 2026-05-24T17:49:21Z
- **Completed:** 2026-05-24T17:53:21Z
- **Tasks:** 3 (TDD: RED + GREEN + integration)
- **Files modified:** 4

## Accomplishments
- Added `parseDeadline(text)` and `ParsedDeadlineResult` to api.ts — mirrors `createDeadlineType` ApiError pattern so callers can branch on `err.code`
- Upgraded CommandPaletteShell from Phase 5 empty stub to full NL behavior: controlled input, `shouldFilter={false}`, `useMutation`, `mapErrorMessage()`, loading/error/success states, `onParsed` prop
- Wired `nlSource` state in App.tsx with expanded `prefillValues` useMemo (nlSource > duplicateSource), amber "Review & save" banner, and mutual-exclusion clearing in onNewDeadline/onCancel/onSuccess
- 13 CommandPaletteShell tests all pass; full suite 68 files / 598 tests green

## TDD Gate Compliance

- RED commit: `646c68d` — `test(11-03): add failing tests for NL CommandPaletteShell + parseDeadline helper`
- GREEN commit: `2552373` — `feat(11-03): wire NL command palette with parseDeadline mutation (GREEN)`
- Task 3 integration: `10b8c8c` — `feat(11-03): wire nlSource + Review-and-save banner in App.tsx (NL-01/NL-03)`

## Task Commits

1. **Task 1: parseDeadline helper + tests (RED)** - `646c68d` (test)
2. **Task 2: Upgrade CommandPaletteShell (GREEN)** - `2552373` (feat)
3. **Task 3: Wire nlSource + Review & save banner** - `10b8c8c` (feat)

## Files Created/Modified
- `src/client/lib/api.ts` — Added `ParsedDeadlineResult` interface + `parseDeadline()` helper (throws `ApiError` with code)
- `src/client/components/help/CommandPaletteShell.tsx` — Complete NL rewrite: controlled input, `shouldFilter={false}`, `useMutation`, error message mapping, `onParsed` prop
- `src/client/components/help/CommandPaletteShell.test.tsx` — 13 tests: 3 updated KBD-09 + 10 NL behavior tests (11-03-02 through 11-03-11)
- `src/client/App.tsx` — `nlSource` state, expanded `prefillValues` useMemo, amber banner, `onParsed` wiring, `setNlSource(null)` in 3 clearing sites

## Test Count Breakdown

| Category | Count | Notes |
|----------|-------|-------|
| KBD-09 (updated) | 3 | Placeholder text updated to NL prompt; Esc/open/close behavior preserved |
| 11-03-02: controlled input | 1 | `fireEvent.change` updates `inputValue` |
| 11-03-03: Enter fires mutation | 1 | Non-empty input triggers `parseDeadline()` once |
| 11-03-04: empty input guard | 1 | Empty + whitespace-only inputs do not fire |
| 11-03-05: success path | 1 | `onParsed` called, `onOpenChange(false)`, input cleared |
| 11-03-06: parser_unconfigured | 1 | Error shown with DEPLOYMENT.md anchor; palette open |
| 11-03-07: parser_timeout | 1 | Timeout message shown; palette open |
| 11-03-08: parse_failed | 1 | Reword message shown; palette open |
| 11-03-09: loading state | 1 | "Parsing…" visible while `isPending=true` |
| 11-03-10: shouldFilter regression | 1 | `data-testid="cmdk-shell-root"` confirms guard |
| 11-03-11: input preserved after error | 1 | Value unchanged after rejection settles |
| **Total** | **13** | All pass |

## Decisions Made

- `shouldFilter={false}` on cmdk `Command` is mandatory per RESEARCH.md Pitfall 3 — without it, cmdk intercepts Enter to select CommandItems
- `ApiError` (not plain `Error`) enables per-code error message mapping in `mapErrorMessage()`
- `onParsed` in App.tsx also clears `selectedDeadlineId` / `selectedDeadlineIndex` so the form returns to create mode (not edit mode) after palette parse
- `vi.clearAllMocks()` added to `afterEach` after discovering test 11-03-04 was picking up mock call counts from the previous test (deviation Rule 1 auto-fix)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Added vi.clearAllMocks() to afterEach for isolated mock call counts**
- **Found during:** Task 2 (GREEN test run)
- **Issue:** Test 11-03-04 (empty input should not fire mutation) failed because `vi.restoreAllMocks()` does not reset mock call counts — the mock had 1 call from the previous test (11-03-03)
- **Fix:** Added `vi.clearAllMocks()` before `vi.restoreAllMocks()` in `afterEach`
- **Files modified:** `src/client/components/help/CommandPaletteShell.test.tsx`
- **Verification:** All 13 tests pass with isolated call counts
- **Committed in:** `2552373` (Task 2 GREEN commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 bug)
**Impact on plan:** Minimal. Test isolation fix; no production code changes. No scope creep.

## Threat Dispositions

| Threat ID | Disposition | Verification |
|-----------|-------------|--------------|
| T-11-03-AUTOSAVE | Mitigated — no code path from `parseMutation.onSuccess` to `form.handleSubmit` | `grep -r handleSubmit src/client/components/help/` returns zero hits |
| T-11-03-DOUBLE-FIRE | Mitigated — `if (parseMutation.isPending) return` in `handleKeyDown` | Test 11-03-09 verifies pending state is shown |
| T-11-03-FOCUS-STEAL | Mitigated — `useMemo([nlSource, duplicateSource])` provides stable object reference | Existing `DeadlineForm.prefill.test.tsx` confirms prefillValues contract |
| T-11-03-MUTUAL-EXCLUSION | Mitigated — `onParsed` clears `duplicateSource`; `onNewDeadline` clears `nlSource` | Verified via `grep -c "setNlSource\|setDuplicateSource" App.tsx` |
| T-11-03-API-KEY-LEAK | Mitigated — `ANTHROPIC_API_KEY` not in production client code | `grep -r ANTHROPIC_API_KEY src/client/` returns only test file string literal |
| T-11-03-CMDK-ENTER | Mitigated — `shouldFilter={false}` + `e.preventDefault()` in `handleKeyDown` | Test 11-03-10 regression guard; grep confirms `shouldFilter={false}` present |

## Issues Encountered

None beyond the mock isolation fix (documented above as deviation).

## User Setup Required

Manual verification required per 11-VALIDATION.md:
1. Ensure `ANTHROPIC_API_KEY` is set in `.env.local`
2. `npm run dev`
3. Press Cmd+K (or Ctrl+K), type a deadline like "Smith deposition June 15", press Enter
4. Verify form opens prefilled with case label, date, and type
5. Verify amber "Review & save" banner is visible above the form
6. Verify form Save button must be clicked — no auto-save

Without `ANTHROPIC_API_KEY`, the palette should show "NL parser disabled — see docs/DEPLOYMENT.md#nl-quick-add-phase-11" and stay open.

## Known Stubs

None. The NL pipeline is fully wired end-to-end: palette → API → server (Plan 02) → DB form.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced by this plan. The `parseDeadline()` client helper calls the existing `/api/deadlines/parse` route established in Plan 02.

## Next Phase Readiness

- NL-01 and NL-03 are fully implemented
- Cmd+K → type → Enter → prefilled form → user clicks Save is the complete flow
- DeadlineForm.tsx is unchanged (POLISH-04 prefillValues pipeline reused as-is)
- Any future plan can set `nlSource` in App.tsx to open the form with parsed values

## Self-Check

---
*Phase: 11-natural-language-quick-add*
*Completed: 2026-05-24*

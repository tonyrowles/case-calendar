---
phase: 11-natural-language-quick-add
verified: 2026-05-25T01:05:54Z
status: human_needed
score: 3/3
overrides_applied: 0
human_verification:
  - test: "Press Cmd+K (Ctrl+K on Windows), type 'Smith deposition June 15', press Enter"
    expected: "POST /api/deadlines/parse is called; palette closes; DeadlineForm opens with caseLabel='Smith' (or similar), date='2026-06-15', type=Deposition prefilled; amber 'Review & save' banner is visible above the form"
    why_human: "Requires live ANTHROPIC_API_KEY and a running browser; useMutation success path and prefillValues injection cannot be verified without the real Anthropic API responding"
  - test: "With ANTHROPIC_API_KEY unset in .env.local, press Cmd+K, type anything, press Enter"
    expected: "Palette stays open; inline message 'NL parser disabled — see docs/DEPLOYMENT.md#nl-quick-add-phase-11' is shown"
    why_human: "503 error path requires live server with env unset; cannot auto-verify inline error display"
  - test: "After form opens prefilled from NL parse, click Cancel (or press n for new deadline)"
    expected: "Amber 'Review & save' banner disappears; form resets to blank"
    why_human: "nlSource clearing on Cancel/onNewDeadline is a UI state transition requiring browser rendering"
  - test: "After form opens prefilled from NL parse, click Save"
    expected: "Deadline is created in DB with the parsed values; form closes; nlSource cleared; NO auto-save occurred before user clicked Save"
    why_human: "NL-03 no-auto-save guarantee is a behavioral property requiring end-to-end observation"
---

# Phase 11: Natural-Language Quick-Add Verification Report

**Phase Goal:** Lawyer presses Cmd/Ctrl+K, types free-text deadline, sees form prefilled with parsed values, confirms before save; parser model documented in PROJECT.md.
**Verified:** 2026-05-25T01:05:54Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Cmd+K opens palette; Enter on free-text fires POST /api/deadlines/parse | VERIFIED | `CommandPaletteShell.tsx` line 66-75: `handleKeyDown` captures Enter, calls `parseMutation.mutate(trimmed)` via `useMutation({ mutationFn: (text) => parseDeadline(text) })`; `parseDeadline` in `api.ts` lines 159-173 POSTs to `/api/deadlines/parse`; route mounted at `deadlines.ts` lines 102-193 |
| 2 | Form opens prefilled; user must Save (never auto-saved) | VERIFIED | `App.tsx` lines 42-44: `nlSource` state declared; lines 257-273: `prefillValues` useMemo gives nlSource precedence; lines 278-286: amber "Review & save" banner renders when `nlSource` non-null; lines 292 & 333-345: `DeadlineForm` receives prefillValues via prop; no code path from `parseMutation.onSuccess` to `form.handleSubmit`; form Save required |
| 3 | Parser model + rationale in PROJECT.md Key Decisions | VERIFIED | `PROJECT.md` line 87: verbatim locked row "NL parser uses Anthropic Claude (hosted) ... Accepted scope deviation from 'no third-party data'"; line 62: "NL parsing exception (Phase 11)" Context bullet present |

**Score:** 3/3 truths verified (automated checks)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/server/lib/nl-parser.ts` | parseDeadline + DI seam + error types | VERIFIED | 212 lines; exports `parseDeadline`, `setAnthropicImpl`, `__resetAnthropicImpl`, `ParserUnconfiguredError`, `ParserFailedError`, `ParserTimeoutError`, `ParsedDeadline` |
| `src/server/lib/nl-parser.test.ts` | 12 unit tests covering tool args, error paths, DI seam | VERIFIED | 259 lines; 12/12 pass |
| `src/server/routes/deadlines.ts` | POST /deadlines/parse handler | VERIFIED | Lines 102-193; Zod validation, env check, type resolution, SAFE-03 date round-trip, error class dispatch |
| `src/server/routes/deadlines.parse.test.ts` | 12 integration tests via app.request | VERIFIED | 215 lines; 12/12 pass |
| `src/client/lib/api.ts` | parseDeadline(text) helper + ParsedDeadlineResult | VERIFIED | Lines 147-173; throws ApiError with code on non-2xx |
| `src/client/components/help/CommandPaletteShell.tsx` | NL palette: input + useMutation + Enter handler + error display + onParsed | VERIFIED | 114 lines; `shouldFilter={false}`, controlled input, `useMutation`, `mapErrorMessage`, `onParsed` prop |
| `src/client/components/help/CommandPaletteShell.test.tsx` | 13 tests: Enter capture, mutation paths, palette behavior | VERIFIED | 277 lines; 13/13 pass |
| `src/client/App.tsx` | nlSource state + merged prefillValues + onParsed + Review & save banner + clearing | VERIFIED | 13 occurrences of `nlSource`; amber banner at line 280; `setNlSource(null)` at lines 130, 297, 303; `onParsed` wired at line 336 |
| `.planning/PROJECT.md` | NL parser decision in Key Decisions table | VERIFIED | Line 87: locked verbatim row present; line 62: Context exception bullet present |
| `docs/DEPLOYMENT.md` | Phase 11 section with setup runbook | VERIFIED | Line 546: `## NL Quick-Add (Phase 11)`; ANTHROPIC_API_KEY, parse:once, console.anthropic.com, claude-sonnet-4-6 all present |
| `README.md` | NL Quick-Add section with DEPLOYMENT link | VERIFIED | Line 51: `## NL Quick-Add`; link to `docs/DEPLOYMENT.md#nl-quick-add-phase-11` present |
| `.env.example` | ANTHROPIC_API_KEY= with comment | VERIFIED | Line 21: `ANTHROPIC_API_KEY=` with Phase 11 NL Quick-Add comment block |
| `src/server/scripts/parse-once.ts` | Debug CLI importing parseDeadline | VERIFIED | File exists; imports `parseDeadline` from `../lib/nl-parser.js` |
| `package.json` | parse:once script + @anthropic-ai/sdk dependency | VERIFIED | `"parse:once"` at line 22; `"@anthropic-ai/sdk": "^0.98.0"` in dependencies |
| `tests/docs-exist.test.ts` | Phase 11 anchor regression guards | VERIFIED | 14 new anchors across README.md, DEPLOYMENT.md, .env.example, PROJECT.md entries; 82/82 docs-exist tests pass |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/server/lib/nl-parser.ts` | `@anthropic-ai/sdk` | `import Anthropic from '@anthropic-ai/sdk'` | WIRED | Line 17 |
| `src/server/lib/nl-parser.ts` | `process.env.ANTHROPIC_API_KEY` | lazy read inside `buildRealImpl()` only | WIRED | Line 118; NOT at module top-level — test imports never require env var |
| `src/server/routes/deadlines.ts` | `src/server/lib/nl-parser.ts` | `import { parseDeadline, Parser*Error }` | WIRED | Line 8: `from '../lib/nl-parser.js'` |
| `src/server/routes/deadlines.ts` | `src/server/queries.ts (getAllDeadlineTypes)` | `getAllDeadlineTypes()` at line 124 | WIRED | Destructured in existing import line 4 |
| `src/server/routes/deadlines.ts` | `src/shared/lib/date.ts (parseLocalDate)` | SAFE-03 date round-trip line 134 | WIRED | Line 9: `import { parseLocalDate, toISODateString }` |
| `src/client/components/help/CommandPaletteShell.tsx` | `src/client/lib/api.ts (parseDeadline)` | `useMutation({ mutationFn: (text) => parseDeadline(text) })` | WIRED | Line 51 |
| `src/client/App.tsx` | `CommandPaletteShell.tsx` | `onParsed` prop → `setNlSource(parsed)` | WIRED | Lines 333-345 |
| `src/client/App.tsx (prefillValues useMemo)` | `DeadlineForm.tsx` | `prefillValues={prefillValues}` prop; nlSource takes precedence | WIRED | Lines 257-273; nlSource checked before duplicateSource |
| `README.md (## NL Quick-Add)` | `docs/DEPLOYMENT.md#nl-quick-add-phase-11` | markdown link | WIRED | `grep -c "docs/DEPLOYMENT.md#nl-quick-add-phase-11" README.md` = 1 |
| `src/server/scripts/parse-once.ts` | `src/server/lib/nl-parser.ts` | `import { parseDeadline }` | WIRED | Line 9 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `CommandPaletteShell.tsx` | `parseMutation` result | `POST /api/deadlines/parse` via `parseDeadline()` in api.ts | Yes — real HTTP call to Anthropic (requires API key) | FLOWING (conditional on ANTHROPIC_API_KEY; 503 graceful fallback when absent) |
| `App.tsx` | `nlSource` | `onParsed` callback from CommandPaletteShell | Yes — set from real parse result | FLOWING |
| `App.tsx` | `prefillValues` | `useMemo([nlSource, duplicateSource])` | Yes — derives from nlSource when set | FLOWING |
| `DeadlineForm.tsx` | `prefillValues` prop | Passed from App.tsx | Yes — reuses POLISH-04 pipeline unchanged | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| nl-parser.ts: 12 unit tests pass | `npx vitest run src/server/lib/nl-parser.test.ts` | 12/12 PASS | PASS |
| deadlines.parse.test.ts: 12 route tests pass | `npx vitest run src/server/routes/deadlines.parse.test.ts` | 12/12 PASS | PASS |
| CommandPaletteShell.test.tsx: 13 tests pass | `npx vitest run src/client/components/help/CommandPaletteShell.test.tsx` | 13/13 PASS | PASS |
| docs-exist.test.ts: all Phase 11 anchors resolve | `npx vitest run tests/docs-exist.test.ts` | 82/82 PASS | PASS |
| Full test suite: 613 tests pass | `npm test` | 613 passed, 1 skipped, 0 failed (68 files) | PASS |
| SAFE-03: no `new Date(string)` in nl-parser | `grep "new Date(" src/server/lib/nl-parser.ts` | Only `// YYYY-MM-DD, from toISODateString(new Date())` comment (no string arg) | PASS |
| SAFE-03: no `new Date(parsed*)` in route | `grep "new Date(parsed" src/server/routes/deadlines.ts` | 0 matches | PASS |
| API key not in client bundle | `grep -r ANTHROPIC_API_KEY src/client/` (non-test) | 0 matches in production client code | PASS |
| shouldFilter={false} present | `grep -c "shouldFilter={false}" CommandPaletteShell.tsx` | 1 | PASS |
| tool_choice forcing | `grep -c "tool_choice" nl-parser.ts` | 2 | PASS |
| strict:true on tool | `grep -c "strict.*true" nl-parser.ts` | 2 | PASS |
| maxRetries:0 | `grep -c "maxRetries" nl-parser.ts` | 2 | PASS |
| git commits all exist | `git log --oneline \| grep <hashes>` | All 9 commits (819ef0f–5897d79) present | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| NL-01 | 11-03 | Cmd/Ctrl+K accepts free-text; fires parse on Enter | SATISFIED | `CommandPaletteShell.tsx` Enter handler; `App.tsx` `commandKOpen` wired; `useKeyboardShortcuts` already opens on Cmd+K |
| NL-02 | 11-01, 11-02, 11-04 | POST /api/deadlines/parse returns structured { caseLabel, typeId, date, description } | SATISFIED | Route at `deadlines.ts` lines 102-193; Zod body validation; type resolution; 12 route tests pass |
| NL-03 | 11-03 | Parsed output pre-fills form; user must confirm before save | SATISFIED | `nlSource` → `prefillValues` → `DeadlineForm` prefill; no code path from `parseMutation.onSuccess` to `form.handleSubmit`; amber "Review & save" banner |
| NL-04 | 11-04 | Parser model choice documented in PROJECT.md Key Decisions | SATISFIED | `PROJECT.md` line 87: verbatim locked row present; Context exception bullet at line 62 |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| None found | — | — | — | — |

Anti-pattern scan: no TBD/FIXME/XXX unreferenced markers found in Phase 11 files. No `return null` / stub patterns in production code. No hardcoded empty arrays/objects in rendering paths. No `new Date(string)` violations (SAFE-03 preserved).

### Human Verification Required

The three success criteria are structurally verified in code; the real Anthropic API call and browser rendering require a smoke test.

#### 1. Live NL Parse — Cmd+K with API Key Set

**Test:** Set `ANTHROPIC_API_KEY=<real key>` in `.env.local`, run `npm run dev`, press Cmd+K, type "Smith deposition June 15", press Enter.
**Expected:** Palette shows "Parsing…" spinner (~1-2 seconds), then closes; DeadlineForm opens with caseLabel, date around 2026-06-15, type=Deposition prefilled; amber "Review & save" banner is visible above the form.
**Why human:** Requires a live Anthropic API key and browser rendering; Cmd+K keyboard event dispatch cannot be tested without a running browser.

#### 2. Graceful 503 — Parser Unconfigured Path

**Test:** With `ANTHROPIC_API_KEY` absent from `.env.local` (or commented out), run `npm run dev`, press Cmd+K, type anything, press Enter.
**Expected:** Palette stays open (no close); inline error "NL parser disabled — see docs/DEPLOYMENT.md#nl-quick-add-phase-11" visible.
**Why human:** Requires live server with env unset; inline error display is a DOM/visual state.

#### 3. NL-03 No-Auto-Save Verification

**Test:** After a successful NL parse (test 1 above), observe the DeadlineForm — click Cancel instead of Save.
**Expected:** Amber banner disappears; form resets; no deadline was created in the database.
**Why human:** Structural enforcement is code-verified, but the UX confirmation that no premature save occurred requires behavioral observation.

#### 4. parse:once CLI Smoke Test

**Test:** With API key set in `.env.local`: `npm run parse:once -- "Jones hearing July 4"`.
**Expected:** JSON output printed: `{ caseLabel, typeName, typeId, date, description }` with date ≈ 2026-07-04.
**Why human:** Requires live Anthropic API; network call.

### Gaps Summary

No automated gaps found. All must-have truths are VERIFIED in the codebase. Human verification items are standard for a phase that requires a live third-party API call (Anthropic) and browser interaction; these cannot be eliminated.

---

_Verified: 2026-05-25T01:05:54Z_
_Verifier: Claude (gsd-verifier)_

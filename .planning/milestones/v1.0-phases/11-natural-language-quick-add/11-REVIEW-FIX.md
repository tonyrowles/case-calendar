---
phase: 11-natural-language-quick-add
fixed_at: 2026-05-24T18:17:00Z
review_path: .planning/phases/11-natural-language-quick-add/11-REVIEW.md
iteration: 1
findings_in_scope: 4
fixed: 4
skipped: 0
status: all_fixed
---

# Phase 11: Code Review Fix Report

**Fixed at:** 2026-05-24T18:17:00Z
**Source review:** .planning/phases/11-natural-language-quick-add/11-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 4 (CR-01, WR-01, WR-02, WR-03)
- Fixed: 4
- Skipped: 0

## Fixed Issues

### CR-01: `AnthropicCreateFn` type is wrong — `npm run build:server` fails with two TS errors

**Files modified:** `src/server/lib/nl-parser.ts`
**Commit:** fc1a131
**Applied fix:**
- Added `options?: { timeout?: number }` as second parameter to the `AnthropicCreateFn` type alias (resolves TS2554 — the two-arg `callFn` call at line 159 was rejected because the type only allowed one argument).
- Changed `buildRealImpl` return closure from `(params) => client.messages.create(params, { timeout: 10_000 })` to `(params, options) => client.messages.create(params, options) as Promise<Anthropic.Message>` (resolves TS2322 — the SDK returns `APIPromise<Message | Stream<...>>` union; the cast narrows to `Promise<Anthropic.Message>` since streaming is never requested for tool-use calls).
- Verified: re-running `tsc -p tsconfig.server.json --noEmit` no longer shows either nl-parser error. Only pre-existing `spawn-apply.ts` errors remain.

---

### WR-01: `onDuplicate` does not clear `nlSource` — mutual exclusion is incomplete

**Files modified:** `src/client/App.tsx`
**Commit:** 3a98d60
**Applied fix:**
- Added `setNlSource(null)` before `setDuplicateSource(source)` in the `onDuplicate` callback.
- This mirrors the `onParsed` handler which already calls `setDuplicateSource(null)` before setting `nlSource`, completing the mutual-exclusion pattern described in RESEARCH.md Pitfall 6.
- Without this fix, clicking Duplicate while an NL parse result was active would keep the amber "Review & save" banner and NL form values instead of showing the duplicate source.

---

### WR-02: In-flight mutation not cancelled when palette closes — "ghost parse" can open form unexpectedly

**Files modified:** `src/client/components/help/CommandPaletteShell.tsx`
**Commit:** 4b19c5b
**Applied fix:**
- Moved `useMutation` declaration above the `useEffect` (so `parseMutation` is in scope when the close effect runs).
- Added `parseMutation.reset()` to the `!props.open` branch of the close effect.
- Added an `eslint-disable-next-line react-hooks/exhaustive-deps` comment (standard pattern — including `parseMutation` in deps would cause infinite re-registration of the effect since TanStack Query returns a new object reference each render).
- Added explanatory comment clarifying that `reset()` stops the TanStack state machine (prevents `onSuccess` from firing after close) but does not abort the underlying HTTP request.
- All 13 existing tests pass after the restructure.

---

### WR-03: DEPLOYMENT.md contains internally inconsistent cost estimates (~3x discrepancy)

**Files modified:** `docs/DEPLOYMENT.md`, `.env.example`
**Commit:** ac639a1
**Applied fix:**
- Updated `docs/DEPLOYMENT.md` line 585 (Cost Tracking section) from "Expect ~$0.001 per 100 parses" to "Expect ~$0.00035 per 100 parses (≈ $0.35 per 100,000 parses)" — now matches the Overview section figure.
- Updated `.env.example` line 20 from "Cost: ~$0.001 per 100 parses" to "Cost: ~$0.00035 per 100 parses" — now consistent with both the Overview section and RESEARCH.md's token-count estimate.

---

## Skipped Issues

None — all findings were fixed.

---

## Final Verification

**Tests:** 613 passed, 1 skipped (614 total) — all green.

**Server build (`tsc -p tsconfig.server.json --noEmit`):** Both Phase 11 errors resolved.
- `nl-parser.ts(121,22): TS2322` — FIXED (cast resolves Stream union)
- `nl-parser.ts(159,7): TS2554` — FIXED (options param added to type)
- Remaining errors in `spawn-apply.ts` are pre-existing (not introduced by Phase 11).

---

_Fixed: 2026-05-24T18:17:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

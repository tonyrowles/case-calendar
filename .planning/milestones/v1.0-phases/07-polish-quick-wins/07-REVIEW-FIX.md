---
phase: 07-polish-quick-wins
fixed_at: 2026-05-23T23:24:00Z
review_path: .planning/phases/07-polish-quick-wins/07-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 4
skipped: 1
status: partial
---

# Phase 7: Code Review Fix Report

**Fixed at:** 2026-05-23T23:24:00Z
**Source review:** .planning/phases/07-polish-quick-wins/07-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (CR-01, CR-02, WR-01, WR-02, WR-03 — note: REVIEW.md has 2 Warnings, not 3; see note)
- Fixed: 4 (CR-01, CR-02, WR-01, WR-02)
- Skipped: 1 (WR-03 does not exist — REVIEW.md has only WR-01 and WR-02 Warnings)

**Test results after all fixes:** 452 passed, 1 skipped, 1 pre-existing failure (`tz.test.ts` requires `TZ=America/Los_Angeles` env var set by npm scripts but not by bare `npx vitest run`). Zero new failures introduced.

---

## Fixed Issues

### CR-01: Test 10 is a false pass — the 50-typeId cap is never exercised

**Files modified:** `src/server/routes/deadlines.ics.test.ts`
**Commit:** `aa93586`
**Applied fix:** Replaced the date seed `2026-06-${i}` (days 32–51 are invalid) with a fixed valid date `2026-06-15` for all 51 deadlines. Changed assertion from `toBeLessThanOrEqual(50)` to `toBe(200)` status check plus `toBe(50)` exact count. The `.slice(0, 50)` cap in the handler is now genuinely exercised: 51 deadlines exist with distinct typeIds, 51 typeIds are passed in the CSV, and exactly 50 VEVENTs appear in the 200 response.

---

### CR-02: `prefillValues` inline object causes `useEffect` to fire on every App render, stealing focus

**Files modified:** `src/client/App.tsx`
**Commit:** `69387ad`
**Applied fix:** Extracted the inline `prefillValues` object from the JSX `<DeadlineForm>` prop into a `useMemo(() => ..., [duplicateSource])` call positioned before `formSlot`. The `useMemo` is already imported on line 1 of App.tsx. The `prefillValues` variable is then passed as `prefillValues={prefillValues}`. Now the object reference only changes when `duplicateSource` itself changes, so `DeadlineForm`'s `useEffect([prefillValues])` does not re-fire (and `setFocus('caseLabel')` does not steal focus) on unrelated App re-renders (TanStack Query cache updates, filter changes, etc.).

---

### WR-01: `SubscribeIcalItem` failure-fallback URL renders inside the flex row, not below it

**Files modified:** `src/client/components/settings/SubscribeIcalItem.tsx`
**Commit:** `46d89df`
**Applied fix:** Changed the outer container from `flex items-center gap-3` to `flex flex-col gap-1`, and wrapped the icon/description/button/sr-only span in an inner `flex items-center gap-3` div. The failure fallback `<p>` is now a sibling of that inner row (not a child), rendering below it. Added `pl-7` to align the URL text under the description text, past the icon column. The `mt-1` margin that was previously a no-op in a flex row is removed.

---

### WR-02: `onNewDeadline` handler does not clear `duplicateSource`, leaving stale prefill in the form

**Files modified:** `src/client/App.tsx`
**Commit:** `3d0c968`
**Applied fix:** Added `setDuplicateSource(null)` to the `onNewDeadline` callback, matching the clearing already done in `onCancel` and `onSuccess`. Pressing `n` now always opens a blank new-deadline form even when a duplicate prefill was previously active.

---

## Skipped Issues

REVIEW.md declares `findings: { warning: 3 }` in frontmatter but only contains two Warning sections (WR-01 and WR-02). There is no WR-03. The frontmatter count appears to be a documentation error. All in-scope findings actually present in the document have been fixed.

Info findings (IN-01, IN-02) are excluded per fix_scope = critical_warning.

---

_Fixed: 2026-05-23T23:24:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

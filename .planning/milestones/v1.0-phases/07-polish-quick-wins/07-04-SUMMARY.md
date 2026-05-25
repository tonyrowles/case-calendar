# 07-04 — Quick-Duplicate Action (POLISH-04) — SUMMARY

**Status:** complete
**Wave:** 3
**Requirements:** POLISH-04
**Tasks:** 2/2

## What Shipped

The lawyer can now duplicate an existing deadline from either calendar view (EventPopover button) or list view (DeadlineRow hover-reveal icon button). The new-deadline form opens prefilled with all four source fields (date, caseLabel, typeId, description) — ready to save or adjust. Submitting fires `POST /api/deadlines` (createMutation), producing a NEW deadline with a NEW id; the source row is unaffected.

## Files Created

- `src/client/components/DeadlineForm.prefill.test.tsx` — 6 tests covering prefillValues semantics, deadline-wins conflict resolution (Pitfall 6), and POST-not-PATCH proof
- `src/client/components/calendar/EventPopover.test.tsx` — 2 tests covering Duplicate button conditional rendering + onDuplicate(id) call

## Files Modified

- `src/client/components/DeadlineForm.tsx` — new `prefillValues?: Partial<DeadlineCreate>` prop; effect mirrors existing `selectedDate` pattern, guarded by `!isEdit` so `deadline` (edit mode) wins on conflict
- `src/client/components/calendar/EventPopover.tsx` — `id: number` added to `EventPopoverEvent`; optional `onDuplicate?: (id: number) => void` prop; "Duplicate Deadline" button (lucide `Copy` icon, shadcn `Button variant="outline" size="sm"`, aria-label "Duplicate this deadline")
- `src/client/components/calendar/CalendarView.tsx` — `onDuplicate?` prop in `CalendarViewProps`; `id: Number(arg.event.id)` propagated into `selectedEvent` from eventClick; closure passed to EventPopover that calls onDuplicate AND `setPopoverOpen(false)`
- `src/client/components/list/DeadlineRow.tsx` — `onDuplicate?` prop; new hover-reveal icon button (`opacity-0 group-hover:opacity-100 focus-visible:opacity-100`) placed before Delete, hidden during delete-confirm flow; **Pitfall 7 fix**: `focus-visible:opacity-100` added to the existing Delete button so both are keyboard-reachable
- `src/client/components/list/DeadlineRow.test.tsx` — 4 new POLISH-04 cases including the Delete focus-visible regression guard
- `src/client/components/list/ListView.tsx` + `BucketSection.tsx` — `onDuplicate?` prop threaded down to `DeadlineRow` (mirrors existing `onDelete` pattern)
- `src/client/App.tsx` — `duplicateSource: Deadline | null` state; `onDuplicate(id)` callback looks up source from `deadlinesQuery.data`; passes `prefillValues={duplicateSource && {...}}` to `DeadlineForm`; clears `duplicateSource` on cancel/success

## Commits

- `cca58f3` test(07-04): add failing tests for DeadlineForm prefillValues prop (RED — Task 1)
- `c2bf670` feat(07-04): add prefillValues prop + effect to DeadlineForm (GREEN — Task 1)
- `d10e3a8` merge(07-04): partial — Task 1 (DeadlineForm prefillValues prop + tests)
- `b6540d8` feat(07-04): EventPopover + DeadlineRow Duplicate buttons + App.tsx wiring (Task 2)

## Test Results

**453 tests passing** (1 skipped) — full suite green after both tasks merged.

New tests:
- DeadlineForm.prefill.test.tsx: 6 cases — prefill populates all four fields, submit fires POST not PATCH, cancel clears state, deadline-wins conflict, idempotency, edit-mode no-op
- EventPopover.test.tsx: 2 cases — button hidden without onDuplicate, click calls onDuplicate(id)
- DeadlineRow.test.tsx: 4 new POLISH-04 cases — button DOM presence + hover-reveal classes, click calls onDuplicate(id) + stops propagation, button absent without onDuplicate prop, Delete focus-visible regression guard

## Constraints Honored

- **Pitfall 6:** `prefillValues` effect guarded by `!isEdit` — when both `deadline` and `prefillValues` are passed, `deadline` wins. Test 4 in DeadlineForm.prefill.test.tsx verifies this.
- **Pitfall 7:** Both Delete and new Duplicate buttons have `focus-visible:opacity-100` so keyboard users can reach them via Tab. Test DR-DUP-4 guards against regression.
- **SAFE-03:** No `new Date(str)` calls; dates passed verbatim as ISO strings (deadline.date) into prefillValues.
- **POST not PATCH:** prefillValues never sets `id` on the form; createMutation fires on submit. Test 2 in DeadlineForm.prefill.test.tsx asserts the network call.
- **UI-SPEC locked tokens:** `Copy` lucide icon at `h-3.5 w-3.5`; "Duplicate Deadline" verb+noun label per Dimension 1 fix; shadcn `Button variant="outline" size="sm"` for popover, raw `<button>` mirroring Delete pattern for the list row.

## Recovery Note

The original executor agent (`a532c35784cdab832`) stalled mid-Task 2 after completing Task 1 (DeadlineForm.tsx + prefill.test.tsx) with two commits. The orchestrator:
1. Merged the worktree's completed Task 1 commits into master (`d10e3a8`)
2. Recovered the WIP `EventPopover.test.tsx` from the stalled worktree
3. Completed Task 2 inline (EventPopover + CalendarView + DeadlineRow + ListView + BucketSection + App.tsx) and committed atomically (`b6540d8`)
4. Verified the full suite passes before writing this summary

No work lost; the recovery preserved the TDD RED/GREEN split for Task 1.

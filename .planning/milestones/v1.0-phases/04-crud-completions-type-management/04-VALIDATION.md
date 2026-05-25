---
phase: 4
slug: crud-completions-type-management
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-23
---

# Phase 4 — Validation Strategy

## Test Infrastructure

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 |
| Quick run | `npm test` |
| Full suite | `cross-env TZ=America/Los_Angeles npm test` |
| Per-worker test DB | `data/deadlines-test-${VITEST_POOL_ID}.db` (Phase 3 fix) |
| Estimated runtime | ~30–40 seconds |

## Sampling Rate

- After every task commit: `npm test`
- Per wave merge: full suite
- Phase gate: green

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test File | Type | Status |
|---------|------|------|-------------|-----------|------|--------|
| 04-01-01 | 01 | 0 | (infrastructure) | `npx shadcn add switch` | install | ⬜ |
| 04-01-02 | 01 | 0 | CRUD-03..07, TYPE-01..06 | 12 W0 stubs (see Wave 0 list) | unit/route | ⬜ |
| 04-02-01 | 02 | 1 | CRUD-03 | src/server/routes/deadlines.patch.test.ts | route | ⬜ |
| 04-02-02 | 02 | 1 | CRUD-04 | src/server/routes/deadlines.delete.test.ts | route | ⬜ |
| 04-02-03 | 02 | 1 | TYPE-01..05 | src/server/routes/deadline-types.test.ts | route |  ⬜ |
| 04-02-04 | 02 | 1 | TYPE-06 | tests/type-color-source.test.ts | grep | ⬜ |
| 04-03-01 | 03 | 2 | CRUD-03/04 | src/client/components/DeadlineForm.edit.test.tsx + DeadlineRow.delete.test.tsx | unit | ⬜ |
| 04-03-02 | 03 | 2 | CRUD-05/06/07 | DeadlineRow.checkbox.test.tsx + FilterBar.showCompleted.test.tsx + filters.test.ts (showCompleted) | unit | ⬜ |
| 04-03-03 | 03 | 2 | TYPE-01/02/03/04 | settings.test.tsx + ColorSwatchPicker.test.tsx + AddTypeRow.test.tsx | unit | ⬜ |
| 04-04-01 | 04 | 3 | Integration | src/client/App.crud.test.tsx | integration | ⬜ |
| 04-04-02 | 04 | 3 | regression | Phase 1+2+3 tests | regression | ⬜ |

## Wave 0 Requirements

- [ ] `tests/type-color-source.test.ts` — TYPE-06 grep stub
- [ ] `src/server/routes/deadlines.patch.test.ts` — CRUD-03 PATCH happy/error paths
- [ ] `src/server/routes/deadlines.delete.test.ts` — CRUD-04 DELETE happy/404/500
- [ ] `src/server/routes/deadline-types.test.ts` — POST/PATCH/DELETE incl. 409 in-use + 409 protected
- [ ] `src/client/components/DeadlineForm.edit.test.tsx` — dual-mode form prefill + PATCH submit
- [ ] `src/client/components/list/DeadlineRow.delete.test.tsx` — 2-step inline confirm
- [ ] `src/client/components/list/DeadlineRow.checkbox.test.tsx` — mark/unmark complete
- [ ] `src/client/components/filters/FilterBar.showCompleted.test.tsx` — Switch wires to URL
- [ ] `src/shared/lib/filters.showCompleted.test.ts` — applyFilters honors showCompleted
- [ ] `src/client/routes/settings.test.tsx` — settings page render + types list
- [ ] `src/client/components/settings/AddTypeRow.test.tsx` — Add row submits POST
- [ ] `src/client/components/settings/ColorSwatchPicker.test.tsx` — Popover swatches; ALLOW_HEX list
- [ ] `src/client/App.crud.test.tsx` — integration: edit/delete/complete reflected in both calendar+list

## Nyquist Compliance

| Check | Pass? |
|-------|-------|
| Every requirement (CRUD-03..07, TYPE-01..06) has a row | ✅ |
| Every row has an automated command | ✅ |
| Wave 0 stubs precede Wave 1+ live tests | ✅ |
| Security threats have referenced tests | ✅ (PATCH partial-strict, DELETE 404, type_in_use, type_protected, TYPE-06 grep) |

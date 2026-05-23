---
phase: 05-ultrawide-layout-keyboard
fixed_at: 2026-05-23T13:36:30Z
review_path: .planning/phases/05-ultrawide-layout-keyboard/05-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
---

# Phase 5: Code Review Fix Report

**Fixed at:** 2026-05-23T13:36:30Z
**Source review:** .planning/phases/05-ultrawide-layout-keyboard/05-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 6 (2 Critical + 4 Warning; Info excluded per fix_scope=critical_warning)
- Fixed: 6
- Skipped: 0

## Fixed Issues

### CR-01: selectedDeadlineId/Index desync causes DeadlineForm to show wrong deadline

**Files modified:** `src/client/App.tsx`, `src/client/App.filters.test.tsx`
**Commit:** 77683f6
**Applied fix:** In the synchronization effect (lines 73-86), the `else if (filteredDeadlines.length > 0)` branch that previously set `selectedDeadlineIndex` to 0 (while leaving `selectedDeadlineId` stale) was replaced with a single else clause that clears both `selectedDeadlineIndex` and `selectedDeadlineId` to null. Now when a filter removes the currently selected deadline, the form correctly returns to create mode. Added regression test `CR-01: when a filter removes the selected deadline from view, form returns to create mode` in `App.filters.test.tsx`.

---

### CR-02: Panel layout sizes are silently not persisted (react-resizable-panels v2 API misuse)

**Files modified:** `src/client/components/layout/PaneLayout.tsx`, `src/client/components/layout/PaneLayout.test.tsx`
**Commit:** 41d023c
**Applied fix:** Added `import { useDefaultLayout } from 'react-resizable-panels'` to `PaneLayout.tsx`. Called `useDefaultLayout({ id: 'cc-pane-sizes' })` and `useDefaultLayout({ id: 'cc-pane-sizes-two' })` unconditionally (rules of hooks) and threaded `defaultLayout` and `onLayoutChanged` through to each `ResizablePanelGroup`. The v2 hook reads saved layout from localStorage on mount and writes on change, so panel sizes now persist across page loads. Added regression test `CR-02: layout persistence — useDefaultLayout writes layout to localStorage and reads it back on remount`.

**Note:** `useDefaultLayout` is exported by react-resizable-panels v4.11.2 (the installed version). The alternative manual localStorage implementation described in the review was not needed.

---

### WR-01: KBD-08 typing guard misses Radix Select/Combobox item focus states

**Files modified:** `src/client/hooks/useKeyboardShortcuts.ts`, `src/client/hooks/useKeyboardShortcuts.test.ts`
**Commit:** 0470dce
**Applied fix:** Added `TYPING_ROLES` set covering `'option'`, `'listbox'`, `'combobox'`, `'menu'`, `'menuitem'`, `'menuitemcheckbox'`. Extended the `isTyping` check to read `target.getAttribute('role')` and test it against `TYPING_ROLES`. Added a `typeof target?.getAttribute === 'function'` guard to handle non-Element event targets safely (e.g., when `keydown` fires on `window` directly in tests). Added 7 parameterized tests in a `WR-01: TYPING_ROLES guard` describe block covering all 6 roles plus the Cmd+K exception.

---

### WR-02: Inline handlers object causes keydown listener churn on every App render

**Files modified:** `src/client/hooks/useKeyboardShortcuts.ts`
**Commit:** f367445
**Applied fix:** Added `useRef` import. Added `const handlersRef = useRef(handlers)` and a bare `useEffect(() => { handlersRef.current = handlers })` (no deps — runs after every render to keep the ref current). Changed the main `useEffect` deps from `[handlers]` to `[]` (runs once on mount, cleanup on unmount). All handler calls inside the listener now use `handlersRef.current.*` instead of closed-over `handlers.*`. All existing 21 tests continue to pass.

---

### WR-03: useBreakpoint — window.innerWidth access in lazy useState initializer is not SSR-safe

**Files modified:** `src/client/hooks/useBreakpoint.ts`
**Commit:** 7506693
**Applied fix:** Wrapped the `useState` lazy initializer with `typeof window !== 'undefined' ? computeTier(window.innerWidth) : 'one'`. Falls back to `'one'` (narrowest tier) when `window` is undefined; the `matchMedia` effect corrects the value after hydration. All 7 existing tests pass.

---

### WR-04: `direction` prop is not mapped to `orientation` for v2 Group — leaks to DOM

**Files modified:** `src/client/components/ui/resizable.tsx`
**Commit:** 6553700
**Applied fix:** Destructured `direction` explicitly from the `ResizablePanelGroup` props (alongside `className` and `autoSaveId`) so it is no longer in `...props`. Removed the `props.direction` reference in the `cn()` call. Added `orientation={direction ?? "horizontal"}` as an explicit prop on `ResizablePrimitive.Group`. This maps the consumer-facing `direction` API to the correct v2 Group prop name and prevents the unknown DOM attribute console warning. All 8 PaneLayout tests pass.

---

## Skipped Issues

None — all 6 in-scope findings were successfully fixed.

---

_Fixed: 2026-05-23T13:36:30Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

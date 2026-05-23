---
phase: 05-ultrawide-layout-keyboard
reviewed: 2026-05-23T00:00:00Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - src/client/App.tsx
  - src/client/components/layout/PaneLayout.tsx
  - src/client/components/help/ShortcutsDialog.tsx
  - src/client/components/help/CommandPaletteShell.tsx
  - src/client/components/calendar/CalendarView.tsx
  - src/client/components/list/DeadlineRow.tsx
  - src/client/components/list/ListView.tsx
  - src/client/hooks/useBreakpoint.ts
  - src/client/hooks/useKeyboardShortcuts.ts
  - src/client/components/ui/resizable.tsx
findings:
  critical: 2
  warning: 4
  info: 3
  total: 9
status: issues_found
---

# Phase 5: Code Review Report

**Reviewed:** 2026-05-23
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

Phase 5 introduces three-pane responsive layout via react-resizable-panels v2, a keyboard shortcuts hook, a help overlay dialog, and an empty Cmd+K shell. The code is generally well-structured. Two critical defects are present: panel layout sizes are silently not persisted (the v2 API requires `useDefaultLayout` hook which is never called), and a state desynchronization bug causes `DeadlineForm` to load an unintended deadline into edit mode when the active filter removes the currently selected item.

The keyboard typing guard (KBD-08) has a real but bounded gap: Radix Select/Combobox item `<div role="option">` elements are not covered, so shortcuts fire while dropdown menus are navigated. The handler object instability issue causes avoidable listener churn on every render. `useBreakpoint` has an SSR-unsafe `window.innerWidth` call in its lazy initializer.

---

## Critical Issues

### CR-01: selectedDeadlineId/Index desync causes DeadlineForm to show wrong deadline

**File:** `src/client/App.tsx:73-86`

**Issue:** When `filteredDeadlines` changes and the currently selected deadline id is no longer present (e.g., the user applies a filter that hides the selected row), the synchronization effect resets `selectedDeadlineIndex` to `0` but does **not** clear `selectedDeadlineId`. The `selectedDeadline` memo resolves by index (line 91), so `filteredDeadlines[0]` is placed into `DeadlineForm` as the "selected" deadline — an item the user never chose. Concretely: user selects deadline id=5, applies a filter that hides id=5; the form now loads filteredDeadlines[0] into edit mode silently.

```ts
// App.tsx lines 73-86 — current code (buggy):
useEffect(() => {
  if (selectedDeadlineId === null) {
    setSelectedDeadlineIndex(null)
    return
  }
  const newIdx = filteredDeadlines.findIndex(d => d.id === selectedDeadlineId)
  if (newIdx !== -1) {
    setSelectedDeadlineIndex(newIdx)
  } else if (filteredDeadlines.length > 0) {
    setSelectedDeadlineIndex(0)   // ← sets index but leaves selectedDeadlineId = stale old id
  } else {
    setSelectedDeadlineIndex(null)
  }
}, [filteredDeadlines, selectedDeadlineId])

// Fix: clear BOTH pieces of state when the id is no longer in the filtered list.
} else if (filteredDeadlines.length > 0) {
  // Selected item filtered out — clear selection entirely rather than
  // silently moving the edit form to an unrelated deadline.
  setSelectedDeadlineIndex(null)
  setSelectedDeadlineId(null)
} else {
  setSelectedDeadlineIndex(null)
  setSelectedDeadlineId(null)
}
```

---

### CR-02: Panel layout sizes are silently not persisted (react-resizable-panels v2 API misuse)

**File:** `src/client/components/ui/resizable.tsx:15-25`

**Issue:** The wrapper comment claims "`v2 uses \`id\` prop for storage identification (via useDefaultLayout)`", and passes `autoSaveId` as the `id` prop to `ResizablePrimitive.Group`. In v2, the `id` prop on `Group` sets the `data-group` DOM attribute and is used as the key argument to `useDefaultLayout` — but it does **not** trigger any localStorage read/write on its own. Layout persistence in v2 requires wiring the `useDefaultLayout` hook with its `onLayoutChanged` callback. Because `useDefaultLayout` is never called, every page load resets all panels to their `defaultSize` values. Users cannot save their preferred panel widths.

```tsx
// Fix: call useDefaultLayout in PaneLayout (or in ResizablePanelGroup wrapper)
// and thread its return values through:

// In PaneLayout.tsx (three-pane path):
import { useDefaultLayout } from 'react-resizable-panels'

const { defaultLayout, onLayoutChanged } = useDefaultLayout({ id: 'cc-pane-sizes' })

<ResizablePanelGroup
  direction="horizontal"
  autoSaveId="cc-pane-sizes"
  defaultLayout={defaultLayout}
  onLayoutChanged={onLayoutChanged}
>
```

Alternatively, keep the wrapper simpler and expose `defaultLayout` + `onLayoutChanged` as passthrough props that PaneLayout supplies.

---

## Warnings

### WR-01: KBD-08 typing guard misses Radix Select/Combobox item focus states

**File:** `src/client/hooks/useKeyboardShortcuts.ts:14,28-35`

**Issue:** `TYPING_TAGS` covers `INPUT`, `TEXTAREA`, `SELECT`, and `contentEditable`. It does not cover Radix UI interactive elements: `<div role="option">` (Radix Select items, cmdk CommandItem), `<button role="combobox">` (Popover triggers), or the Radix Select's portal `<div>`. When `DateRangeSelect` is open and a `SelectItem` has focus, pressing `t` fires both Radix's type-ahead search **and** `onJumpToday`. When `CaseCombobox` is open and a `CommandItem` `<div>` has focus, pressing `n` fires `onNewDeadline`, closing the form and resetting the selection mid-filter interaction.

```ts
// Fix: broaden the guard to cover Radix interactive element roles.
// Add this check to the isTyping block:

const TYPING_ROLES = new Set(['option', 'listbox', 'combobox', 'menu', 'menuitem', 'treeitem'])

const isTyping =
  target != null &&
  (TYPING_TAGS.has(target.tagName) ||
    target.isContentEditable === true ||
    target.contentEditable === 'true' ||
    (target.getAttribute('role') != null &&
      TYPING_ROLES.has(target.getAttribute('role')!)))
```

Note: `combobox` in this context refers to the trigger button, and `option` covers individual list items. `listbox` covers the open dropdown container if it receives focus.

---

### WR-02: Inline handlers object causes keydown listener churn on every App render

**File:** `src/client/App.tsx:176-185` and `src/client/hooks/useKeyboardShortcuts.ts:74`

**Issue:** `useKeyboardShortcuts` is called with an inline object literal `{ onNewDeadline, onEditSelected, ... }`. Every `App` re-render (triggered by any state change — selection, query data, filter changes) creates a new object reference. The `useEffect` dep `[handlers]` sees a changed reference each time, removes the old `keydown` listener, and adds a new one. Between removal and re-addition within React's synchronous commit phase no keystrokes are dropped in practice, but this is unnecessary churn and a brittle pattern.

```ts
// Fix in useKeyboardShortcuts.ts: use a ref to hold handlers
// so the effect runs only once:

export function useKeyboardShortcuts(handlers: ShortcutHandlers): void {
  const handlersRef = useRef(handlers)
  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        handlersRef.current.onOpenCommandK()
        return
      }
      // ... rest of handler using handlersRef.current.*
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, []) // stable — no dep on handlers identity
}
```

---

### WR-03: useBreakpoint — window.innerWidth access in lazy useState initializer is not SSR-safe

**File:** `src/client/hooks/useBreakpoint.ts:12`

**Issue:** The `useEffect` body correctly guards `matchMedia` with `typeof window.matchMedia !== 'function'` (line 16). However, the `useState` lazy initializer on line 12 calls `window.innerWidth` unconditionally. In any environment where `window` is not defined (SSR, Node.js rendering, or future server-component use), this throws `ReferenceError: window is not defined`. Vitest with jsdom happens to define `window.innerWidth = 1024`, masking this in tests.

```ts
// Fix: add a typeof guard in the lazy initializer:
const [tier, setTier] = useState<Tier>(() =>
  typeof window !== 'undefined' ? computeTier(window.innerWidth) : 'one'
)
```

---

### WR-04: `direction` prop is not mapped to `orientation` for v2 Group — leaks to DOM

**File:** `src/client/components/ui/resizable.tsx:7-28`

**Issue:** `ResizablePanelGroup` destructures `className` and `autoSaveId` from props but leaves `direction` in `...props`, which is then spread to `ResizablePrimitive.Group`. The v2 `Group` component accepts `orientation` (not `direction`). Because `direction` is not a valid HTML attribute on `<div>`, React will emit a console warning in development: `"Unknown prop 'direction' on <div> tag."` More critically, if a future caller passes `direction="vertical"`, the library will use its default orientation (`"horizontal"`) silently — vertical layout would not work.

```tsx
// Fix: extract `direction` from props and map it to `orientation`:
const ResizablePanelGroup = ({
  className,
  autoSaveId,
  direction,          // ← extract so it doesn't bleed to DOM
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  direction?: "horizontal" | "vertical"
  autoSaveId?: string
}) => (
  <ResizablePrimitive.Group
    className={cn("flex h-full w-full", direction === "vertical" ? "flex-col" : "", className)}
    id={autoSaveId}
    orientation={direction ?? "horizontal"}   // ← map to correct v2 prop name
    {...(props as React.ComponentProps<typeof ResizablePrimitive.Group>)}
  />
)
```

---

## Info

### IN-01: `onEditSelected` (KBD-02) is a documented no-op — silently does nothing when nothing is selected

**File:** `src/client/App.tsx:121-123`

**Issue:** The callback for the `e` shortcut is intentionally empty (`// no-op when nothing selected`). When nothing is selected and the user presses `e`, the shortcut fires, `preventDefault` suppresses the character, but no visible feedback is given. The ShortcutsDialog also lists `e` as "Edit selected" without any caveat. This may confuse users who press `e` expecting a response.

**Fix:** Either remove `e` from the shortcuts table (and the `case 'e'` branch) until Phase 7 implements scroll-into-view, or add a toast/flash when `e` is pressed with no selection. At minimum, document the limitation in `ShortcutsDialog`.

---

### IN-02: Shortcuts fire while ShortcutsDialog and CommandPaletteShell are open

**File:** `src/client/hooks/useKeyboardShortcuts.ts:38-70`

**Issue:** There is no guard for "is a modal dialog open." When `ShortcutsDialog` is open (user reading help), pressing `j`/`k` changes the deadline selection, pressing `n` resets the form, pressing `t` jumps the calendar. Radix Dialog traps visual focus inside the dialog but keyboard events from within the dialog propagate to the window listener. This produces invisible side effects while the user reads the shortcuts reference.

**Fix:** Accept `helpOpen` and `commandKOpen` as parameters (or a single `anyModalOpen` boolean) and return early from `onKey` when true:

```ts
export function useKeyboardShortcuts(
  handlers: ShortcutHandlers,
  options?: { disabled?: boolean }
): void {
  // ...
  if (options?.disabled) return
```

And in App.tsx: `useKeyboardShortcuts(handlers, { disabled: helpOpen || commandKOpen })`.

---

### IN-03: DeadlineRow keyboard-delete effect suppresses `advanceDelete` dependency via eslint-disable

**File:** `src/client/components/list/DeadlineRow.tsx:71`

**Issue:** The `useEffect` for `deleteTriggerSignal` calls `advanceDelete()` but omits it from the dependency array, suppressed by `// eslint-disable-next-line react-hooks/exhaustive-deps`. `advanceDelete` is a plain render-scope function that closes over `deleteStep`. While React re-runs the effect with the current closure when `deleteTriggerSignal?.nonce` changes (making this safe in the common case), the lint suppression hides a potential stale-closure in timing edge cases and will confuse future maintainers.

**Fix:** Refactor to use `setDeleteStep` functional updater form, which eliminates the need for `advanceDelete` to close over `deleteStep`:

```ts
useEffect(() => {
  if (!deleteTriggerSignal || deleteTriggerSignal.id !== deadline.id) return
  setDeleteStep(prev => {
    if (prev === 'idle') return 'confirm'
    if (prev === 'confirm') {
      // Side effect inside updater is not idiomatic; schedule via ref instead
    }
    return prev
  })
}, [deleteTriggerSignal?.nonce, deleteTriggerSignal?.id, deadline.id])
```

A cleaner approach is to move `advanceDelete` into a `useCallback` with `[deleteStep, onDelete, deadline.id]` deps and include it in the effect dep array.

---

_Reviewed: 2026-05-23_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

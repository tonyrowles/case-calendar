# Phase 5: Ultrawide Layout & Keyboard - Research

**Researched:** 2026-05-23
**Confidence:** HIGH
**Note:** Orchestrator-written; patterns from CLAUDE.md stack + verified shadcn docs.

## Phase Requirements Coverage

| Req | Pattern |
|-----|---------|
| VIEW-06 | ResizablePanelGroup with 3 panels at >=1920px |
| VIEW-07 | matchMedia-driven breakpoint switch; tests assert no overlap at 360/768/1280/1920/7680 widths via styled-component computed-width assertion |
| KBD-01..09 | Single window keydown listener; switch dispatcher; per-key handler |
| KBD-08 | Top-of-handler guard: skip if active element is INPUT/TEXTAREA/SELECT/[contenteditable] |

## Standard Stack

- `react-resizable-panels` v2 — CLAUDE.md confirms in recommended stack; install via `npm i react-resizable-panels`
- shadcn `resizable` component — `npx shadcn add resizable`
- shadcn `dialog` + `command` — already installed (Phase 3/4)
- No new test deps; vitest + @testing-library/react sufficient
- `window.matchMedia` is JSDOM-supported but the listener API may need polyfilling — test-setup.ts already handles ResizeObserver, scrollIntoView, hasPointerCapture; add matchMedia polyfill if needed

## Architecture Patterns

### Pattern 1 — useBreakpoint hook

```ts
import { useEffect, useState } from 'react'

export type Tier = 'one' | 'two' | 'three'

export function useBreakpoint(): Tier {
  const [tier, setTier] = useState<Tier>(() => computeTier(window.innerWidth))
  useEffect(() => {
    const mqTwo = window.matchMedia('(min-width: 1280px)')
    const mqThree = window.matchMedia('(min-width: 1920px)')
    const update = () => setTier(computeTier(window.innerWidth))
    mqTwo.addEventListener('change', update)
    mqThree.addEventListener('change', update)
    return () => {
      mqTwo.removeEventListener('change', update)
      mqThree.removeEventListener('change', update)
    }
  }, [])
  return tier
}
function computeTier(w: number): Tier {
  if (w >= 1920) return 'three'
  if (w >= 1280) return 'two'
  return 'one'
}
```

### Pattern 2 — useKeyboardShortcuts hook

```ts
interface ShortcutHandlers {
  onNewDeadline: () => void
  onEditSelected: () => void
  onDeleteSelected: () => void
  onJumpToday: () => void
  onMoveNext: () => void
  onMovePrev: () => void
  onOpenHelp: () => void
  onOpenCommandK: () => void
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // No-typing guard (KBD-08) — but Esc always fires for modal close
      const target = e.target as HTMLElement | null
      const isTyping =
        target != null &&
        (TYPING_TAGS.has(target.tagName) || target.isContentEditable)

      // Cmd+K / Ctrl+K — works even while typing (modal trigger)
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        handlers.onOpenCommandK()
        return
      }

      if (isTyping) return  // Block all other shortcuts when typing

      switch (e.key) {
        case 'n':
          e.preventDefault(); handlers.onNewDeadline(); break
        case 'e':
          e.preventDefault(); handlers.onEditSelected(); break
        case 'Delete':
          e.preventDefault(); handlers.onDeleteSelected(); break
        case 't':
          e.preventDefault(); handlers.onJumpToday(); break
        case 'j':
          e.preventDefault(); handlers.onMoveNext(); break
        case 'k':
          e.preventDefault(); handlers.onMovePrev(); break
        case '?':
          e.preventDefault(); handlers.onOpenHelp(); break
        // Esc is handled by Radix overlays directly; do not intercept here
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handlers])
}
```

### Pattern 3 — ResizablePanelGroup composition

```tsx
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable.js'

function ThreePane() {
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="cc-pane-sizes" className="h-full">
      <ResizablePanel defaultSize={40} minSize={20} maxSize={70}>
        <CalendarView ... />
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={35} minSize={20} maxSize={70}>
        <ListView ... />
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={25} minSize={20} maxSize={50} collapsible collapsedSize={0}>
        <FormPane ... />
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
```

`autoSaveId` writes `panel-group:cc-pane-sizes` to localStorage automatically.

### Pattern 4 — Help dialog

```tsx
<Dialog open={helpOpen} onOpenChange={setHelpOpen}>
  <DialogContent className="max-w-md">
    <DialogTitle>Keyboard Shortcuts</DialogTitle>
    <table className="w-full text-sm">
      <tbody>
        <tr><td><kbd>n</kbd></td><td>Add deadline</td></tr>
        <tr><td><kbd>e</kbd></td><td>Edit selected</td></tr>
        <tr><td><kbd>Delete</kbd></td><td>Delete selected (2-step)</td></tr>
        <tr><td><kbd>t</kbd></td><td>Jump calendar to today</td></tr>
        <tr><td><kbd>j</kbd> / <kbd>k</kbd></td><td>Next / previous deadline</td></tr>
        <tr><td><kbd>?</kbd></td><td>Show this help</td></tr>
        <tr><td><kbd>⌘K</kbd> / <kbd>Ctrl+K</kbd></td><td>Command palette</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Close any dialog</td></tr>
      </tbody>
    </table>
  </DialogContent>
</Dialog>
```

## Common Pitfalls

1. **JSDOM matchMedia missing** — add polyfill in `test-setup.ts`: `window.matchMedia = window.matchMedia || function() { return { matches: false, addEventListener: () => {}, removeEventListener: () => {} } }`. Actually JSDOM 22+ ships with matchMedia stub but no `change` events fire — tests should mock the hook directly when asserting different tiers.

2. **react-resizable-panels SSR safety** — Vite SPA doesn't SSR; no concern.

3. **autoSaveId collision** — Use namespaced id (`cc-pane-sizes`).

4. **Cmd+K on a Mac with non-en-US keymap** — `event.key === 'k'` is layout-aware, so the test stays correct on any layout.

5. **`e.preventDefault()` on `?`** — Some browsers fire `Shift+/` as `?`; preventDefault stops the default action (mid-page search activation in some browsers).

6. **Selected index out-of-bounds after filter change** — Clamp to `[0, list.length - 1]`. When `list.length === 0`, set to `null`.

7. **`fireEvent.keyDown(window, ...)` in jsdom** — Works, but the `event.target` is `window` itself, not an input. Tests for KBD-08 need to dispatch from an input element specifically: `const input = document.createElement('input'); document.body.appendChild(input); input.focus(); fireEvent.keyDown(input, ...)`.

8. **Esc handling** — Radix overlays consume Esc themselves; do NOT intercept Esc in the keyboard hook (it would prevent the dialog from closing).

9. **Cmd+K vs Ctrl+K** — Handle both via `(e.metaKey || e.ctrlKey) && e.key === 'k'`.

10. **Three-pane visual layout regression risk** — When switching from 1-pane to 3-pane mode, the existing `cc-view` localStorage value is irrelevant; both panes mount. Don't accidentally read it. The breakpoint hook decides; the localStorage is only consulted at 1-pane.

## Validation Architecture

| Req | Test File | Type |
|-----|-----------|------|
| VIEW-06 | PaneLayout.test.tsx | unit (mocked tier=three, assert 3 panels rendered) |
| VIEW-07 | useBreakpoint.test.ts + PaneLayout.test.tsx | unit (mocked matchMedia at multiple widths) |
| KBD-01..07 | useKeyboardShortcuts.test.ts | unit (fireEvent.keyDown + handler-called assertions) |
| KBD-08 | useKeyboardShortcuts.test.ts (typing guard) | unit (fireEvent on input element + assert no handler called) |
| KBD-09 | CommandPaletteShell.test.tsx | unit (open dialog on Cmd+K, Esc closes) |

Visual layout proof at 7680×2160 = manual smoke during /gsd:verify-work.

## Security

ASVS L1. No new auth surface. Keyboard handlers don't expose privileged operations. localStorage pane sizes are non-sensitive UI state.

## Open Questions (RESOLVED)

1. **Should selectedDeadlineIndex persist across filter changes?** — Clamp behavior decided: if the previously selected deadline still exists in the filtered list, preserve the index (find by id). If not, reset to 0 if list.length > 0, else null.
2. **Should the FilterBar Show-completed toggle behave differently at 3-pane?** — No. Same toggle everywhere.

## Sources

- CLAUDE.md — Stack confirmation for react-resizable-panels v2
- shadcn/ui docs — Resizable component composition
- react-resizable-panels v2 README — autoSaveId, collapsible props
- src/client/App.tsx (Phase 4) — current selectedDeadlineId pattern
- src/client/hooks/useFilters.ts (Phase 3+4) — filter pipeline integration

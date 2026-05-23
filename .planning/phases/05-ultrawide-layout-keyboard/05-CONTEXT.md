# Phase 5: Ultrawide Layout & Keyboard - Context

**Gathered:** 2026-05-23
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Three-pane resizable layout on 32:9 ultrawide that collapses gracefully through 2-pane (1280–1919px) and 1-pane (<1280px). Keyboard shortcuts for all core actions with a "no fire while typing" guard. Empty Cmd+K shell (Phase 11 wires NL parser).

Delivers:
- `react-resizable-panels` v2 layout in App.tsx with `autoSaveId="cc-pane-sizes"` for size persistence
- `useBreakpoint()` hook reading `window.matchMedia` for 1280px / 1920px thresholds
- `useKeyboardShortcuts()` hook at App level — single window keydown listener with no-typing guard (KBD-08)
- App-level `selectedDeadlineIndex` state highlighting the selected row with `bg-primary/10`
- Help overlay (`?`) via shadcn Dialog listing all shortcuts
- Cmd+K empty shell (Dialog + Command palette; Phase 11 fills in parsing)

NOT in this phase:
- Natural-language parsing for Cmd+K → Phase 11 (NL-01..04)
- Remote access / Tailscale → Phase 8
- Wallpaper rendering → Phase 9
- Email digest → Phase 10
- Polish (iCal feed, jump-to-date, density indicators, quick-duplicate) → Phase 7

</domain>

<decisions>
## Implementation Decisions

### Three-Pane Layout (VIEW-06/07)

- **Library** — `react-resizable-panels` v2 (already in stack per CLAUDE.md). Wrap shadcn's `Resizable` primitive.
- **3-pane composition** (>=1920px) — `[Calendar (40%) | List (35%) | Form (25%)]`. Calendar is leftmost because it's the visual anchor. Form is rightmost (sticky column).
- **2-pane composition** (1280–1919px) — `[Content (75%) | Form (25%)]`. Content pane has a sub-toggle "List | Calendar" at the top (the existing Phase 2 view toggle migrates here). Switching does NOT switch the form pane.
- **1-pane composition** (<1280px) — Unchanged from Phase 4: form card above content; view toggle visible; no pane resizing. The existing `cc-view` localStorage continues to drive content selection.
- **Breakpoints** — `>=1920px` three panes; `1280–1919px` two panes; `<1280px` single pane. Tailwind utility approach: `useBreakpoint()` returns `'one' | 'two' | 'three'` based on `window.matchMedia('(min-width: 1280px)')` and `(min-width: 1920px)`.
- **Pane size persistence** — `react-resizable-panels`' built-in `autoSaveId="cc-pane-sizes"` writes the size array to localStorage automatically. Default sizes specified via `defaultSize` props.
- **FilterBar location** — Full-width header band above all panes at every breakpoint (sticky top-0). View toggle disappears at 3-pane; remains visible at 2-pane and 1-pane.
- **Pane minimum/maximum** — Calendar and List each `minSize={20} maxSize={70}`. Form `minSize={20} maxSize={50}`. Form is collapsible-to-zero via the resize handle's drag-to-collapse behavior (then re-shows via a small "Form" toggle button in the FilterBar area).

### Keyboard Shortcuts (KBD-01..09)

- **Mechanism** — Single `useKeyboardShortcuts()` hook mounted at App.tsx level. Registers ONE `window.addEventListener('keydown', handler)` on mount, removes on unmount. Handler dispatches via a switch on `event.key`.
- **No-typing guard (KBD-08)** — At the top of the handler: if `event.target` matches one of `INPUT`, `TEXTAREA`, `SELECT`, `[contenteditable="true"]`, OR the active modal/dialog has focus inside it, return early. Exception: `Esc` always fires (KBD-06 — closes modals).
- **Selected item** — App-level `selectedDeadlineIndex: number | null` state. The selected row gets `bg-primary/10` highlight. `j`/`k` increment/decrement the index within the bounds of the current filtered flat list. The "current filtered flat list" is the same `applyFilters(deadlines, filters, todayStr)` result that ListView and CalendarView consume.
- **Shortcut map (KBD-01..09):**
  - `n` — open new-deadline form: clears selectedDeadlineId, focuses form's case-label input
  - `e` — edit selected: loads `deadlines[selectedDeadlineIndex]` into the form (existing Phase 4 dual-mode path)
  - `Delete` — delete selected: triggers the 2-step confirm on the selected row's Delete button
  - `t` — jump calendar to today: calls `calendarRef.current?.getApi().today()` (FullCalendar's imperative API)
  - `j` / `k` — next / previous deadline in the filtered list
  - `Esc` — close any open modal/dialog/popover (uses Radix's built-in close behavior; the `useKeyboardShortcuts` hook does NOT intercept Esc when a Radix overlay is open)
  - `?` — open the help overlay Dialog
  - `Cmd+K` / `Ctrl+K` — open the empty Cmd+K shell Dialog
- **Implementation note** — `Cmd+K` on Mac maps to `metaKey + 'k'`; `Ctrl+K` on Windows/Linux maps to `ctrlKey + 'k'`. Bind both.

### Help Overlay (KBD-07)

- **Component** — shadcn `Dialog` (Phase 3 dependency). Opens on `?`.
- **Content** — Static `<table>` listing the 9 shortcuts (`n`, `e`, `Delete`, `t`, `j`/`k`, `Esc`, `?`, `Cmd+K`) with key in left column (`<kbd>` element) and description right.
- **Close** — Escape, X button, or click outside (Radix default).
- **Title** — "Keyboard Shortcuts" h2.

### Cmd+K Empty Shell (KBD-09)

- **Component** — shadcn `Dialog` wrapping shadcn `Command` (cmdk, already installed in Phase 3).
- **Behavior** — Opens on `Cmd+K`/`Ctrl+K`. `<CommandInput placeholder="Quick command…" />` with an empty `CommandList` (no suggestions in v1). Pressing Escape closes. The Dialog mount and command-shell wiring lands in Phase 5 — Phase 11 fills in `POST /api/deadlines/parse` and the suggestion-rendering logic.
- **Test** — Pressing Cmd+K opens the dialog; Escape closes it.

### Phase 4 Integration

- **DeadlineForm in side pane** — At >=1280px the form mounts inside the rightmost pane as a sticky column. The existing dual-mode (create/edit) and selectedDate/scrollIntoView wiring stays unchanged. `scrollIntoView` becomes a no-op when the form is already in view (most cases at side-pane width).
- **View toggle behavior across breakpoints:**
  - **3-pane** — view toggle hidden; both ListView and CalendarView render unconditionally
  - **2-pane** — view toggle visible inside the content pane, switches between List and Calendar
  - **1-pane** — view toggle in current position (unchanged from Phase 4)
- **Settings page** — When the user navigates to `/settings`, the three-pane layout collapses entirely; settings is a full-page layout regardless of viewport. Phase 4's Settings page is unchanged.

### Test Strategy

- **Pane sizing & responsive logic** — Test via JSDOM with mocked `window.matchMedia`. Assert that at each breakpoint the correct components mount.
- **Keyboard shortcuts** — Test via `fireEvent.keyDown` on `window` (jsdom supports). Each KBD-XX gets a dedicated test asserting both the action AND the no-typing guard (focus an input first, fire the key, assert NOTHING happens).
- **Visual layout proof at 7680×2160** — Manual smoke during `/gsd:verify-work` per the V0/VIEW-06/07 acceptance criteria. Not jsdom-assertable.

### Claude's Discretion

- Exact selectedDeadlineIndex behavior at filter-change edges (clamp to last item? reset to null? recommend: clamp to last)
- Whether the help overlay renders the table directly or uses a component
- The exact text for help-overlay descriptions (recommend: terse, e.g., "n — Add deadline" not "Press n to open the new-deadline form")
- Whether `useKeyboardShortcuts` accepts handler functions as props or wires everything internally (recommend: accept callbacks for flexibility)
- Test file organization (continue colocated)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/client/App.tsx` — Phase 4 has selectedDeadlineId state + filter pipeline + handleDateClick. Phase 5 wraps the page content in `<ResizablePanelGroup>` and lifts selectedDeadlineIndex parallel to selectedDeadlineId.
- `src/client/components/ui/dialog.tsx` — installed in Phase 3 via shadcn add command.
- `src/client/components/ui/command.tsx` — installed in Phase 3.
- `src/client/hooks/useFilters.ts` — extended in Phase 4; selectedDeadlineIndex consumes the same filtered list.
- `src/shared/lib/filters.ts` — applyFilters is the canonical filter pipeline; useKeyboardShortcuts reuses the same `filteredDeadlines` already lifted in App.tsx.

### Established Patterns
- `.js` ESM imports
- shadcn primitives installed via `npx shadcn add`
- Colocated tests
- Pessimistic UX (no impact on keyboard work)

### Integration Points
NEW:
- `src/client/components/layout/PaneLayout.tsx` (+ test) — three-pane shell wrapping ResizablePanelGroup
- `src/client/hooks/useBreakpoint.ts` (+ test) — matchMedia-based breakpoint hook
- `src/client/hooks/useKeyboardShortcuts.ts` (+ test) — window keydown handler with no-typing guard
- `src/client/components/help/ShortcutsDialog.tsx` (+ test) — `?` help overlay
- `src/client/components/help/CommandPaletteShell.tsx` (+ test) — Cmd+K empty shell

MODIFIED:
- `src/client/App.tsx` — wrap with PaneLayout; lift selectedDeadlineIndex; mount keyboard hook
- `src/client/main.tsx` — no changes; routes unchanged
- `package.json` — install `react-resizable-panels` v2 if not present; add shadcn `resizable` component
- `src/client/components/ui/resizable.tsx` — shadcn primitive (will be added via shadcn CLI)

</code_context>

<specifics>
## Specific Ideas

- The selected-row highlight class `bg-primary/10` is in keeping with the Phase 4 row hover style; it's distinct from the bucket color shifts (red-50/amber-50) so a today+selected row gets both.
- `<kbd>` element styling for the help overlay: `inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-mono bg-muted` — matches the system fonts and Phase 1 color tokens.
- `useBreakpoint` returns the discrete tier `'one' | 'two' | 'three'`. PaneLayout reads it and switches between three implementations. The matchMedia listener is added/removed via useEffect.
- The Form pane at >=1280px should NOT collapse-to-zero by default. The user can collapse it manually via the resize handle but the default sticky 25% width ensures the form is always visible at first load.

</specifics>

<deferred>
## Deferred Ideas

- **g (jump to date) shortcut** — POLISH-02 in Phase 7.
- **NL parsing on Cmd+K** — Phase 11 NL-01..04.
- **Per-pane keyboard focus** (tab through panes) — Browser default tab handling is sufficient.
- **Customizable shortcuts** — Out of scope.
- **Vim-style modal editing** — Out of scope.
- **Floating shortcut helper / cheat-sheet pinned somewhere** — Help overlay is sufficient.

</deferred>

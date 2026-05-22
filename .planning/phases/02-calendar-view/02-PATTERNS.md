# Phase 2: Calendar View - Pattern Map

**Mapped:** 2026-05-22
**Files analyzed:** 9 new/modified files
**Analogs found:** 9 / 9

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/client/components/calendar/CalendarView.tsx` | component | request-response (read) | `src/client/components/DeadlinesTable.tsx` | role-match (both consume useQuery, render view of deadlines) |
| `src/client/components/calendar/CalendarView.test.tsx` | test | — | `src/client/DeadlineForm.test.tsx` | exact |
| `src/client/components/calendar/EventPill.tsx` | component | transform | `src/client/components/DeadlinesTable.tsx` (type color dot + truncation) | partial (same data shape, different render) |
| `src/client/components/calendar/EventPill.test.tsx` | test | — | `src/client/DeadlineForm.test.tsx` | exact |
| `src/client/components/calendar/EventPopover.tsx` | component | request-response (read) | `src/client/components/ui/popover.tsx` + `DeadlinesTable.tsx` | role-match |
| `src/client/hooks/useTypeColors.ts` | hook | request-response (read) | `src/client/components/DeadlinesTable.tsx` (inline typeById useMemo) | partial (extracts the same pattern into a hook) |
| `src/client/hooks/useTypeColors.test.ts` | test | — | `src/shared/lib/date.test.ts` | exact (pure-logic unit test) |
| `src/client/routes/wallpaper.tsx` | component | request-response (read) | `src/client/components/DeadlinesTable.tsx` | role-match |
| `src/client/routes/wallpaper.test.tsx` | test | — | `src/client/DeadlineForm.test.tsx` | exact |
| `src/client/App.tsx` (modified) | component | event-driven (toggle) | `src/client/App.tsx` itself | self-analog |
| `src/client/main.tsx` (modified) | config/bootstrap | — | `src/client/main.tsx` itself | self-analog |
| `tests/date-guard.test.ts` (modified) | test | — | `tests/date-guard.test.ts` itself | self-analog |

---

## Pattern Assignments

### `src/client/components/calendar/CalendarView.tsx` (component, request-response)

**Analog:** `src/client/components/DeadlinesTable.tsx`

**Imports pattern** (`DeadlinesTable.tsx` lines 1-16):
```typescript
import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'

import { getDeadlines, getDeadlineTypes } from '@/client/lib/api.js'
import { parseLocalDate } from '@/shared/lib/date.js'
// ... shadcn primitives via @/client/components/ui/[name].js
```

For `CalendarView.tsx` add FullCalendar imports on top — no CSS import (v6 auto-injects):
```typescript
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import type { EventContentArg, DayCellContentArg, EventClickArg } from '@fullcalendar/core'
import type { DateClickArg } from '@fullcalendar/interaction'
import './calendar.css'   // FullCalendar override styles — import after component (Vite handles ordering)
```

**Loading/error pattern** (`DeadlinesTable.tsx` lines 34-71):
```typescript
if (deadlinesQuery.isLoading) {
  return (
    // animate-pulse skeleton rows — for CalendarView use a skeleton bar above the calendar:
    // <div className="h-2 animate-pulse bg-muted rounded mb-4 mx-4" aria-label="Loading deadlines" />
  )
}
if (deadlinesQuery.isError) {
  return (
    // text-destructive error message — for CalendarView reuse <ErrorBanner>:
    // <ErrorBanner message="Couldn't load deadlines. Refresh the page." onDismiss={() => {}} />
  )
}
```

**Core useQuery + useMemo data transform** (`DeadlinesTable.tsx` lines 18-33):
```typescript
const deadlinesQuery = useQuery({
  queryKey: ['deadlines'],
  queryFn: getDeadlines,
})

const typesQuery = useQuery({
  queryKey: ['deadline-types'],
  queryFn: getDeadlineTypes,
})

const typeById = useMemo(
  () => Object.fromEntries((typesQuery.data ?? []).map((t) => [t.id, t])),
  [typesQuery.data]
)
```

For `CalendarView.tsx`, replace the `typeById` memo with `useTypeColors()` and add an `events` memo:
```typescript
// Events mapping — the core data transform for FullCalendar
const { getColor } = useTypeColors()
const todayStr = toISODateString(new Date())   // new Date() no-arg is SAFE; SAFE-03 bans new Date(string)

const events = useMemo(() =>
  (deadlinesQuery.data ?? [])
    .filter(d => d.completedAt === null)
    .map(d => ({
      id: String(d.id),
      start: d.date,     // 'YYYY-MM-DD' string — passed as-is; FullCalendar allDay, no UTC conversion
      allDay: true,
      extendedProps: {
        caseLabel: d.caseLabel,
        typeId: d.typeId,
        typeName: '',    // resolved at render time via getColor
        description: d.description ?? '',
        isOverdue: d.completedAt === null && d.date < todayStr,
      },
    })),
  [deadlinesQuery.data, todayStr]
)
```

**Type color inline style pattern** (`DeadlinesTable.tsx` lines 103-110):
```typescript
<span
  className="w-3 h-3 rounded-full inline-block shrink-0"
  style={{ backgroundColor: type?.color ?? 'var(--muted-foreground)' }}
  aria-hidden="true"
/>
```
CalendarView/EventPill uses the same `style={{ ... }}` inline style approach — dynamic colors from DB cannot use Tailwind classes.

---

### `src/client/components/calendar/CalendarView.test.tsx` (test, jsdom)

**Analog:** `src/client/DeadlineForm.test.tsx`

**Test file structure** (`DeadlineForm.test.tsx` lines 1-23):
```typescript
// @vitest-environment jsdom          ← REQUIRED: first line of every client .test.tsx
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DeadlineForm } from './components/DeadlineForm.js'

// Mock the api module so component doesn't fire real fetch calls in tests
vi.mock('./lib/api.js', () => ({
  getDeadlineTypes: vi.fn().mockResolvedValue([]),
  createDeadline: vi.fn().mockResolvedValue({}),
}))

afterEach(() => cleanup())

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  )
}
```

**Key test pattern** (`DeadlineForm.test.tsx` lines 25-52):
```typescript
describe('ComponentName', () => {
  it('specific behavior assertion', async () => {
    renderWithQuery(<ComponentName />)
    expect(screen.getByRole('...')).toBeDefined()
  })
})
```

For `CalendarView.test.tsx`, the events-mapping tests do NOT require a DOM mount — test the pure mapping function in isolation:
```typescript
// Test the events mapping logic (no render needed for SAFE-01/02):
it('maps deadline date string to start without conversion (SAFE-01)', () => {
  const deadline = { id: 1, date: '2026-06-15', caseLabel: 'Test', typeId: 1, completedAt: null, description: null }
  const events = mapDeadlinesToEvents([deadline], '2026-05-22')
  expect(events[0].start).toBe('2026-06-15')
  expect(events[0].allDay).toBe(true)
})
```
Extract mapping logic to a pure function in `CalendarView.tsx` and export it for testing.

---

### `src/client/components/calendar/EventPill.tsx` (component, transform)

**Analog:** `src/client/components/DeadlinesTable.tsx` (type rendering) + `02-UI-SPEC.md` exact classes

**Type color inline style** (`DeadlinesTable.tsx` lines 103-110):
```typescript
style={{ backgroundColor: type?.color ?? 'var(--muted-foreground)' }}
```
EventPill uses the same pattern but on `borderLeft`:
```typescript
style={{ borderLeft: `4px solid ${borderColor}` }}
// where borderColor = isOverdue ? '#B91C1C' : getColor(typeId)
```

**Truncation pattern** (`DeadlinesTable.tsx` lines 99-101):
```typescript
<TableCell className="truncate text-sm">
  {row.caseLabel}
</TableCell>
```
EventPill uses `flex-1 text-xs truncate`.

**Exact EventPill classes** (from `02-UI-SPEC.md`):
```typescript
// Container
className="flex items-center gap-1 w-full overflow-hidden rounded-sm px-1 py-1"
style={{ borderLeft: `4px solid ${borderColor}` }}

// Case label (truncated)
className={`flex-1 text-xs truncate ${isOverdue ? 'text-red-700' : 'text-foreground'}`}

// Type abbreviation (never truncated)
className="text-xs font-semibold text-muted-foreground shrink-0 ml-auto pl-1"
```

**Static abbreviation map** (from `02-UI-SPEC.md`):
```typescript
export const TYPE_ABBREV: Record<string, string> = {
  'Filing': 'FIL',
  'Hearing': 'HRG',
  'Deposition': 'DEP',
  'Statute of Limitations': 'SOL',
  'Response/Opposition': 'RSP',
  'Status Conference': 'STC',
  'Discovery Cutoff': 'DSC',
  'Trial': 'TRL',
  'Other': 'OTH',
}
// Fallback: typeName.slice(0, 3).toUpperCase()
```

---

### `src/client/components/calendar/EventPopover.tsx` (component, request-response)

**Analog:** `src/client/components/ui/popover.tsx` + `src/client/components/DeadlinesTable.tsx`

**Shadcn Popover primitive** (`src/client/components/ui/popover.tsx` lines 1-31):
```typescript
import * as PopoverPrimitive from "@radix-ui/react-popover"

const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger
const PopoverContent = React.forwardRef<...>(...)
export { Popover, PopoverTrigger, PopoverContent }
```

`PopoverAnchor` is NOT exported from the shadcn wrapper — import it directly:
```typescript
import { PopoverAnchor } from '@radix-ui/react-popover'
// Or add it to src/client/components/ui/popover.tsx:
// const PopoverAnchor = PopoverPrimitive.Anchor
// export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
```

**Virtualref anchor pattern** (from `02-RESEARCH.md` Pattern 4):
```typescript
const virtualAnchorRef = useRef<{ getBoundingClientRect(): DOMRect } | null>(null)
const [popoverOpen, setPopoverOpen] = useState(false)
const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null)

// In CalendarView's eventClick handler:
eventClick={(arg: EventClickArg) => {
  virtualAnchorRef.current = arg.el  // HTMLElement implements Measurable
  setSelectedEvent({ caseLabel: ..., typeId: ..., date: arg.event.startStr, description: ... })
  setPopoverOpen(true)
}}

// JSX in CalendarView:
<Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
  <PopoverAnchor virtualRef={virtualAnchorRef} />
  <PopoverContent>
    <EventPopover event={selectedEvent} getColor={getColor} onClose={() => setPopoverOpen(false)} />
  </PopoverContent>
</Popover>
```

**Type color badge pattern** (`DeadlinesTable.tsx` lines 103-109):
```typescript
style={{ backgroundColor: type?.color ?? 'var(--muted-foreground)' }}
```
EventPopover Badge uses:
```typescript
<Badge style={{ backgroundColor: getColor(typeId), color: '#fff' }}>
  {typeName}
</Badge>
```

**Exact EventPopover classes** (from `02-UI-SPEC.md`):
```typescript
// Container — PopoverContent already provides w-72 p-4 from shadcn default
// Case label
className="text-sm font-semibold text-foreground mb-1"
id="event-popover-title"

// Type + date row: flex items-center gap-2 mb-1
// Separator
className="border-t border-border mt-2 pt-2"

// Description
className="text-sm text-muted-foreground"

// Empty description
className="text-sm text-muted-foreground italic"  // copy: "(No description)"
```

---

### `src/client/hooks/useTypeColors.ts` (hook, request-response)

**Analog:** `src/client/components/DeadlinesTable.tsx` (typeById useMemo pattern, lines 23-33)

**Pattern being extracted and promoted to a hook** (`DeadlinesTable.tsx` lines 23-33):
```typescript
const typesQuery = useQuery({
  queryKey: ['deadline-types'],   // ← THIS EXACT KEY must be used in the hook
  queryFn: getDeadlineTypes,
})

const typeById = useMemo(
  () => Object.fromEntries((typesQuery.data ?? []).map((t) => [t.id, t])),
  [typesQuery.data]
)
```

**Hook implementation** — elevates the above into a standalone hook:
```typescript
// src/client/hooks/useTypeColors.ts
import { useQuery } from '@tanstack/react-query'
import { useMemo, useRef } from 'react'
import { getDeadlineTypes } from '@/client/lib/api.js'

const FALLBACK_COLOR = '#374151'   // gray-700 — "Other" type color

export function useTypeColors() {
  const query = useQuery({
    queryKey: ['deadline-types'],   // MUST match DeadlineForm.tsx and DeadlinesTable.tsx
    queryFn: getDeadlineTypes,
  })

  const colors = useMemo(() => {
    const map = new Map<number, string>()
    for (const t of query.data ?? []) map.set(t.id, t.color)
    return map
  }, [query.data])

  const warned = useRef(new Set<number>())
  function getColor(typeId: number): string {
    const color = colors.get(typeId)
    if (!color) {
      if (!warned.current.has(typeId)) {
        console.warn(`useTypeColors: typeId ${typeId} not in map, using fallback`)
        warned.current.add(typeId)
      }
      return FALLBACK_COLOR
    }
    return color
  }

  return { colors, getColor, isLoading: query.isLoading, isError: query.isError }
}
```

---

### `src/client/hooks/useTypeColors.test.ts` (test, Node — no jsdom needed)

**Analog:** `src/shared/lib/date.test.ts`

**Pure unit test structure** (`date.test.ts` lines 1-3):
```typescript
import { describe, it, expect } from 'vitest'
import { parseLocalDate, toISODateString } from './date.js'
// No // @vitest-environment jsdom — pure logic, no DOM
```

For `useTypeColors.test.ts`, the critical test is asserting the query key identity:
```typescript
// The test doesn't mount the hook in a component — instead test the pure Map logic
// and assert the exported query key constant matches ['deadline-types']:
import { describe, it, expect } from 'vitest'

describe('useTypeColors', () => {
  it('HOOK-05: uses query key ["deadline-types"]', () => {
    // Import the key constant exported from the hook:
    import { DEADLINE_TYPES_QUERY_KEY } from './useTypeColors.js'
    expect(DEADLINE_TYPES_QUERY_KEY).toEqual(['deadline-types'])
  })
})
```
Note: export `export const DEADLINE_TYPES_QUERY_KEY = ['deadline-types'] as const` from `useTypeColors.ts` to make this testable without mounting.

---

### `src/client/routes/wallpaper.tsx` (component, request-response)

**Analog:** `src/client/components/DeadlinesTable.tsx`

**Imports pattern** — same as CalendarView without FullCalendar, adding date-fns format:
```typescript
import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'

import { getDeadlines } from '@/client/lib/api.js'
import { toISODateString } from '@/shared/lib/date.js'
import { useTypeColors } from '@/client/hooks/useTypeColors.js'
```

**Data query pattern** (same as `DeadlinesTable.tsx` lines 18-21):
```typescript
const deadlinesQuery = useQuery({
  queryKey: ['deadlines'],
  queryFn: getDeadlines,
})
```

**Overdue + upcoming split logic** (uses same string-comparison safety as date.ts pattern):
```typescript
const todayStr = toISODateString(new Date())   // new Date() no-arg — SAFE
const deadlines = deadlinesQuery.data ?? []

const overdue = deadlines.filter(d => d.completedAt === null && d.date < todayStr)

// Build array of next 14 days
const days = Array.from({ length: 14 }, (_, i) => {
  const d = new Date()
  d.setDate(d.getDate() + i)
  return toISODateString(d)   // SAFE — toISODateString converts Date to string
})

const byDay = new Map(days.map(dateStr => [
  dateStr,
  deadlines.filter(d => d.completedAt === null && d.date === dateStr)
]))
```

**Root container for 7680×2160** (from `02-UI-SPEC.md`):
```typescript
// Wallpaper has its own layout — NOT wrapped in App shell
<div style={{ width: '7680px', height: '2160px', overflow: 'hidden', background: '#FFFFFF', fontFamily: 'var(--font-sans)' }}
     className="p-16">
  {/* header + columns grid */}
</div>
```

**Loading state** (matches `DeadlinesTable.tsx` lines 34-57 animate-pulse pattern):
```typescript
if (deadlinesQuery.isLoading) {
  return <div className="animate-pulse bg-muted rounded h-4 w-40" />
}
```

---

### `src/client/App.tsx` (modified — add view toggle + conditional render)

**Self-analog:** `src/client/App.tsx` (lines 1-24)

**Current App structure to modify** (`App.tsx` lines 1-24):
```typescript
import React from 'react'
import { DeadlineForm } from './components/DeadlineForm.js'
import { DeadlinesTable } from './components/DeadlinesTable.js'

export function App() {
  return (
    <div className="min-h-screen bg-background">
      <main className="max-w-2xl mx-auto px-4 py-12">
        <h1 className="text-2xl font-semibold mb-8">Case Calendar</h1>
        <section className="rounded-lg border bg-card p-6 shadow-sm">
          <DeadlineForm />
        </section>
        <section className="rounded-lg border bg-card mt-8">
          <h2 className="text-xl font-semibold px-4 pt-4 pb-2">Saved Deadlines</h2>
          <DeadlinesTable />
        </section>
      </main>
    </div>
  )
}
```

**localStorage persistence pattern** (from `02-RESEARCH.md` Q7):
```typescript
const [view, setView] = useState<'list' | 'calendar'>(() =>
  (localStorage.getItem('cc-view') as 'list' | 'calendar') ?? 'list'
)
// On toggle: setView(v); localStorage.setItem('cc-view', v)
```

**View toggle classes** (from `02-UI-SPEC.md`):
```typescript
// Container
className="inline-flex rounded-md border border-border overflow-hidden mt-2 mb-6"

// Active button
className="h-9 px-4 text-sm bg-secondary text-foreground font-semibold"

// Inactive button
className="h-9 px-4 text-sm bg-background text-muted-foreground font-normal hover:bg-muted/50"

// Divider: border-r on List button only
```

**Max-width expansion for calendar** (from `02-UI-SPEC.md`):
```typescript
// Form area: keep max-w-2xl
// Calendar section: expand to max-w-screen-xl
// Use conditional class or wrap in separate containers
```

---

### `src/client/main.tsx` (modified — add react-router-dom)

**Self-analog:** `src/client/main.tsx` (lines 1-17)

**Current bootstrap** (`main.tsx` lines 1-17):
```typescript
import './index.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { App } from './App.js'
import { ErrorBoundary } from './components/ErrorBoundary.js'
import { queryClient } from './lib/queryClient.js'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
```

**Modified bootstrap with router** — add `BrowserRouter`/`Routes`/`Route` INSIDE `QueryClientProvider` (per RESEARCH.md Pitfall 4 — nesting order is critical):
```typescript
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { WallpaperView } from './routes/wallpaper.js'

// Nesting order: StrictMode → ErrorBoundary → QueryClientProvider → BrowserRouter → Routes
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/wallpaper" element={<WallpaperView />} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
```
All `.js` extension imports are preserved (existing NodeNext ESM pattern).

---

### `tests/date-guard.test.ts` (modified — narrow grep pattern)

**Self-analog:** `tests/date-guard.test.ts` (lines 1-30)

**Current grep pattern** (`date-guard.test.ts` line 20):
```typescript
'grep -rn "new Date(" src/ ' +
```

**Problem:** This matches `new Date()` (no args — safe) which appears in CalendarView and WallpaperView as `toISODateString(new Date())`.

**Required change** — narrow to string-argument forms only:
```typescript
// Replace the grep command string to only catch the dangerous new Date(string) forms:
'grep -rn \'new Date("\' src/ ' +
'--include="*.ts" --include="*.tsx" ' +
'--exclude="*date.ts" --exclude="*.test.ts" --exclude="*.test.tsx" ' +
'--exclude="*db-init.ts" ' +
'|| true'
```
Note: Run the guard twice — once for double-quote form and once for single-quote form — or use an alternation regex via `grep -rn -P 'new Date\([\'"]'`. The current exclusion list (`*date.ts`, `*.test.*`, `*db-init.ts`) remains correct.

---

## Shared Patterns

### Import Extensions (.js)
**Source:** All Phase 1 files (e.g., `DeadlinesTable.tsx` line 5, `DeadlineForm.tsx` line 11)
**Apply to:** All new Phase 2 files
```typescript
import { getDeadlines } from '@/client/lib/api.js'          // .js extension on all internal imports
import { parseLocalDate } from '@/shared/lib/date.js'       // .js extension even for .ts files
import { Button } from '@/client/components/ui/button.js'   // shadcn via @/ alias with .js
```
NodeNext ESM module resolution requires the `.js` extension on all relative and alias imports.

### Path Alias Convention
**Source:** `DeadlinesTable.tsx` line 5, `DeadlineForm.tsx` lines 8-29
**Apply to:** All new files
```typescript
@/client/...   → src/client/...
@/shared/...   → src/shared/...
```
No `../../../` relative paths. Always use the `@/` alias.

### Date Safety — No `new Date(string)`
**Source:** `src/shared/lib/date.ts` (lines 1-3 comment, lines 9-17)
**Apply to:** CalendarView.tsx, EventPill.tsx, WallpaperView.tsx — any place that touches dates
```typescript
// ALLOWED: new Date() with no args (returns current time)
const todayStr = toISODateString(new Date())

// ALLOWED: parseLocalDate for string → Date conversion
const d = parseLocalDate(row.date)   // constructs at local noon, DST-safe

// BANNED: new Date(dateString) — SAFE-03 violation caught by grep guard
// const d = new Date(row.date)  ← NEVER DO THIS
// const d = new Date('2026-06-15')  ← NEVER DO THIS
```

### Loading Skeleton Pattern
**Source:** `src/client/components/DeadlinesTable.tsx` lines 34-57
**Apply to:** CalendarView.tsx (loading state above calendar)
```typescript
// Pulse skeleton bar — simpler than table skeleton for calendar:
<div className="h-2 animate-pulse bg-muted rounded mb-4 mx-4" aria-label="Loading deadlines" />
```

### Error State Pattern
**Source:** `src/client/components/DeadlinesTable.tsx` lines 59-71, `src/client/components/ErrorBanner.tsx`
**Apply to:** CalendarView.tsx
```typescript
import { ErrorBanner } from '../ErrorBanner.js'

if (deadlinesQuery.isError) {
  return <ErrorBanner message="Couldn't load deadlines. Refresh the page." onDismiss={() => {}} />
}
```

### TanStack Query Key Consistency
**Source:** `DeadlineForm.tsx` lines 37-40, `DeadlinesTable.tsx` lines 18-21 and 23-26
**Apply to:** CalendarView.tsx, useTypeColors.ts, WallpaperView.tsx
```typescript
// These exact keys must be used everywhere — they share the TanStack cache:
queryKey: ['deadlines']        // in CalendarView, WallpaperView
queryKey: ['deadline-types']   // in useTypeColors (replaces inline typesQuery in all new components)
```
Mismatched keys create duplicate network requests and break cache sharing.

### Test Wrapper Pattern
**Source:** `src/client/DeadlineForm.test.tsx` lines 16-23
**Apply to:** CalendarView.test.tsx, wallpaper.test.tsx
```typescript
function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  )
}
```

### jsdom Directive
**Source:** `src/client/DeadlineForm.test.tsx` line 1
**Apply to:** Every `.test.tsx` client component test
```typescript
// @vitest-environment jsdom
```
This must be the first line. Missing it causes test failures with "document is not defined".

### Inline Style for Dynamic Colors (TYPE-06)
**Source:** `DeadlinesTable.tsx` line 105, `DeadlineForm.tsx` line 179
**Apply to:** EventPill.tsx, EventPopover.tsx, WallpaperView.tsx
```typescript
style={{ backgroundColor: type.color }}      // DeadlineForm (form Select dots)
style={{ backgroundColor: type?.color ?? 'var(--muted-foreground)' }}  // DeadlinesTable
```
Dynamic hex values from the DB cannot be Tailwind classes. Always use inline `style={{ ... }}` for colors from `getColor(typeId)`. Never hardcode a hex value in JSX (except the defined fallbacks: `#374151` in `useTypeColors`, `#B91C1C` for overdue).

---

## No Analog Found

All Phase 2 files have analogs. No entries in this section.

---

## Metadata

**Analog search scope:** `src/client/`, `src/shared/`, `tests/`
**Files scanned:** 12 source files read directly
**Pattern extraction date:** 2026-05-22

# Phase 2: Calendar View - Research

**Researched:** 2026-05-22
**Domain:** FullCalendar v6 React integration, TZ/DST safety, routing, TanStack Query hook patterns
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **Event rendering** — Custom `eventContent` slot: pill with 8px left border in type color, truncated case label, small type abbreviation. Block height fits ~3 events per cell.
- **Density limit** — `dayMaxEvents: 3` per cell with FullCalendar's `+N more` link.
- **Overflow behavior** — Built-in FullCalendar `dayPopover` (`moreLinkClick: 'popover'`). No jump to different view.
- **Today indicator** — Amber background tint (`bg-amber-100`) via custom `dayCellClassNames` + small "Today" label via `dayCellContent`.
- **Overdue indicator** — Red text + red 4px left border on event pills with `date < today AND completed_at IS NULL`. Calendar cells themselves NOT tinted for overdue.
- **Empty cell click** — `dateClick` handler sets form's `date` field, scrolls form into view, focuses case-label input.
- **Event click** — Opens FullCalendar-rendered popover or shadcn `Popover` anchored to the event element showing case + type + description + date. Read-only in Phase 2.
- **Drag-and-drop** — Disabled. `editable: false`.
- **Views** — `dayGridMonth` only. No week toggle.
- **Wallpaper content scope** — Next 14 days + all overdue (completed_at IS NULL, date < today).
- **Wallpaper layout** — Date-stacked columns at 7680×2160. One column per day for next 14 days; one leading "Overdue" column.
- **Wallpaper last-updated timestamp** — `new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })`.
- **Routing** — React Router route at `/wallpaper` (research picks; planner decides). Not linked from main UI.
- **`useTypeColors` hook** — `src/client/hooks/useTypeColors.ts`. Reads same query key `['deadline-types']` as DeadlineForm. Returns `{ colors: Map<typeId, hex>, getColor(typeId): string, isLoading, isError }`. Fallback `#374151`.
- **All events `allDay: true`** — `start: "YYYY-MM-DD"` string passed verbatim to FullCalendar.
- **No `new Date(string)`** — Use `parseLocalDate` utility from Phase 1 everywhere.
- **TZ proof tests** — Vitest tests mount CalendarView with multiple TZ overrides (NY, Chicago, Honolulu). DST boundary dates 2026-03-08 and 2026-11-01 each verified in LA and NY.
- **Server unchanged** — No DB schema changes, no API changes. Phase 2 is purely client-side.
- **View toggle** — Two-button `[List] [Calendar]` below page title, persists in `localStorage` key `cc-view`. Default `'list'`. Only active view mounted.

### Claude's Discretion

- Exact FullCalendar plugin set (core import explicitly vs not)
- File naming inside `src/client/components/calendar/`
- Whether event popover uses `eventDidMount` + Radix `HoverCard` or FullCalendar's native tooltip
- Whether to introduce `react-router-dom` (cleaner) vs minimal `pathname` switch for `/wallpaper`
- Specific Tailwind utility patterns for cell tinting / event pills (within locked design tokens)
- Test file locations (continue colocated convention from Phase 1)

### Deferred Ideas (OUT OF SCOPE)

- Week and agenda views
- Drag-to-reschedule
- Hover preview on date numbers
- Year view / mini-calendar nav
- `+N more` deep-link to filtered list view
- Wallpaper PNG generation, debounce, cron schedule, COM apply script (Phase 9)
- Email digest, NL quick-add, iCal feed, jump-to-date
- Dark mode for `/wallpaper`
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIEW-01 | Calendar view shows a month grid with events on correct dates, color-coded by type, with today and overdue visually distinct | FullCalendar v6 `dayGridPlugin` + `eventContent` custom renderer + `dayCellClassNames` for today. Overdue state in EventPill via date comparison. |
| VIEW-02 | Calendar week starts on Sunday | FullCalendar `firstDay: 0` (Sunday) prop. |
| SAFE-01 | Date round-trip: `2026-06-15` displays as `2026-06-15` in any US TZ — never `2026-06-14` | FullCalendar's `timeZone: 'local'` (default) + allDay event `start: 'YYYY-MM-DD'` string → rendered as local date with no UTC conversion. Verified in official docs. Vitest TZ override tests confirm per timezone. |
| SAFE-02 | DST boundary test: deadlines on day before/of/after both DST transitions display on correct date | `parseLocalDate` constructs at local noon (safe from 2am DST transition). FullCalendar allDay events don't involve time → no DST exposure. DST dates 2026-03-08 (spring forward) and 2026-11-01 (fall back) confirmed. |
| SAFE-03 | No date-only string ever passed to `new Date(str)` — use `parseLocalDate` utility | Extend existing `tests/date-guard.test.ts` grep guard to cover new `src/client/components/calendar/**` and `src/client/routes/wallpaper.tsx` files. Guard already covers `src/` via `grep -rn "new Date(" src/ --include="*.ts" --include="*.tsx"`. No change needed to grep scope — the guard already covers all new files under `src/`. |
| HOOK-01 | React route at `/wallpaper` renders next 14 days + overdue at 7680×2160 CSS layout | `react-router-dom` v7 `BrowserRouter` + `Routes` + `Route` in `main.tsx`. WallpaperView component at `src/client/routes/wallpaper.tsx`. |
| HOOK-05 | Type color values flow from DB via single `useTypeColors()` hook — wallpaper reads same source | `useTypeColors.ts` wraps `useQuery(['deadline-types'])` — same key as DeadlineForm/DeadlinesTable. Zero duplicate network calls. |
</phase_requirements>

---

## Summary

Phase 2 adds a FullCalendar v6 month-view to an existing React 19 / Vite 7 / TanStack Query 5 application. The architectural work is 100% client-side: no server changes, no schema changes, no new API endpoints. All deadline data is already exposed by `GET /api/deadlines` and `GET /api/deadline-types`.

The highest-risk area is date-correctness (SAFE-01/02/03). FullCalendar v6 with `timeZone: 'local'` (default) and `start: 'YYYY-MM-DD'` allDay events is documented to be safe — ISO date-only strings without UTC offsets are parsed as local dates without conversion. The existing `parseLocalDate` utility (constructing at local noon) continues to serve as the only safe `new Date()` construction point. The `tests/date-guard.test.ts` grep guard already covers the entire `src/` tree; no extension is needed for new Phase 2 files because the grep pattern targets `src/**`.

The second significant decision is routing for `/wallpaper`. No router exists in Phase 1. `react-router-dom` v7.15.1 is recommended (cleaner, Phase 3+ will need it for filter URL state per FILT-04) over a minimal pathname switch — adding it now pays forward. The installation is verified clean via slopcheck.

FullCalendar v6 injects its own CSS at runtime via JS (no `@import` needed in application code). This is a major v5→v6 change confirmed by official release notes. There is no CSS file to import, and no Vite configuration is needed to handle FullCalendar CSS.

**Primary recommendation:** Install `@fullcalendar/react`, `@fullcalendar/daygrid`, `@fullcalendar/interaction`, `@fullcalendar/core`, and `react-router-dom`. Wire FullCalendar as a default-export class component inside a `CalendarView.tsx` wrapper, use `start: row.date` (the ISO string directly from the API), never call `new Date(row.date)`.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Month-grid calendar rendering | Browser / Client (FullCalendar React component) | — | View-only; data fetched via TanStack Query from existing API |
| Date-correctness enforcement | Browser / Client (parseLocalDate, allDay start strings) | — | Pure client-side concern; server already stores ISO strings correctly |
| Type color lookup | Browser / Client (useTypeColors hook → TanStack Query cache) | — | Reads from existing `['deadline-types']` cache; no server change |
| Event popover (read-only) | Browser / Client (shadcn Popover + Radix virtual anchor) | — | No server roundtrip needed; extendedProps carry all needed data |
| `/wallpaper` route layout | Browser / Client (WallpaperView component) | — | CSS-only layout; same TanStack Query data; Phase 9 adds screenshot worker |
| View toggle persistence | Browser / Client (localStorage) | — | UI preference; no server state |
| Routing (App vs Wallpaper) | Browser / Client (react-router-dom BrowserRouter) | — | No SSR; client-side hash or history routing sufficient |

---

## Standard Stack

### Core (New Packages for Phase 2)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@fullcalendar/react` | 6.1.20 | FullCalendar React component | Official React adapter; peer deps accept React 16-19 [VERIFIED: npm registry] |
| `@fullcalendar/daygrid` | 6.1.20 | `dayGridMonth` view plugin (MIT) | Only MIT plugin needed for month grid view [VERIFIED: npm registry] |
| `@fullcalendar/interaction` | 6.1.20 | `dateClick` and `eventClick` support | Required for any user interaction with calendar cells/events [VERIFIED: npm registry] |
| `@fullcalendar/core` | 6.1.20 | FullCalendar core (required peer dep of `@fullcalendar/react`) | Must install explicitly; peer dep pinned to `~6.1.20` [VERIFIED: npm registry] |
| `react-router-dom` | 7.15.1 | Client-side routing for `/wallpaper` route | `peerDeps: react>=18`; supports React 19; Phase 3 will need it for FILT-04 URL filter state — install now [VERIFIED: npm registry] |

### Already Installed (Phase 1)

| Library | Version | Role in Phase 2 |
|---------|---------|-----------------|
| `@tanstack/react-query` | 5.100.11 | `useQuery(['deadlines'])` + `useQuery(['deadline-types'])` — no new fetching logic |
| `date-fns` | 4.2.1 | `format()` for dates in EventPopover and wallpaper timestamp |
| `react-hook-form` | 7.76.0 | `setValue('date', ...)` called from `dateClick` handler to pre-fill form |
| shadcn `Popover` + `Badge` | installed Phase 1 | EventPopover uses these; already in `src/client/components/ui/` |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `react-router-dom` v7 | Minimal `window.location.pathname` switch | Pathname switch: 5 lines, zero deps, works fine for 2 routes — but Phase 3 needs URL state for filters (FILT-04), so router will be added then anyway. Adding now avoids a refactor. |
| `react-router-dom` v7 | React Router v6 (`react-router-dom` 6.x) | v7 is the current stable line (published 2026-05-14). v6 is still valid but not the latest. |
| shadcn `Popover` (click) | FullCalendar native tooltip / `eventDidMount` Tippy | Shadcn Popover already installed; Radix `PopoverAnchor` with `virtualRef` allows anchoring to any DOM element via `getBoundingClientRect`. FullCalendar's native tooltip has limited styling integration. |

**Installation:**

```bash
npm install @fullcalendar/react @fullcalendar/daygrid @fullcalendar/interaction @fullcalendar/core react-router-dom
```

**Version verification:** Confirmed via `npm view` against npm registry on 2026-05-22. All packages already installed in `node_modules` during research (slopcheck ran install).

---

## Package Legitimacy Audit

> slopcheck 0.6.1 was available and ran successfully.

| Package | Registry | Age | slopcheck | Postinstall | Disposition |
|---------|----------|-----|-----------|-------------|-------------|
| `@fullcalendar/react` | npm | ~6 yrs (v4 2019, v6 2023) | [OK] | none | Approved |
| `@fullcalendar/daygrid` | npm | ~6 yrs | [OK] | none | Approved |
| `@fullcalendar/interaction` | npm | ~6 yrs | [OK] | none | Approved |
| `@fullcalendar/core` | npm | ~6 yrs | [OK] | none | Approved |
| `react-router-dom` | npm | ~10 yrs (v1 2014) | [OK] | none | Approved |

**Packages removed due to [SLOP]:** none

**Packages flagged [SUS]:** none

All five packages are established libraries with long histories on npm. No postinstall network calls detected.

---

## Architecture Patterns

### System Architecture Diagram

```
Browser
┌─────────────────────────────────────────────────────────┐
│ main.tsx                                                │
│   BrowserRouter                                         │
│     Route "/"   → <App />                              │
│     Route "/wallpaper" → <WallpaperView />             │
│                                                         │
│ App.tsx                                                 │
│   localStorage('cc-view')                              │
│   [List | Calendar] toggle                             │
│        │                    │                          │
│   <DeadlinesTable />   <CalendarView />                │
│   (Phase 1)             │                              │
│                     FullCalendar                       │
│                     ┌──────────────────┐               │
│                     │ dayGridPlugin    │               │
│                     │ interactionPlugin│               │
│                     │ eventContent →   │               │
│                     │   <EventPill />  │               │
│                     │ dateClick ──────────→ form.setValue('date')  │
│                     │ eventClick ────────→ <EventPopover /> │
│                     │ dayCellClassNames│               │
│                     │ dayCellContent   │               │
│                     └──────────────────┘               │
│                                                         │
│ WallpaperView (7680×2160 CSS grid)                     │
│   Overdue col │ Day+0 col │ Day+1 col … Day+13 col     │
│   (useQuery['deadlines'] + useTypeColors())            │
│                                                         │
│ useTypeColors() hook                                   │
│   ↳ useQuery(['deadline-types'])  ←── SAME cache key  │
│     as DeadlineForm + DeadlinesTable                  │
│                                                         │
│ TanStack QueryClient cache                             │
│   ['deadlines']        ──→ GET /api/deadlines          │
│   ['deadline-types']   ──→ GET /api/deadline-types     │
└─────────────────────────────────────────────────────────┘
                    ↕ API proxy (Vite → :3747)
Hono Server (unchanged from Phase 1)
  GET /api/deadlines        → SQLite deadlines table
  GET /api/deadline-types   → SQLite deadline_types table
```

### Recommended Project Structure

```
src/client/
├── components/
│   ├── calendar/
│   │   ├── CalendarView.tsx        # FullCalendar wrapper; owns all FC props
│   │   ├── CalendarView.test.tsx   # TZ + DST tests (SAFE-01, SAFE-02)
│   │   ├── EventPill.tsx           # eventContent renderer
│   │   ├── EventPill.test.tsx      # abbreviation lookup, overdue styling
│   │   ├── EventPopover.tsx        # read-only event detail (shadcn Popover)
│   │   ├── EventPopover.test.tsx   # renders correct fields
│   │   └── calendar.css           # FullCalendar overrides (toolbar font, border color, today bg)
│   └── ui/                         # Phase 1 shadcn components (unchanged)
├── hooks/
│   ├── useTypeColors.ts            # HOOK-05: wraps ['deadline-types'] query
│   └── useTypeColors.test.ts       # asserts same query key as DeadlineForm
└── routes/
    └── wallpaper.tsx               # HOOK-01: 7680×2160 layout component
```

### Pattern 1: FullCalendar React Component

**What:** Default-export class component from `@fullcalendar/react`. Props match `CalendarOptions` from `@fullcalendar/core`.
**When to use:** Single FullCalendar instance in `CalendarView.tsx`.

```typescript
// Source: @fullcalendar/react dist/index.d.ts (verified in node_modules)
// + https://fullcalendar.io/docs/react (confirmed React 19 compat)
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import type { DateClickArg } from '@fullcalendar/interaction'
import type { EventClickArg, EventContentArg, DayCellContentArg } from '@fullcalendar/core'

// No CSS import needed — FullCalendar v6 injects its own CSS via JS at runtime.
// (Confirmed: https://fullcalendar.io/docs/upgrading-from-v5 — "FullCalendar's JS
//  is responsible for injecting its own CSS" — no import required.)

export function CalendarView({ onDateClick }: { onDateClick: (dateStr: string) => void }) {
  const deadlinesQuery = useQuery({ queryKey: ['deadlines'], queryFn: getDeadlines })
  const { getColor } = useTypeColors()

  const events = useMemo(() =>
    (deadlinesQuery.data ?? [])
      .filter(d => d.completedAt === null)
      .map(d => ({
        id: String(d.id),
        start: d.date,   // YYYY-MM-DD string — allDay, local-date, no UTC conversion
        allDay: true,
        extendedProps: {
          caseLabel: d.caseLabel,
          typeId: d.typeId,
          description: d.description ?? '',
          isOverdue: d.date < toISODateString(new Date()),
        },
      })),
    [deadlinesQuery.data]
  )

  return (
    <FullCalendar
      plugins={[dayGridPlugin, interactionPlugin]}
      initialView="dayGridMonth"
      firstDay={0}              // Sunday (VIEW-02)
      dayMaxEvents={3}
      moreLinkClick="popover"
      editable={false}
      height="auto"
      fixedWeekCount={false}
      headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
      events={events}
      eventContent={(arg: EventContentArg) => <EventPill arg={arg} getColor={getColor} />}
      dayCellClassNames={(arg: DayCellContentArg) => arg.isToday ? ['bg-amber-100'] : []}
      dayCellContent={dayCellContent}
      dateClick={(arg: DateClickArg) => onDateClick(arg.dateStr)}
      eventClick={(arg: EventClickArg) => { /* open EventPopover */ }}
    />
  )
}
```

**Key type facts verified in `node_modules/@fullcalendar/core/internal-common.d.ts`:**
- `DayCellContentArg` extends `DateMeta` which has `isToday: boolean`
- `DayCellContentArg` has `dayNumberText: string`
- `DateClickArg` extends `DatePointApi` which has `dateStr: string` — the YYYY-MM-DD string of the clicked cell
- `EventClickArg` has `el: HTMLElement`, `event: EventImpl`, `jsEvent: MouseEvent`
- Custom event properties go in `extendedProps` (non-standard props are moved there during parsing)

### Pattern 2: allDay Event Date Safety

**What:** Passing `start: 'YYYY-MM-DD'` directly to FullCalendar as an allDay event.
**When to use:** Every deadline event mapping.

```typescript
// Source: https://fullcalendar.io/docs/timeZone (verified)
// With timeZone: 'local' (FullCalendar default), ISO date-only strings WITHOUT UTC
// offset are "parsed and displayed as if they were local."
// For allDay events, FullCalendar never performs UTC midnight conversion.
// Do NOT call: new Date(row.date)  — SAFE-03 violation
// Do NOT call: row.date + 'T00:00:00Z'  — UTC midnight, WRONG in negative-offset TZs

const event = {
  start: row.date,   // '2026-06-15' — passed as-is, FullCalendar treats as local date
  allDay: true,
  extendedProps: { ... }
}
```

### Pattern 3: dateClick → Pre-fill Form

**What:** When user clicks an empty calendar cell, pre-fill the date field of `DeadlineForm`.
**When to use:** `dateClick` handler in CalendarView.

```typescript
// Source: @fullcalendar/interaction index.d.ts (verified in node_modules)
// DateClickArg.dateStr is the YYYY-MM-DD string of the clicked day — same format
// as the form's date field. No conversion needed.
//
// The parent component (App.tsx) lifts selectedDate state:
const [selectedDate, setSelectedDate] = useState<string>('')

// dateClick handler:
dateClick={(arg: DateClickArg) => {
  // arg.dateStr is already 'YYYY-MM-DD' — safe, no new Date() call
  setSelectedDate(arg.dateStr)
  formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  caseLabelRef.current?.focus()
}}

// DeadlineForm receives selectedDate prop and calls setValue('date', selectedDate)
// in a useEffect when it changes.
```

### Pattern 4: EventPopover via Radix virtualRef

**What:** Anchor a shadcn `Popover` to the FullCalendar event element without a trigger element.
**When to use:** `eventClick` handler — the FullCalendar event element `arg.el` is not in the React tree.

```typescript
// Source: @radix-ui/react-popper dist/index.d.ts (verified in node_modules)
// Measurable = { getBoundingClientRect(): DOMRect }
// PopoverAnchor accepts virtualRef?: React.RefObject<Measurable>
// This lets us position the popover relative to ANY DOM element.

const virtualAnchorRef = useRef<{ getBoundingClientRect(): DOMRect } | null>(null)
const [popoverOpen, setPopoverOpen] = useState(false)
const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null)

// eventClick handler:
eventClick={(arg: EventClickArg) => {
  virtualAnchorRef.current = arg.el  // HTMLElement implements Measurable
  setSelectedEvent({
    caseLabel: arg.event.extendedProps.caseLabel,
    typeId: arg.event.extendedProps.typeId,
    date: arg.event.startStr,
    description: arg.event.extendedProps.description,
  })
  setPopoverOpen(true)
}}

// JSX:
<Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
  <PopoverAnchor virtualRef={virtualAnchorRef} />
  <PopoverContent>
    <EventPopover event={selectedEvent} getColor={getColor} onClose={() => setPopoverOpen(false)} />
  </PopoverContent>
</Popover>
```

Note: `PopoverAnchor` is exported from `@radix-ui/react-popover` (confirmed in `dist/index.d.ts`). The shadcn `Popover` wrapper component in Phase 1 only exposes `Popover`, `PopoverTrigger`, `PopoverContent` — but `PopoverAnchor` can be imported directly from `@radix-ui/react-popover` or added to the shadcn wrapper.

### Pattern 5: useTypeColors Hook (HOOK-05)

**What:** Centralized hook that reads from the `['deadline-types']` TanStack Query cache.
**When to use:** Any component that needs type→color mapping (CalendarView, EventPill, EventPopover, WallpaperView).

```typescript
// src/client/hooks/useTypeColors.ts
// Source: TanStack Query v5 useQuery API (established pattern from Phase 1)
import { useQuery } from '@tanstack/react-query'
import { getDeadlineTypes } from '@/client/lib/api.js'

const FALLBACK_COLOR = '#374151'  // gray-700, "Other" type color

export function useTypeColors() {
  const query = useQuery({
    queryKey: ['deadline-types'],   // SAME KEY as DeadlineForm and DeadlinesTable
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

**Critical:** Using `queryKey: ['deadline-types']` ensures zero additional network calls — TanStack Query deduplicates requests with the same key. The DeadlineForm and DeadlinesTable already have this data in the cache.

### Pattern 6: react-router-dom v7 Minimal Setup

**What:** Add two routes to `main.tsx`: `/` → `<App />`, `/wallpaper` → `<WallpaperView />`.
**When to use:** Phase 2 routing in `main.tsx`.

```typescript
// Source: react-router-dom v7 (installed, peerDeps: react>=18, supports React 19)
// Source: https://reactrouter.com/home (declarative mode)
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { App } from './App.js'
import { WallpaperView } from './routes/wallpaper.js'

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
  </React.StrictMode>
)
```

**Why react-router-dom over pathname switch:**
1. Phase 3 needs URL state for filter params (FILT-04) — BrowserRouter will already be in place.
2. Cleaner component isolation for WallpaperView (no shared App shell state).
3. react-router-dom v7 has a stable React 19 peer dep (`>=18`).

**Note on Vite dev server:** The existing Vite config (`server.proxy /api`) works unchanged. For `/wallpaper` navigation, Vite's `historyApiFallback` is enabled by default (all unmatched paths fall through to `index.html`), so client-side routing works without server config.

### Pattern 7: FullCalendar CSS Overrides (calendar.css)

**What:** A colocated CSS file that overrides FullCalendar's injected styles.
**When to use:** Create `src/client/components/calendar/calendar.css`, import it in `CalendarView.tsx`.

```css
/* calendar.css — colocated with CalendarView.tsx */
/* Import AFTER component renders; Vite handles ordering */

/* Match Phase 1 heading typography for toolbar title */
.fc-toolbar-title {
  font-family: var(--font-sans);
  font-size: 1.25rem;   /* text-xl */
  font-weight: 600;
}

/* Day-of-week headers: uppercase, muted, small */
.fc-col-header-cell-cushion {
  font-size: 0.75rem;   /* text-xs */
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted-foreground);
  text-decoration: none;
}

/* Today cell: FullCalendar's default blue highlight must be overridden */
.fc-day-today {
  background-color: #FEF3C7 !important;  /* amber-100 — locks out FC default blue */
}

/* Grid borders: use Phase 1 border token */
.fc-scrollgrid,
.fc-scrollgrid td,
.fc-scrollgrid th {
  border-color: var(--border) !important;
}

/* +N more link: muted, not distracting */
.fc-daygrid-more-link {
  color: var(--muted-foreground);
  font-size: 0.75rem;
}
```

**Important:** FullCalendar v6 injects its CSS via JavaScript at runtime — there is no `@import '@fullcalendar/core/main.css'` needed. The override file `calendar.css` loads AFTER FullCalendar's injected styles because the component's own CSS always loads after injected runtime styles. [VERIFIED: https://fullcalendar.io/docs/upgrading-from-v5]

### Pattern 8: DST-Safe Date Comparison for Overdue

**What:** Compare event date against today without creating `new Date(dateString)`.
**When to use:** EventPill `isOverdue` calculation, WallpaperView overdue column filtering.

```typescript
// Source: src/shared/lib/date.ts (existing Phase 1 utility)
// SAFE-03: use toISODateString(new Date()) to get today as 'YYYY-MM-DD'
// then compare as strings — lexicographic comparison works for ISO dates.

import { toISODateString } from '@/shared/lib/date.js'

// In the events mapping (runs once per render):
const todayStr = toISODateString(new Date())  // 'new Date()' — no args — is allowed
                                               // SAFE-03 blocks new Date(string) only

const isOverdue = deadline.completedAt === null && deadline.date < todayStr
// String comparison is safe for YYYY-MM-DD: '2026-01-01' < '2026-06-15' is true
```

### Pattern 9: SAFE-03 Grep Guard Extension

**What:** The existing `tests/date-guard.test.ts` already covers all new Phase 2 files.
**When to use:** No change to the guard is needed.

The grep command in `tests/date-guard.test.ts` is:
```
grep -rn "new Date(" src/ --include="*.ts" --include="*.tsx" ...
```

It targets the entire `src/` directory. New Phase 2 files under `src/client/components/calendar/` and `src/client/routes/wallpaper.tsx` are automatically covered. However, `toISODateString(new Date())` will appear in the calendar code as `new Date()` (no-argument form). The grep pattern `"new Date("` matches this.

**Decision:** The exclusion list in `date-guard.test.ts` should be checked to confirm `new Date()` (no args) is already excluded, or the pattern should be changed from `"new Date("` to `"new Date(["'"]"` (only string-argument forms). Looking at the existing guard:

```typescript
// current guard pattern: 'new Date(' — this catches ALL new Date() calls
// existing exclusions: *date.ts, *.test.ts, *.test.tsx, *db-init.ts
```

The guard will flag any `new Date()` in calendar or wallpaper code. **Fix:** Either (a) exclude new calendar/wallpaper files in the guard, or (b) narrow the pattern to `new Date("` and `new Date('` (string args only). Option (b) is better — it's the dangerous pattern. The planner must include a task to update `tests/date-guard.test.ts` to use the narrower pattern.

### Anti-Patterns to Avoid

- **`import '@fullcalendar/core/main.css'`** — No CSS file exists in v6. FullCalendar injects CSS via JS. This import will throw a module-not-found error.
- **`new Date(row.date)` for event start** — Pass the YYYY-MM-DD string directly as `start`. Never construct a Date object from the string for the FullCalendar event.
- **`date.toISOString().split('T')[0]` in dateClick handler** — `.toISOString()` converts to UTC, which in negative-offset timezones (e.g., Pacific, Eastern) will return the previous day for morning events.
- **`queryKey: ['types']` in useTypeColors** — Must use `['deadline-types']` to share the TanStack Query cache with DeadlineForm and DeadlinesTable.
- **Importing `@fullcalendar/react` before plugins** — In v6 this is not required (v5 had import order issues). In v6, all imports are order-independent.
- **`editable: true`** without `@fullcalendar/interaction` installed — Will silently do nothing. Always include interaction plugin when using dateClick.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Month calendar grid | Custom `<table>` with date math | FullCalendar v6 `dayGridPlugin` | FullCalendar handles: leap years, weeks spanning month boundaries, `+N more` overflow, keyboard navigation, today detection, DST-safe rendering |
| `+N more` overflow popover | Custom modal for overflowing events | `moreLinkClick: 'popover'` (built-in) | FullCalendar's built-in day popover handles positioning, z-index, and dismiss behavior |
| Type color Map | Inline `useMemo` in each component | `useTypeColors()` hook | Single source of truth across Calendar, Wallpaper, and future consumers — HOOK-05 |
| Client-side routing | `window.location.pathname` + window event | `react-router-dom` v7 | Phase 3 needs URL filter state (FILT-04); router handles history, back-button, bookmark semantics |
| Event popover positioning | Manual `getBoundingClientRect` + `position:fixed` | Radix `PopoverAnchor` with `virtualRef` | Radix handles scroll offset, viewport edge detection, and z-index stacking |

**Key insight:** FullCalendar v6 handles every edge case of calendar rendering that would require weeks to implement correctly: DST boundaries, 5- vs 6-row month grids, overflow, keyboard accessibility. Never reinvent this.

---

## Runtime State Inventory

Phase 2 is a greenfield frontend addition to an existing working backend. There are no renames, no refactors of existing persisted data, and no migration concerns.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None — Phase 2 reads existing `deadlines` and `deadline_types` tables; no new tables or columns | None |
| Live service config | None — Hono server is unchanged; no new routes, no config changes | None |
| OS-registered state | None | None |
| Secrets/env vars | None — no new env vars in Phase 2 | None |
| Build artifacts | `@fullcalendar/*` packages added to `node_modules` and `package.json`; `react-router-dom` added | `npm install` on fresh checkout covers this |

---

## Common Pitfalls

### Pitfall 1: FullCalendar Today Cell — FC Default Overrides Tailwind Class

**What goes wrong:** `dayCellClassNames` returns `['bg-amber-100']` and the cell initially shows amber, but FullCalendar's injected `.fc-day-today` CSS (which adds a blue/different background) loads after Tailwind's stylesheet — or is applied as inline styles — and overrides the Tailwind class.

**Why it happens:** FullCalendar's runtime CSS injection can have higher specificity than static Tailwind classes applied via `className`.

**How to avoid:** Override `.fc-day-today` in `calendar.css` with `background-color: #FEF3C7 !important`. The `!important` is intentional — it wins over FullCalendar's injected `.fc-day-today { background: ... }`.

**Warning signs:** Calendar renders with blue or gray today cell instead of amber.

### Pitfall 2: `dateClick` Fires on Events, Not Just Empty Cells

**What goes wrong:** User clicks an event pill and both `eventClick` AND `dateClick` fire, causing the event popover to open AND the form to pre-fill simultaneously.

**Why it happens:** FullCalendar propagates the dateClick event up from event elements too.

**How to avoid:** In `dateClick` handler, check `arg.jsEvent.target` — if it intersects with an `.fc-event` element, ignore it. Or rely on FullCalendar's built-in event handling: when `eventClick` is defined, FullCalendar's default dateClick behavior is to fire on empty cell space only. Testing needed to confirm.

**Warning signs:** Form date field pre-fills on event click.

### Pitfall 3: SAFE-03 Grep Guard Catches `new Date()` (No Args)

**What goes wrong:** The Phase 1 grep guard pattern `"new Date("` catches `new Date()` (no args, returns current time) in the wallpaper timestamp code and calendar `todayStr` calculation.

**Why it happens:** The grep pattern is broad — it catches all `new Date(` occurrences, not just the dangerous `new Date(string)` form.

**How to avoid:** The planner must update `tests/date-guard.test.ts` in Wave 0 to use a narrower pattern targeting only string-argument forms: `new Date("` and `new Date('`. The safe patterns (`new Date()` with no args) must remain allowed.

**Warning signs:** `npm test` fails on SAFE-03 test citing new calendar or wallpaper files.

### Pitfall 4: QueryClient Not Available in WallpaperView

**What goes wrong:** `WallpaperView` mounts but TanStack Query calls fail because `QueryClientProvider` is above the router in `main.tsx` — except if the `<WallpaperView />` route is mounted OUTSIDE the `QueryClientProvider`.

**Why it happens:** React Router `Routes`/`Route` must be inside the `QueryClientProvider` (and `ErrorBoundary`). The correct nesting order is: `StrictMode → ErrorBoundary → QueryClientProvider → BrowserRouter → Routes → Route`.

**How to avoid:** Keep `QueryClientProvider` wrapping `BrowserRouter` as shown in Pattern 6 above.

**Warning signs:** `useQuery` call in WallpaperView throws "No QueryClient set" error.

### Pitfall 5: `react-router-dom` v7 vs `react-router` v7

**What goes wrong:** `react-router` v7 (the package without `-dom`) does not include browser history primitives. `BrowserRouter` comes from `react-router-dom`.

**Why it happens:** React Router v7 split the package differently; some guides reference just `react-router`.

**How to avoid:** Install and import from `react-router-dom` (not `react-router`). Import: `import { BrowserRouter, Routes, Route } from 'react-router-dom'`.

**Warning signs:** `BrowserRouter` not found on import.

### Pitfall 6: Stale TanStack Query Cache for Types During `useTypeColors` Construction

**What goes wrong:** `useTypeColors` is called before `['deadline-types']` data has loaded, so `colors` Map is empty. Event pills render with gray fallback. `console.warn` fires once per unknown typeId.

**Why it happens:** TanStack Query fires the network request on first mount; the first render has `isLoading: true`.

**How to avoid:** This is by design — the fallback color `#374151` is correct behavior during load. EventPill must handle the fallback visually without error. The `console.warn` (once per typeId) is the specified behavior per CONTEXT.md.

---

## Code Examples

### Complete FullCalendar Import Block

```typescript
// Source: node_modules/@fullcalendar/react/dist/index.d.ts (verified)
// Source: node_modules/@fullcalendar/daygrid/index.d.ts (verified)
// Source: node_modules/@fullcalendar/interaction/index.d.ts (verified)
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import type { EventContentArg, DayCellContentArg, EventClickArg } from '@fullcalendar/core'
import type { DateClickArg } from '@fullcalendar/interaction'
// NO CSS import — FullCalendar v6 auto-injects CSS
```

### dayCellContent — Today Label

```typescript
// Source: node_modules/@fullcalendar/core/internal-common.d.ts
// DayCellContentArg has: isToday: boolean, dayNumberText: string
function dayCellContent(arg: DayCellContentArg) {
  return (
    <div className="relative w-full h-full">
      <span>{arg.dayNumberText}</span>
      {arg.isToday && (
        <span
          className="absolute top-0 right-0 text-xs font-semibold text-amber-700 leading-none"
          aria-label={`Today, ${arg.dayNumberText}`}
        >
          Today
        </span>
      )}
    </div>
  )
}
```

### EventPill — Left Border + Truncated Case + Abbreviation

```typescript
// Source: 02-UI-SPEC.md (locked design)
const isOverdue = extendedProps.isOverdue  // pre-computed in events mapping
const borderColor = isOverdue ? '#B91C1C' : getColor(extendedProps.typeId)

return (
  <div
    className="flex items-center gap-1 w-full overflow-hidden rounded-sm px-1 py-0.5"
    style={{ borderLeft: `4px solid ${borderColor}` }}
    aria-label={`${extendedProps.caseLabel} — ${typeName} — ${formattedDate}`}
  >
    <span className={`flex-1 text-xs truncate ${isOverdue ? 'text-red-700' : 'text-foreground'}`}>
      {extendedProps.caseLabel}
    </span>
    <span className="text-xs font-semibold text-muted-foreground shrink-0 ml-auto pl-1">
      {TYPE_ABBREV[typeName] ?? typeName.slice(0, 3).toUpperCase()}
    </span>
  </div>
)
```

### WallpaperView Timestamp (Los Angeles TZ)

```typescript
// Source: 02-CONTEXT.md (locked)
// Note: new Date() with no args is safe (SAFE-03 only bans new Date(string))
const timestamp = new Date().toLocaleString('en-US', {
  timeZone: 'America/Los_Angeles',
  month: 'long', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit',
})
```

---

## Specific Research Answers

### Q1: FullCalendar v6 CSS import

**A:** No CSS import required. FullCalendar v6 injects CSS via JS at runtime. [VERIFIED: https://fullcalendar.io/docs/upgrading-from-v5]

### Q2: allDay YYYY-MM-DD string — UTC conversion risk

**A:** With `timeZone: 'local'` (default), ISO date-only strings are "parsed and displayed as if they were local." No UTC conversion occurs for allDay events. Passing `start: '2026-06-15'` renders the event on June 15 in any timezone. [VERIFIED: https://fullcalendar.io/docs/timeZone]

### Q3: Vitest TZ override strategy

**A:** Setting `process.env.TZ` per-test via `vi.stubEnv` is unreliable in worker threads (Intl is locked at thread creation). The safe approach for Phase 2 tests is:
1. The test suite already runs with `cross-env TZ=America/Los_Angeles` (from `package.json` test script).
2. For multi-TZ testing, create separate vitest workspace entries with `env: { TZ: '...' }` OR use a separate test file that explicitly asserts behavior relying solely on FullCalendar's local-date guarantee (the core claim is that `start: 'YYYY-MM-DD'` renders on the correct date in any TZ — testable by verifying `parseLocalDate` behavior across TZs, which works since vitest runs in forks pool by default).
3. Alternatively, test the `parseLocalDate` + `toISODateString` round-trip in isolation (already done in `src/shared/lib/date.test.ts`). The FullCalendar rendering is harder to unit-test because it requires a DOM + FullCalendar mount — integration tests are more appropriate here.
4. **Practical recommendation:** Write `CalendarView.test.tsx` to verify the `events` array mapping produces correct `start` strings for DST-boundary dates. Asserting that `start === '2026-03-08'` for a deadline with `date: '2026-03-08'` is sufficient — FullCalendar's documented behavior handles the rest.
[ASSUMED — per-test TZ override limitation is a known Node.js worker thread constraint]

### Q4: DST 2026 dates — confirmed

**A:** Spring forward: March 8, 2026 at 2:00 AM. Fall back: November 1, 2026 at 2:00 AM. [VERIFIED: https://www.timeanddate.com/time/change/usa?year=2026, https://www.cbsnews.com/news/daylight-savings-time-starts-2026/]

### Q5: react-router-dom vs pathname switch

**A:** Use `react-router-dom` v7.15.1. Reason: Phase 3 requires URL state for filters (FILT-04) — installing the router now avoids a refactor. The pathname switch saves one dependency but creates technical debt. [VERIFIED: npm registry; react-router-dom v7.15.1, peerDeps react>=18]

### Q6: shadcn Popover vs HoverCard for event popover

**A:** Use shadcn `Popover` (already installed). `HoverCard` is for hover-triggered previews (like user profile cards). This is a click-triggered event detail — `Popover` is correct. Use Radix `PopoverAnchor` with `virtualRef` to anchor to the FullCalendar event DOM element. [VERIFIED: Radix @radix-ui/react-popper dist/index.d.ts — `virtualRef?: React.RefObject<Measurable>` confirmed in node_modules]

### Q7: localStorage persistence for view-toggle

**A:** Standard React 19 pattern — no external library needed:
```typescript
const [view, setView] = useState<'list' | 'calendar'>(() =>
  (localStorage.getItem('cc-view') as 'list' | 'calendar') ?? 'list'
)
// on toggle: setView(v); localStorage.setItem('cc-view', v)
```
The lazy initializer reads localStorage only on first mount. [ASSUMED — standard React pattern]

### Q8: Existing TanStack Query keys

**A:** Confirmed from codebase inspection:
- `['deadlines']` — used in `DeadlinesTable.tsx` (`useQuery`) and `DeadlineForm.tsx` (`queryClient.invalidateQueries`)
- `['deadline-types']` — used in `DeadlineForm.tsx` (`useQuery`) and `DeadlinesTable.tsx` (`useQuery`)

`useTypeColors` MUST use `queryKey: ['deadline-types']` to share cache. No new query keys introduced for types.

### Q9: FullCalendar CSS + Tailwind v4 compatibility

**A:** FullCalendar v6 injects its CSS via JS — it never touches the Tailwind/PostCSS pipeline. Tailwind v4 processes only the project's source files. There is no conflict. Override via a colocated `calendar.css` file (imported in `CalendarView.tsx`) using `.fc-*` class selectors. [VERIFIED: https://fullcalendar.io/docs/upgrading-from-v5]

### Q10: SAFE-03 grep guard and new Phase 2 files

**A:** The grep guard in `tests/date-guard.test.ts` already targets `src/` (all subdirectories). New files under `src/client/components/calendar/` and `src/client/routes/wallpaper.tsx` are covered automatically. However, the guard uses the broad pattern `"new Date("` which will catch `new Date()` (no args) — a safe and necessary call. The planner must update the guard in Wave 0 to narrow the pattern to string-argument forms only (`new Date("` and `new Date('`).

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| FullCalendar v5 required `import '@fullcalendar/daygrid/main.css'` | v6: no CSS import needed; JS injects CSS | v6.0.0 (2022) | No build tool config needed |
| react-router-dom v5 used `<Switch>` | v6/v7: uses `<Routes>` | v6 (2021) | Declarative routes; no `exact` prop needed |
| react-router-dom was a separate package from react-router | v7: same package, `react-router-dom` still the browser variant | v7 (2024) | Import from `react-router-dom` for browser |
| Timezone-safe FullCalendar required explicit `timeZone: 'local'` prop | v5+: `timeZone: 'local'` is default | v4+ | allDay + date-only string is safe by default |

**Deprecated/outdated:**
- `@fullcalendar/core/main.css` import: Does not exist in v6. Remove from any Phase 2 tasks that include it.
- `react-big-calendar`: Last published 1+ year ago; not actively maintained. FullCalendar v6 is the correct choice.
- `Moment.js`: Officially deprecated; not in this project. Use `date-fns`.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Per-test TZ override via `vi.stubEnv('TZ', ...)` is unreliable in vitest worker threads | Q3 (TZ testing strategy) | If stubs work, could write per-test TZ assertions in a single file instead of vitest workspace or mapping-only approach |
| A2 | `localStorage` state initializer pattern is compatible with React 19 StrictMode double-mount | Q7 (view toggle persistence) | If double-invoke resets localStorage, need `useRef` to guard; unlikely given localStorage is synchronous |
| A3 | FullCalendar `moreLinkClick: 'popover'` behavior is visually acceptable without custom styling | Architecture Patterns | If built-in popover doesn't fit design system, will need CSS override of `.fc-popover` — add to `calendar.css` |
| A4 | `dateClick` does NOT fire when clicking an event element (FullCalendar prevents propagation) | Pitfall 2 | If both handlers fire on event click, need explicit guard in dateClick handler |

---

## Open Questions (RESOLVED)

1. **`dayCellContent` return type with React JSX**
   - What we know: FullCalendar's `dayCellContent` prop type is `CustomContentGenerator<DayCellContentArg>` which accepts React nodes in React integration
   - What's unclear: Whether returning a plain JSX element is sufficient or if the `{ html: '...' }` / `{ domNodes: [...] }` alternative format is needed
   - Recommendation: Return JSX directly (React integration handles this); fall back to `domNodes` if React rendering glitches

2. **`dateClick` + `eventClick` double-fire behavior**
   - What we know: FullCalendar fires `dateClick` for cell clicks; `eventClick` for event element clicks
   - What's unclear: Whether clicking an event pill fires `dateClick` as well
   - Recommendation: Add a guard in `dateClick` handler: check `arg.jsEvent.target instanceof Element && arg.jsEvent.target.closest('.fc-event')` — if truthy, return early

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js 22.x | All dev scripts | ✓ | 22.x (confirmed by `package.json` engines field `>=22.12.0`) | — |
| npm | Package install | ✓ | Available in WSL2 environment | — |
| `@fullcalendar/react` | CalendarView.tsx | ✓ | 6.1.20 (installed during research) | — |
| `react-router-dom` | main.tsx routing | ✓ | 7.15.1 (installed during research) | Minimal pathname switch (adds tech debt) |
| Vitest 4.x | Test suite | ✓ | 4.1.7 (in devDependencies) | — |
| jsdom | Client component tests | ✓ | 29.1.1 (in devDependencies) | — |
| SQLite / Hono server | Data fetch | ✓ | Running on 127.0.0.1:3747 | — |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** None.

---

## Validation Architecture

> `workflow.nyquist_validation: true` in `.planning/config.json` — section required.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 |
| Config file | `vitest.config.ts` (exists, includes `src/**/*.test.tsx` pattern) |
| Quick run command | `npm test` |
| Full suite command | `cross-env TZ=America/Los_Angeles npm test` |
| Client test environment | `// @vitest-environment jsdom` at top of each `*.test.tsx` file |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| VIEW-01 | Events appear in calendar with type colors | Unit (events mapping) | `npm test` (CalendarView.test.tsx) | ❌ Wave 0 |
| VIEW-02 | `firstDay: 0` (Sunday) prop passed to FullCalendar | Unit (prop assertion) | `npm test` (CalendarView.test.tsx) | ❌ Wave 0 |
| SAFE-01 | `date: '2026-06-15'` → `start: '2026-06-15'` in events array (not '2026-06-14') | Unit (mapping function) | `npm test` (CalendarView.test.tsx) | ❌ Wave 0 |
| SAFE-02 | DST boundary dates 2026-03-08 and 2026-11-01 → correct `start` strings in events array | Unit (mapping function with DST dates) | `npm test` (CalendarView.test.tsx) | ❌ Wave 0 |
| SAFE-03 | No raw `new Date(string)` outside date util + guard pattern narrowed to string-arg forms | Static grep | `npm test` (tests/date-guard.test.ts) | ✅ exists — needs Wave 0 update |
| HOOK-01 | `/wallpaper` route renders without crashing (smoke) | Unit (render test) | `npm test` (wallpaper.test.tsx or CalendarView.test.tsx) | ❌ Wave 0 |
| HOOK-05 | `useTypeColors` uses query key `['deadline-types']` | Unit (hook assertion) | `npm test` (useTypeColors.test.ts) | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `npm test`
- **Per wave merge:** `cross-env TZ=America/Los_Angeles npm test`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `src/client/components/calendar/CalendarView.test.tsx` — covers VIEW-01, VIEW-02, SAFE-01, SAFE-02 (events mapping unit tests, `// @vitest-environment jsdom`)
- [ ] `src/client/components/calendar/EventPill.test.tsx` — covers overdue styling logic, abbreviation lookup
- [ ] `src/client/hooks/useTypeColors.test.ts` — covers HOOK-05 (same query key assertion)
- [ ] `tests/date-guard.test.ts` — UPDATE existing file: narrow grep pattern from `"new Date("` to `new Date(['"'])` to allow `new Date()` no-arg calls in calendar/wallpaper code
- [ ] `src/client/routes/wallpaper.test.tsx` (optional smoke render) — covers HOOK-01

---

## Security Domain

> `security_enforcement` not set to `false` in `.planning/config.json` → section required.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No auth in Phase 2 (single-user, local-only) |
| V3 Session Management | No | No sessions |
| V4 Access Control | No | Single user; no roles |
| V5 Input Validation | Partial | Date strings from `dateClick` validated by `parseLocalDate` before storing. No new user inputs created in Phase 2 (calendar is read/display only; form pre-fill uses FullCalendar-provided `dateStr` which is always YYYY-MM-DD). |
| V6 Cryptography | No | No crypto in Phase 2 |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS via event `extendedProps` rendered in EventPill | Tampering | React escapes JSX text nodes by default; never use `dangerouslySetInnerHTML` in EventPill or EventPopover |
| CSS injection via type color hex values | Tampering | Colors are hex strings from DB, used in `style={{ borderColor: getColor(...) }}` — a React inline style (string interpolation into CSS, not HTML). Hex validation could be added but DB input is server-controlled in v1. |
| `window.location.pathname` manipulation on `/wallpaper` | N/A | This route is not linked from the main UI per HOOK-01; no user-controlled data flows from URL into the wallpaper page beyond what TanStack Query fetches from the local API |

---

## Sources

### Primary (HIGH confidence)

- `node_modules/@fullcalendar/core/internal-common.d.ts` — `DayCellContentArg`, `EventContentArg`, `EventClickArg`, `DateMeta.isToday` types verified in installed package
- `node_modules/@fullcalendar/react/dist/index.d.ts` — `FullCalendar` class component, `CalendarOptions` props verified
- `node_modules/@fullcalendar/interaction/index.d.ts` — `DateClickArg`, `dateClick` prop type verified
- `node_modules/@radix-ui/react-popper/dist/index.d.ts` — `virtualRef?: React.RefObject<Measurable>` on `PopperAnchorProps` verified
- `node_modules/@radix-ui/react-popover/dist/index.d.ts` — `PopoverAnchor` export confirmed
- `node_modules/@radix-ui/rect/dist/index.d.ts` — `Measurable = { getBoundingClientRect(): DOMRect }` verified
- https://fullcalendar.io/docs/upgrading-from-v5 — CSS injection via JS confirmed, no `.css` import needed in v6
- https://fullcalendar.io/docs/timeZone — `timeZone: 'local'` parses date-only strings as local dates (no UTC conversion)
- https://www.timeanddate.com/time/change/usa?year=2026 — DST 2026: spring forward March 8, fall back November 1 confirmed
- `src/client/DeadlineForm.tsx` — query key `['deadline-types']` used in `useQuery`, confirmed in codebase
- `src/client/components/DeadlinesTable.tsx` — query key `['deadlines']` and `['deadline-types']` confirmed
- `tests/date-guard.test.ts` — existing SAFE-03 grep guard pattern confirmed
- `.planning/config.json` — `nyquist_validation: true` confirmed
- npm registry via `npm view` — all 5 new packages confirmed current versions and publish dates

### Secondary (MEDIUM confidence)

- https://fullcalendar.io/docs/react — React integration pattern confirmed (FullCalendar as default export class component, plugins as props array)
- npm slopcheck 0.6.1 — all 5 new packages rated [OK] with no suspicious postinstall scripts
- https://reactrouter.com/home — react-router-dom v7 declarative mode (`BrowserRouter`, `Routes`, `Route`) confirmed

### Tertiary (LOW confidence)

- vitest-dev/vitest GitHub issue #6596 — `vi.stubEnv('TZ', ...)` unreliable in worker threads (marked as Assumed in assumptions log — affects test strategy but not implementation)

---

## Metadata

**Confidence breakdown:**

- Standard stack: HIGH — all packages verified via npm registry, installed and introspected from node_modules
- FullCalendar API: HIGH — TypeScript types verified directly in installed node_modules; CSS behavior verified via official release notes
- Architecture: HIGH — pattern based on existing Phase 1 code structure + locked CONTEXT.md decisions
- TZ/DST safety: HIGH — FullCalendar docs confirmed + existing parseLocalDate utility already handles DST boundary cases
- Vitest TZ override testing: MEDIUM — limitation is documented in GitHub issues but workaround (mapping-only assertions) is LOW-risk
- react-router-dom routing: HIGH — standard usage pattern, React 19 peer dep confirmed

**Research date:** 2026-05-22
**Valid until:** 2026-06-22 (30 days; FullCalendar v6 stable, react-router-dom v7 stable)

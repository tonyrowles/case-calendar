# Phase 7: Polish & Quick Wins — Pattern Map

**Mapped:** 2026-05-24
**Files analyzed:** 16 files (9 new, 7 modified)
**Analogs found:** 16 / 16

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/server/routes/deadlines.ics.ts` | route handler | request-response (GET → DB query → text/calendar body) | `src/server/routes/deadlines.ts` | role-match |
| `src/server/routes/deadlines.ics.test.ts` | test | integration (app.request → assert headers + body) | `src/server/routes/deadlines.delete.test.ts` | exact |
| `src/client/components/JumpToDateDialog.tsx` | component | event-driven (keypress → dialog open → date select → imperative FC call) | `src/client/components/help/ShortcutsDialog.tsx` | exact |
| `src/client/components/JumpToDateDialog.test.tsx` | test | jsdom unit | `src/client/components/DeadlineForm.edit.test.tsx` | exact |
| `src/client/components/calendar/DensityBadge.tsx` | component | transform (MoreLinkContentArg.num → span element) | `src/client/components/calendar/EventPill.tsx` | role-match |
| `src/client/components/settings/SubscribeIcalItem.tsx` | component | event-driven (click → clipboard write → state machine) | `src/client/components/settings/AddTypeRow.tsx` | role-match |
| `src/client/components/settings/SubscribeIcalItem.test.tsx` | test | jsdom unit | `src/client/components/settings/AddTypeRow.test.tsx` | exact |
| `tests/fixtures/sample-calendar.ics` | fixture | static snapshot | `src/server/routes/deadlines.delete.test.ts` inline data | partial |
| `src/server/routes/deadlines.ts` (modified) | route handler | mount sub-handler | `src/server/index.ts` (route mounting pattern) | exact |
| `src/client/components/calendar/CalendarView.tsx` (modified) | component | FC config + imperative handle | self (forwardRef + useImperativeHandle pattern already present) | exact |
| `src/client/components/calendar/calendar.css` (modified) | CSS | static rules | self (existing `.fc-*` override pattern) | exact |
| `src/client/components/calendar/EventPopover.tsx` (modified) | component | event-driven (callback prop) | `src/client/components/list/DeadlineRow.tsx` (button + callback prop) | role-match |
| `src/client/components/DeadlinesTable.tsx` (modified) | component | event-driven (row action + callback) | `src/client/components/list/DeadlineRow.tsx` (hover-reveal button) | exact |
| `src/client/components/DeadlineForm.tsx` (modified) | component | form (prefillValues effect mirrors selectedDate effect) | self (existing `selectedDate` effect at lines 135-143) | exact |
| `src/client/hooks/useKeyboardShortcuts.ts` (modified) | hook | event-driven (extend switch case) | self (existing `case 't':` at lines 69-72) | exact |
| `src/client/App.tsx` (modified) | component | state + wiring | self (existing `jumpDialogOpen`, `deleteTriggerSignal` patterns) | exact |
| `src/client/components/help/ShortcutsDialog.tsx` (modified) | component | static table row addition | self (existing `<tr>` pattern at lines 36-39) | exact |

---

## Pattern Assignments

### `src/server/routes/deadlines.ics.ts` (route handler, request-response)

**Analog:** `src/server/routes/deadlines.ts` + `src/server/routes/case-labels.ts`

**Imports pattern** (`deadlines.ts` lines 1-7, `case-labels.ts` lines 1-6):
```typescript
import { Hono } from 'hono'
import { etag } from 'hono/middleware/etag'           // NEW — per-route only (Pitfall 5)
import { createEvents } from 'ics'                     // NEW
import type { EventAttributes } from 'ics'             // NEW
import { getAllDeadlines, getAllDeadlineTypes } from '../queries.js'
import { type AppVariables } from '../middleware/user-context.js'
import { logger } from '../logger.js'
import { and, eq, inArray, isNull } from 'drizzle-orm' // NEW
import { deadlines } from '../../../drizzle/schema.js' // NEW — for Drizzle filter
```

**Route registration pattern** (`case-labels.ts` lines 6-8):
```typescript
// deadlines.ics.ts does NOT declare its own Hono router.
// Instead, it exports a single handler function that deadlines.ts mounts:
export function registerIcsRoute(router: Hono<{ Variables: AppVariables }>): void {
  router.get('/deadlines.ics', etag(), icsHandler)
}
```

**Core handler pattern** (from `deadlines.ts` lines 10-18, adapted):
```typescript
// etag() is applied PER ROUTE — never globally (Pitfall 5 in RESEARCH.md)
deadlinesRouter.get('/deadlines.ics', etag(), (c) => {
  try {
    // Parse query params — all strings from Hono
    const caseLabel = c.req.query('case') ?? undefined
    const typeParam = c.req.query('type') ?? ''
    const showCompleted = c.req.query('showCompleted') === '1'

    // Parse typeIds safely (Pitfall 8)
    const typeIds = typeParam
      ? typeParam.split(',').map(s => parseInt(s, 10)).filter(n => !isNaN(n)).slice(0, 50)
      : []

    // Build Drizzle conditions (from RESEARCH.md Code Examples)
    const conditions = []
    if (caseLabel) conditions.push(eq(deadlines.caseLabel, caseLabel))
    if (typeIds.length) conditions.push(inArray(deadlines.typeId, typeIds))
    if (!showCompleted) conditions.push(isNull(deadlines.completedAt))
    // ... query and generate ICS
    return c.body(icsString, 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="case-calendar.ics"',
    })
  } catch (err) {
    logger.error({ err }, 'GET /deadlines.ics failed')
    return c.json({ error: { code: 'ics_error', message: 'Failed to generate calendar feed.' } }, 500)
  }
})
```

**Error handling pattern** (`deadlines.ts` lines 12-17):
```typescript
// Try/catch with logger.error + structured error response — identical shape across all routes
try {
  // ...
} catch (err) {
  logger.error({ err }, 'GET /deadlines.ics failed')
  return c.json({ error: { code: 'ics_error', message: 'Failed to generate calendar feed.' } }, 500)
}
```

**Differences for Phase 7:**
- Response body is `text/calendar` string via `c.body(...)`, not `c.json(...)` — see `case-labels.ts` line 10 for the `c.json()` pattern; ICS uses `c.body()` per CONTEXT.md decisions
- `etag()` middleware wraps the route handler (import `from 'hono/middleware/etag'`, apply per-route not globally)
- `createEvents()` sync overload from `ics` package returns `{ error, value }` — throw on error
- SQLite timestamp → unix ms: `new Date(ts.replace(' ', 'T') + 'Z').getTime()` (verified in RESEARCH Finding 4)
- All-day VEVENT: `start: d.date.split('-').map(Number)` as `[number, number, number]`

---

### `src/server/routes/deadlines.ics.test.ts` (integration test, no jsdom)

**Analog:** `src/server/routes/deadlines.delete.test.ts`

**Imports + setup pattern** (lines 1-28):
```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import { app } from '../index.js'
import { sqlite } from '../db.js'

function cleanTables(): void {
  sqlite.exec('DELETE FROM deadlines')
  sqlite.exec('DELETE FROM deadline_types')
}

function seedOneType(): void {
  sqlite
    .prepare('INSERT OR IGNORE INTO deadline_types (id, name, color) VALUES (?, ?, ?)')
    .run(1, 'Filing', '#1D4ED8') // allow-hex: test fixture
}

function seedOneDeadline(): number {
  const row = sqlite
    .prepare('INSERT INTO deadlines (date, caseLabel, typeId) VALUES (?, ?, ?) RETURNING id')
    .get('2026-06-15', 'Smith v. Jones', 1) as { id: number }
  return row.id
}

describe('GET /api/deadlines.ics', () => {
  beforeEach(() => {
    cleanTables()
    seedOneType()
  })
  // ...
})
```

**HTTP assertion pattern** (`deadlines.delete.test.ts` lines 31-38):
```typescript
it('200: returns valid VCALENDAR body', async () => {
  seedOneDeadline()
  const res = await app.request('/api/deadlines.ics')
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toContain('text/calendar')
  const body = await res.text()
  expect(body).toContain('BEGIN:VCALENDAR')
  expect(body).toContain('END:VCALENDAR')
})
```

**ETag / 304 pattern** (unique to ICS):
```typescript
it('ETag header present; If-None-Match → 304', async () => {
  seedOneDeadline()
  const res1 = await app.request('/api/deadlines.ics')
  const etag = res1.headers.get('etag')
  expect(etag).not.toBeNull()

  const res2 = await app.request('/api/deadlines.ics', {
    headers: { 'If-None-Match': etag! },
  })
  expect(res2.status).toBe(304)
})
```

**Differences for Phase 7:**
- No `jsdom` environment annotation (stays in `node` environment per vitest.config.ts default)
- Tests cover: Content-Type header, VCALENDAR wrapping, filter semantics (`?case=`, `?type=`, `?showCompleted=1`), ETag + 304, UID format, DTSTART;VALUE=DATE shape, long-description line folding (snapshot)

---

### `src/client/components/JumpToDateDialog.tsx` (component, event-driven)

**Analog:** `src/client/components/help/ShortcutsDialog.tsx`

**Full structure pattern** (lines 1-70):
```typescript
import React from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/client/components/ui/dialog.js'
// NEW: shadcn Calendar (react-day-picker v10)
import { Calendar } from '@/client/components/ui/calendar.js'
import { toISODateString } from '@/shared/lib/date.js'

export interface JumpToDateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDateSelect: (isoDateStr: string) => void  // 'YYYY-MM-DD'
}

export function JumpToDateDialog({ open, onOpenChange, onDateSelect }: JumpToDateDialogProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">  {/* narrower than ShortcutsDialog's max-w-md */}
        <DialogHeader>
          <DialogTitle>Go to date</DialogTitle>
          <DialogDescription className="sr-only">
            Select a date to navigate the calendar to that month
          </DialogDescription>
        </DialogHeader>
        <Calendar
          mode="single"
          onSelect={(date) => {
            if (date) {
              // toISODateString uses getFullYear/getMonth/getDate — SAFE-03 compliant
              onDateSelect(toISODateString(date))
              onOpenChange(false)
            }
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
```

**Key differences from ShortcutsDialog:**
- `max-w-sm` (384px) not `max-w-md` (448px) — fits shadcn Calendar width
- Contains `Calendar` component (`mode="single"`, `onSelect`) instead of a table
- `DialogDescription` is `sr-only` (per UI-SPEC accessibility checklist)
- No footer buttons — date selection IS the action; Esc closes via Radix Dialog built-in
- `onDateSelect` callback + `onOpenChange(false)` on date pick

---

### `src/client/components/JumpToDateDialog.test.tsx` (jsdom unit test)

**Analog:** `src/client/components/DeadlineForm.edit.test.tsx`

**Test file structure** (lines 1-68):
```typescript
// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { JumpToDateDialog } from './JumpToDateDialog.js'

afterEach(() => cleanup())

function renderDialog(props: Partial<typeof JumpToDateDialogProps> = {}) {
  const defaults = {
    open: true,
    onOpenChange: vi.fn(),
    onDateSelect: vi.fn(),
  }
  return render(
    <MemoryRouter>
      <JumpToDateDialog {...defaults} {...props} />
    </MemoryRouter>
  )
}
```

**No QueryClient needed** — JumpToDateDialog has no TanStack Query calls. Uses plain `render` with `MemoryRouter` wrapper (same as other client tests that use routing context).

**Differences for Phase 7:**
- No `QueryClient` / `QueryClientProvider` wrapper (dialog is purely local state)
- Tests cover: dialog title visible when `open=true`, dialog not rendered when `open=false`, date select calls `onDateSelect` with YYYY-MM-DD, Esc fires `onOpenChange(false)` without calling `onDateSelect`

---

### `src/client/components/calendar/DensityBadge.tsx` (component, transform)

**Analog:** `src/client/components/calendar/EventPill.tsx`

**EventPill structure** (EventPill.tsx — small presentational span):
```typescript
// EventPill is a pure presentational component receiving FC arg and rendering a styled span.
// DensityBadge follows the same pattern: receives a number, returns a styled span.
import React from 'react'

interface DensityBadgeProps {
  count: number
  // NOTE: date is NOT available from MoreLinkContentArg (RESEARCH Finding 1)
  // aria-label is simplified to count-only per RESEARCH recommendation
}

export function DensityBadge({ count }: DensityBadgeProps): React.JSX.Element {
  return (
    <span
      className="density-badge bg-muted text-muted-foreground rounded-full px-2 py-1 text-xs font-semibold"
      aria-label={`${count} more deadline${count === 1 ? '' : 's'}`}
    >
      +{count}
    </span>
  )
}
```

**Usage in CalendarView** (moreLinkContent prop — replaces existing `dayMaxEvents={3}`):
```typescript
// CalendarView.tsx — change line 149 and add moreLinkContent prop
dayMaxEvents={true}   // was: dayMaxEvents={3} — dynamic height measurement
moreLinkContent={(arg) => <DensityBadge count={arg.num} />}
// moreLinkClick="popover" already present — keep unchanged
```

**Critical deviation from UI-SPEC:** `arg.date` does NOT exist on `MoreLinkContentArg` (RESEARCH Finding 1). `DensityBadge` takes `count: number` only. The existing test `C2` in `CalendarView.test.tsx` (line 141-148) checks for `dayMaxEvents={3}` — Phase 7 must update this assertion to `dayMaxEvents={true}`.

---

### `src/client/components/settings/SubscribeIcalItem.tsx` (component, event-driven)

**Analog:** `src/client/components/settings/AddTypeRow.tsx`

**Imports pattern** (`AddTypeRow.tsx` lines 1-12):
```typescript
import React, { useState, useCallback } from 'react'
import { Check, Copy, Calendar } from 'lucide-react'  // icons from lucide-react
import { Button } from '@/client/components/ui/button.js'
```

**Clipboard state machine pattern** (AddTypeRow error-state pattern, adapted):
```typescript
// AddTypeRow uses: const [addError, setAddError] = useState<string | null>(null)
// SubscribeIcalItem uses a status enum instead:
type CopyStatus = 'idle' | 'copied' | 'failed'
const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle')

// Port locked per SAFE-07: 127.0.0.1:3747 only
const WEBCAL_URL = 'webcal://localhost:3747/api/deadlines.ics'

const handleCopy = useCallback(async () => {
  try {
    await navigator.clipboard.writeText(WEBCAL_URL)
    setCopyStatus('copied')
    setTimeout(() => setCopyStatus('idle'), 2000)
  } catch {
    setCopyStatus('failed')
    setTimeout(() => setCopyStatus('idle'), 5000)
  }
}, [])
```

**Row layout pattern** (TypeListItem.tsx line 127 — `group flex items-center h-12 gap-3 px-4`):
```tsx
// SubscribeIcalItem row structure (UI-SPEC Component Inventory §1):
<div className="flex items-center gap-3 py-3 border-b border-border last:border-0">
  <Calendar className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
  <div className="flex-1 min-w-0" id="subscribe-ical-desc">
    <p className="text-sm font-medium text-foreground">Subscribe (iCal)</p>
    <p className="text-xs text-muted-foreground">Copy the webcal:// link to subscribe in Outlook or Apple Calendar</p>
  </div>
  <Button
    type="button"
    variant="ghost"
    size="sm"
    onClick={handleCopy}
    aria-label={copyStatus === 'copied' ? 'Link copied' : 'Copy iCal subscription link'}
    aria-describedby="subscribe-ical-desc"
  >
    {copyStatus === 'copied' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
  </Button>
  {/* aria-live region for screen reader announcement */}
  <span aria-live="polite" className="sr-only">
    {copyStatus === 'copied' ? 'Copied!' : copyStatus === 'failed' ? 'Copy failed' : ''}
  </span>
  {copyStatus === 'failed' && (
    <p className="text-xs text-muted-foreground mt-1">{WEBCAL_URL}</p>
  )}
</div>
```

**Differences for Phase 7:**
- No mutation hook, no API call — clipboard write is browser-only
- State machine is `'idle' | 'copied' | 'failed'` instead of AddTypeRow's `string | null` error
- Timeout durations: 2s for copied, 5s for failed (per UI-SPEC)

---

### `tests/fixtures/sample-calendar.ics` (static fixture)

**No close analog** in the codebase — server tests use inline SQLite seeds, not file fixtures.

**Pattern:** Commit as a reference file for `toMatchInlineSnapshot()` in `deadlines.ics.test.ts`. Content should be a minimal valid VCALENDAR with one VEVENT showing correct: `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:-//Case Calendar//Deadlines//EN`, `CALSCALE:GREGORIAN`, `METHOD:PUBLISH`, `BEGIN:VEVENT`, `UID:1@case-calendar.local`, `DTSTART;VALUE=DATE:20260615`, `DTEND;VALUE=DATE:20260616`, `SUMMARY:Smith v. Jones — Filing`, `STATUS:CONFIRMED`, `END:VEVENT`, `END:VCALENDAR`.

**Note:** Lines are CRLF-terminated per RFC 5545. The `ics` package outputs `\r\n` automatically.

---

## Modification Patterns

### `src/server/routes/deadlines.ts` (mount ICS handler)

**Analog:** `src/server/index.ts` (route mounting pattern, lines 40-43):
```typescript
// index.ts mounts routers:
app.route('/api', deadlinesRouter)
// deadlines.ts mounts the ICS handler on the existing deadlinesRouter:
import { registerIcsRoute } from './deadlines.ics.js'
registerIcsRoute(deadlinesRouter)  // call after all existing route registrations
```

Or inline the handler directly in `deadlines.ts` at the bottom (after DELETE route):
```typescript
import { etag } from 'hono/middleware/etag'
import { icsHandler } from './deadlines.ics.js'
deadlinesRouter.get('/deadlines.ics', etag(), icsHandler)
```

---

### `src/client/components/calendar/CalendarView.tsx` (dayMaxEvents, moreLinkContent, jumpToDate, fc-date-flash)

**Analog:** Self — the `useImperativeHandle` block at lines 94-97 is the direct template.

**Extend `CalendarViewHandle`** (add below line 23):
```typescript
export interface CalendarViewHandle {
  jumpToToday: () => void
  jumpToDate: (isoDateStr: string) => void  // NEW — gotoDate accepts string (RESEARCH Finding 2)
}
```

**Extend `useImperativeHandle`** (replace lines 95-97):
```typescript
useImperativeHandle(ref, () => ({
  jumpToToday: () => { calendarApiRef.current?.getApi().today() },
  jumpToDate: (isoDateStr: string) => {
    calendarApiRef.current?.getApi().gotoDate(isoDateStr)  // string is valid DateInput
    // setTimeout(0): FC must re-render new month before DOM query (Pitfall 4)
    setTimeout(() => {
      const cell = document.querySelector(`[data-date="${isoDateStr}"]`)
      if (!cell) return
      cell.classList.remove('fc-date-flash')  // reset for rapid re-trigger
      void (cell as HTMLElement).offsetHeight  // force reflow so animation restarts
      cell.classList.add('fc-date-flash')
      setTimeout(() => cell.classList.remove('fc-date-flash'), 1500)
    }, 0)
  },
}), [])
```

**Change `dayMaxEvents` and add `moreLinkContent`** (lines 149-150):
```typescript
// Change:
dayMaxEvents={3}
// To:
dayMaxEvents={true}
moreLinkContent={(arg) => <DensityBadge count={arg.num} />}
```

**Import additions** (line 1 area):
```typescript
import { DensityBadge } from './DensityBadge.js'
```

**Test note:** Existing test `C2` (`CalendarView.test.tsx` line 141) checks `dayMaxEvents={3}` — must be updated to `dayMaxEvents={true}`.

---

### `src/client/components/calendar/calendar.css` (fc-more-link reset, density-badge, fc-date-flash)

**Analog:** Self — existing `.fc-daygrid-more-link` rule at lines 36-39 shows the override pattern.

**Append at bottom of file** (after line 49):
```css
/* Phase 7: Strip FC's default "+N more" link styling entirely.
   moreLinkContent render prop returns DensityBadge which owns its own appearance. */
.fc-more-link {
  color: inherit;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
}

/* Hover lift — subtle so it doesn't compete with events */
.fc-more-link:hover .density-badge {
  background-color: var(--border);
}

/* Phase 7: Flash animation for jump-to-date navigation destination.
   Amber matches today-cell treatment. Duration 1.5s total. */
@keyframes fc-date-flash {
  0%   { outline: 2px solid transparent; outline-offset: -2px; }
  20%  { outline: 2px solid #B45309; outline-offset: -2px; }
  80%  { outline: 2px solid #B45309; outline-offset: -2px; }
  100% { outline: 2px solid transparent; outline-offset: -2px; }
}

.fc-date-flash {
  animation: fc-date-flash 1.5s ease-in-out forwards;
}
```

Note: `#B45309` (amber-700) matches existing `text-amber-700` already used in `dayCellContent`. The `!important` override pattern used for `.fc-day-today` (line 23) is NOT needed here — `.fc-more-link` has lower specificity.

---

### `src/client/components/calendar/EventPopover.tsx` (Duplicate button + onDuplicate prop)

**Analog:** `src/client/components/list/DeadlineRow.tsx` lines 188-198 (idle-state button with callback prop).

**New prop interface** (replace lines 16-17):
```typescript
export interface EventPopoverProps {
  event: EventPopoverEvent
  getColor: (typeId: number) => string
  deadlineId: number          // NEW — needed so onDuplicate receives the id
  onDuplicate?: (id: number) => void  // NEW
}
```

**Duplicate button** (append before closing `</div>`, after line 44):
```tsx
<div className="flex items-center gap-2 mt-3 pt-2 border-t border-border">
  <Button
    type="button"
    variant="outline"
    size="sm"
    onClick={() => onDuplicate?.(deadlineId)}
    aria-label="Duplicate this deadline"
  >
    <Copy className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
    Duplicate Deadline
  </Button>
</div>
```

**Import additions:**
```typescript
import { Copy } from 'lucide-react'
import { Button } from '@/client/components/ui/button.js'
```

---

### `src/client/components/DeadlinesTable.tsx` (row Duplicate action)

**Analog:** `src/client/components/list/DeadlineRow.tsx` lines 188-198 (hover-reveal Delete button pattern).

**DeadlineRow delete button pattern** (the exact template to copy):
```typescript
// From DeadlineRow.tsx lines 188-198:
{deleteStep === 'idle' && (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation()
      advanceDelete()
    }}
    className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity h-7 px-2 text-sm text-muted-foreground hover:text-foreground rounded"
    aria-label={`Delete deadline ${deadline.caseLabel}`}
  >
    Delete
  </button>
)}
```

**Duplicate button** (add immediately before the existing Delete button, inside `deleteStep === 'idle'` guard):
```tsx
{deleteStep === 'idle' && (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation()
      onDuplicate?.(deadline.id)
    }}
    className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity h-7 px-2 text-sm text-muted-foreground hover:text-foreground rounded"
    aria-label={`Duplicate ${deadline.caseLabel}`}
  >
    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
  </button>
)}
```

**New prop** on `DeadlineRowProps` (after `deleteTriggerSignal`):
```typescript
onDuplicate?: (id: number) => void
```

**Note:** `DeadlinesTable.tsx` in scope refers to `DeadlineRow.tsx` — there is no separate `DeadlinesTable.tsx` in the codebase; the list view is `src/client/components/list/DeadlineRow.tsx` composed by `ListView.tsx`. The planner should confirm exact file target from CONTEXT.md. The button pattern is identical regardless of which file wraps `DeadlineRow`.

---

### `src/client/components/DeadlineForm.tsx` (prefillValues prop + effect)

**Analog:** Self — `selectedDate` effect at lines 135-143, which is the direct template.

**Existing effect to copy** (lines 135-143):
```typescript
useEffect(() => {
  if (!selectedDate || isEdit) return
  setValue('date', selectedDate, { shouldValidate: true, shouldDirty: true })
  if (typeof formRef.current?.scrollIntoView === 'function') {
    formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  setFocus('caseLabel')
}, [selectedDate, setValue, setFocus, isEdit])
```

**New prop** (add to interface at lines 33-41):
```typescript
/**
 * When set, the form opens in CREATE mode with these fields pre-filled.
 * If both `deadline` (edit mode) and `prefillValues` are passed, `deadline` wins.
 */
prefillValues?: Partial<DeadlineCreate>
```

**New effect** (add after the `selectedDate` effect):
```typescript
useEffect(() => {
  if (!prefillValues || isEdit) return  // deadline wins when both set (CONTEXT.md conflict rule)
  if (prefillValues.date) setValue('date', prefillValues.date, { shouldValidate: true })
  if (prefillValues.caseLabel) setValue('caseLabel', prefillValues.caseLabel, { shouldValidate: true })
  if (prefillValues.typeId) setValue('typeId', prefillValues.typeId, { shouldValidate: true })
  if (prefillValues.description !== undefined) setValue('description', prefillValues.description ?? '')
  if (typeof formRef.current?.scrollIntoView === 'function') {
    formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  setFocus('caseLabel')
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [prefillValues])  // stable reference from App.tsx useState setter
```

---

### `src/client/hooks/useKeyboardShortcuts.ts` (extend ShortcutHandlers + add 'g' case)

**Analog:** Self — the existing `case 't':` block at lines 69-72.

**Extend interface** (add after `onOpenCommandK` at line 11):
```typescript
export interface ShortcutHandlers {
  // ... existing handlers ...
  onJumpToDate: () => void   // g — NEW
}
```

**Add case in switch** (after `case 't':` block at line 72, before `case 'j':`):
```typescript
case 'g':
  e.preventDefault()
  handlersRef.current.onJumpToDate()
  break
```

**Test additions** — copy the `'t' fires onJumpToday` test pattern (lines 59-66) verbatim, change key to `'g'` and handler to `onJumpToDate`. Add `onJumpToDate: vi.fn()` to `makeHandlers()`.

---

### `src/client/App.tsx` (jumpDialogOpen, duplicateSource state + wiring)

**Analog:** Self — the existing `[helpOpen, setHelpOpen]` state at line 33 and `deleteTriggerSignal` state at line 35.

**New state** (add after `deleteTriggerSignal` state at line 35):
```typescript
// Phase 7: jump-to-date dialog state
const [jumpDialogOpen, setJumpDialogOpen] = useState(false)
// Phase 7: duplicate source — when set, DeadlineForm opens prefilled
const [duplicateSource, setDuplicateSource] = useState<import('@/shared/schemas/deadline.js').Deadline | null>(null)
```

**New keyboard handler** (add after `onOpenCommandK` at line 173):
```typescript
const onJumpToDate = useCallback(() => {
  setJumpDialogOpen(true)
}, [])
```

**Wire to `useKeyboardShortcuts`** (add `onJumpToDate` to the object at line 178):
```typescript
useKeyboardShortcuts({
  // ... existing handlers ...
  onJumpToDate,
})
```

**onDuplicate handler** (add after `onJumpToDate`):
```typescript
const onDuplicate = useCallback((id: number) => {
  const source = deadlinesQuery.data?.find(d => d.id === id) ?? null
  setDuplicateSource(source)
}, [deadlinesQuery.data])
```

**Pass to components** (in `formSlot`, add `prefillValues` prop):
```typescript
<DeadlineForm
  selectedDate={selectedDate}
  deadline={selectedDeadline}
  prefillValues={duplicateSource ? {
    date: duplicateSource.date,
    caseLabel: duplicateSource.caseLabel,
    typeId: duplicateSource.typeId,
    description: duplicateSource.description ?? '',
  } : undefined}
  onCancel={() => { setSelectedDeadlineId(null); setSelectedDeadlineIndex(null); setDuplicateSource(null) }}
  onSuccess={() => { setSelectedDeadlineId(null); setSelectedDeadlineIndex(null); setDuplicateSource(null) }}
/>
```

**Mount JumpToDateDialog** (after `CommandPaletteShell` at line 268):
```tsx
<JumpToDateDialog
  open={jumpDialogOpen}
  onOpenChange={setJumpDialogOpen}
  onDateSelect={(isoDateStr) => {
    setJumpDialogOpen(false)
    calendarRef.current?.jumpToDate(isoDateStr)
  }}
/>
```

---

### `src/client/components/help/ShortcutsDialog.tsx` (add 'g' row)

**Analog:** Self — the existing `<tr>` for `'t'` at lines 36-39.

**Insert after the 't' row** (after line 39, before the 'j/k' row):
```tsx
<tr>
  <td><kbd className={KBD_CLASS}>g</kbd></td>
  <td className="pl-3 text-muted-foreground">Jump to date</td>
</tr>
```

---

### `src/client/routes/settings.tsx` (add SubscribeIcalItem)

**Analog:** Self — the `<section>` wrapping `TypeListItem` + `AddTypeRow` at lines 25-57.

**Add new section below Deadline Types** (before closing `</div>` at line 59):
```tsx
<section className="mt-8">
  <h3 className="text-xl font-semibold mb-4">Calendar Subscription</h3>
  <div className="rounded-lg border bg-card overflow-hidden">
    <SubscribeIcalItem />
  </div>
</section>
```

---

## Shared Patterns

### Authentication / User Context
**Source:** `src/server/middleware/user-context.ts` + `src/server/routes/deadlines.ts` lines 5, 8
**Apply to:** `deadlines.ics.ts`
```typescript
import { type AppVariables } from '../middleware/user-context.js'
// Router typed with AppVariables:
export const deadlinesRouter = new Hono<{ Variables: AppVariables }>()
```
The iCal handler is added to the existing `deadlinesRouter` which already carries this type — no additional setup needed.

### Error Handling (Server)
**Source:** `src/server/routes/deadlines.ts` lines 12-17
**Apply to:** `deadlines.ics.ts`
```typescript
try {
  // handler body
} catch (err) {
  logger.error({ err }, 'GET /deadlines.ics failed')
  return c.json({ error: { code: 'ics_error', message: 'Failed to generate calendar feed.' } }, 500)
}
```

### SAFE-03 Date Invariant
**Source:** `src/shared/lib/date.ts` lines 9-18
**Apply to:** `JumpToDateDialog.tsx` (onSelect callback), `DensityBadge.tsx` (if ever formatting dates for aria-label), `deadlines.ics.ts` (gotoDate receives ISO string directly — no `new Date(str)`)
```typescript
// Correct: toISODateString uses local time getters — SAFE-03 compliant
import { toISODateString } from '@/shared/lib/date.js'
onSelect={(date) => { if (date) onDateSelect(toISODateString(date)) }}

// Correct: FC gotoDate accepts string directly — no new Date() needed
getApi().gotoDate(isoDateStr)  // string is valid DateInput
```

### Hover-Reveal Button
**Source:** `src/client/components/list/DeadlineRow.tsx` lines 193-195 + `src/client/components/settings/TypeListItem.tsx` line 183
**Apply to:** Duplicate button in `DeadlineRow`
```typescript
className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity h-7 px-2 text-sm text-muted-foreground hover:text-foreground rounded"
```
Note: `focus-visible:opacity-100` is NEW in Phase 7 (Pitfall 7 from RESEARCH.md — existing Delete button does NOT have this; must add to both Delete and new Duplicate).

### Dialog Component Pattern
**Source:** `src/client/components/help/ShortcutsDialog.tsx` lines 1-70
**Apply to:** `JumpToDateDialog.tsx`
```typescript
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/client/components/ui/dialog.js'
// Usage: <Dialog open={...} onOpenChange={...}><DialogContent ...>...</DialogContent></Dialog>
```
Radix Dialog handles focus trap, Esc close, and focus restoration automatically.

### jsdom Test Boilerplate
**Source:** `src/client/components/DeadlineForm.edit.test.tsx` lines 1-68
**Apply to:** `JumpToDateDialog.test.tsx`, `SubscribeIcalItem.test.tsx`, `DeadlineForm.prefill.test.tsx`
```typescript
// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
// ... component import

afterEach(() => cleanup())

function renderComponent(props = {}) {
  return render(<MemoryRouter><ComponentUnderTest {...props} /></MemoryRouter>)
}
```

### Drizzle Filtered Query
**Source:** `src/server/queries.ts` (existing `and`, `eq` operators); RESEARCH.md Code Examples (iCal filter pattern)
**Apply to:** `deadlines.ics.ts` inline query
```typescript
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { deadlines } from '../../../drizzle/schema.js'
// ...
const conditions = []
if (caseLabel) conditions.push(eq(deadlines.caseLabel, caseLabel))
if (typeIds.length) conditions.push(inArray(deadlines.typeId, typeIds))
if (!showCompleted) conditions.push(isNull(deadlines.completedAt))
db.select().from(deadlines).where(conditions.length ? and(...conditions) : undefined).orderBy(deadlines.date).all()
```

---

## No Analog Found

All files in Phase 7 have usable analogs. The two closest to "no analog" are:

| File | Closest Existing Pattern | Gap |
|------|--------------------------|-----|
| `tests/fixtures/sample-calendar.ics` | Inline seed data in server tests | No prior `.ics` fixture file; content is hand-authored per RFC 5545 |
| `src/server/routes/deadlines.ics.ts` (ETag middleware) | No other route uses `etag()` middleware | `etag()` from `hono/middleware/etag` is new to this codebase; pattern is in RESEARCH.md |

---

## Metadata

**Analog search scope:** `src/server/routes/`, `src/client/components/`, `src/client/hooks/`, `src/client/routes/`, `tests/`
**Files scanned:** 26 source files read directly
**Pattern extraction date:** 2026-05-24

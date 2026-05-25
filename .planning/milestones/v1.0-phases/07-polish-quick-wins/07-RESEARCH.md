# Phase 7: Polish & Quick Wins — Research

**Researched:** 2026-05-24
**Domain:** iCal generation (RFC 5545), FullCalendar v6 density/navigation APIs, react-day-picker v10 Dialog integration, React state lifting for duplicate
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**iCal Feed (POLISH-01)**
- Library: `ics` npm package. Sync API, small (~10KB), RFC 5545 compliant.
- Route: `GET /api/deadlines.ics` mounted on existing `deadlinesRouter`. Returns `Content-Type: text/calendar; charset=utf-8` with `Content-Disposition: inline; filename="case-calendar.ics"`.
- Query params: `?case=<exact label>` and `?type=<csv of typeIds>`. Both optional, AND semantics.
- Completed deadlines excluded by default; opt-in via `?showCompleted=1`.
- VEVENT shape: all-day `DTSTART;VALUE=DATE:YYYYMMDD`, `DTEND;VALUE=DATE:YYYYMMDD` (next day). `SUMMARY:{caseLabel} — {typeName}`. `DESCRIPTION:{description}` only when non-empty.
- UID: `{deadlineId}@case-calendar.local`
- Timestamps: `DTSTAMP` = now (UTC); `LAST-MODIFIED` = deadline.updatedAt; `CREATED` = deadline.createdAt.
- Caching: SHA1 ETag; honor `If-None-Match` → 304.
- Subscription URL surfacing: small "Subscribe (iCal)" item in existing settings panel; copies `webcal://localhost:3747/api/deadlines.ics`.

**Jump-to-Date Shortcut (POLISH-02)**
- Trigger: `g` added to `useKeyboardShortcuts` (KBD-08 typing guard already applies).
- Picker UI: new `JumpToDateDialog` component — shadcn `Dialog` wrapping shadcn `Calendar`.
- Open state: `[jumpDialogOpen, setJumpDialogOpen]` in `App.tsx`.
- On date select: close dialog, call `calendarRef.current?.jumpToDate(isoDateStr)` via new method on `CalendarViewHandle`. Inside CalendarView: `getApi().gotoDate(isoDateStr)`.
- Flash: CSS keyframes `fc-date-flash` on `[data-date]` cell for 1.5s; amber color matches today-cell.
- No free-text. Picker only.

**Density Badge (POLISH-03)**
- FC config: `dayMaxEvents={true}` (not a number — dynamic height measurement).
- `moreLinkContent`: custom render prop returning `<span class="density-badge">+{N}</span>`.
- `moreLinkClick`: keep FC default (`'popover'`).
- CSS: extend `calendar.css` with `.fc-more-link` reset + `.density-badge` classes + `@keyframes fc-date-flash`.

**Quick-Duplicate (POLISH-04)**
- UI: "Duplicate" button in `EventPopover` + row action in `DeadlinesTable`.
- Behavior: lift `duplicateSource: Deadline | null` state to `App.tsx`; pass `prefillValues` to `DeadlineForm`.
- New prop: `prefillValues?: Partial<DeadlineCreate>` on `DeadlineForm`. Effect: setValue each field + scroll + focus caseLabel. Is CREATE mode (no id → POST, not PATCH).
- Conflict: when both `prefillValues` and `deadline` are passed, `deadline` wins.

### Claude's Discretion

- Exact NSSM/Hono content-encoding for ICS body — recommend uncompressed (size is small).
- Whether to commit `.ics` test fixtures in `tests/fixtures/` — recommend yes for snapshot stability.
- Whether duplicate icon is Lucide `Copy` glyph or text — recommend `Copy` glyph + aria-label.
- Whether `fc-date-flash` is CSS animation or sequential class add/remove — recommend CSS keyframes.
- Whether to add "Subscribe" in wallpaper route — recommend NOT.

### Deferred Ideas (OUT OF SCOPE)

- Free-text date parsing in jump-to-date (Phase 11)
- VTODO export for completed deadlines
- Per-case .ics feeds as separate routes
- Drag-to-duplicate on calendar pills
- Bulk duplicate

</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| POLISH-01 | iCal/webcal feed at `GET /api/deadlines.ics`; filtered by case/type; subscribable from Outlook/Apple Calendar | `ics` 3.12.0 verified; `createEvents` API, all-day format, ETag via Hono `etag` middleware, filter implementation via Drizzle `and`/`inArray`/`isNull` |
| POLISH-02 | `g` keyboard shortcut opens date picker; Enter/click jumps calendar to that date | `useKeyboardShortcuts` extension pattern verified; `CalendarViewHandle` forwardRef pattern; FC `gotoDate(DateInput)` accepts ISO string; react-day-picker v10 `onSelect` callback signature verified |
| POLISH-03 | Same-day density badge on calendar cells for overflow events | FC `dayMaxEvents:true` behavior verified; `MoreLinkContentArg` type confirmed: `{ num, text, shortText, view }` — date NOT available in content arg (critical finding); workaround documented |
| POLISH-04 | Quick-duplicate from EventPopover + DeadlinesTable row → prefill DeadlineForm | `DeadlineForm` effect pattern verified from existing edit-mode code; `Deadline` type has all needed fields; `DeadlineRow` hover-reveal button pattern verified |

</phase_requirements>

---

## Summary

Phase 7 ships four orthogonal convenience features on an already-stable codebase. All four have clear extension points in the existing architecture: the iCal handler extends the `deadlinesRouter`, the `g` shortcut extends `useKeyboardShortcuts`, density badge extends the FC instance config, and duplicate extends `DeadlineForm`'s existing edit-mode effect pattern.

**Critical technical finding:** The `MoreLinkContentArg` TypeScript type (verified directly from installed `@fullcalendar/core` node_modules) has `{ num, text, shortText, view }` — **no `date` property**. The UI-SPEC's planned `<DensityBadge count={arg.num} date={arg.date} />` will fail to compile. The date for aria-label must be obtained via `moreLinkDidMount` reading `el.closest('[data-date]')?.getAttribute('data-date')`, or the `aria-label` can be simplified to `+{N} more` without a date. The `MoreLinkArg` (click handler) DOES have `date: Date`, but that is only for `moreLinkClick`.

The `ics` package (v3.12.0, slopcheck: OK, 12 years old) is the correct library. Its sync `createEvents` API fits Hono's synchronous handler style. All-day event format is confirmed correct: pass `[year, month, day]` arrays to `start` and `end`. CRLF line endings are verified — the package outputs `\r\n` natively.

SQLite `CURRENT_TIMESTAMP` stores UTC as `'YYYY-MM-DD HH:MM:SS'`. Converting to unix milliseconds for `ics` `lastModified`/`created` fields: `new Date(sqliteTs.replace(' ', 'T') + 'Z').getTime()` — verified correct via live test.

Hono has a **built-in `etag` middleware** (`hono/middleware/etag`) that computes SHA-1, sets `ETag` header, and returns 304 on `If-None-Match` match. Apply it per-route to the `.ics` handler rather than globally.

**Primary recommendation:** Follow CONTEXT.md decisions verbatim. The one required deviation from UI-SPEC: `DensityBadge` cannot receive `arg.date` from `moreLinkContent` — use `moreLinkDidMount` to set `aria-label` imperatively on the containing element, or simplify the aria-label to not include the date string.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| iCal generation (`/api/deadlines.ics`) | API / Backend (Hono) | — | Server owns data; calendar apps fetch directly; no client involvement |
| iCal filtering (case/type/showCompleted) | API / Backend | — | Filtering must happen server-side; client filter state is not accessible to external subscribers |
| ETag / 304 caching | API / Backend (Hono middleware) | — | HTTP caching is a server concern |
| Subscription link copy (webcal://) | Browser / Client (React) | — | Clipboard API is browser-only; link is static (no API call needed) |
| `g` shortcut dispatch | Browser / Client (useKeyboardShortcuts) | — | Keyboard events are browser-level |
| JumpToDateDialog rendering | Browser / Client (React) | — | Pure UI; no server interaction needed |
| FC navigation (`gotoDate`) | Browser / Client (CalendarView imperative handle) | — | FC instance is client-side only |
| Day-cell flash animation | Browser / Client (CSS + DOM) | — | Pure CSS keyframe; no server interaction |
| Density badge rendering | Browser / Client (FC moreLinkContent) | — | FC renders inside React component |
| Duplicate prefill | Browser / Client (App.tsx state + DeadlineForm) | — | Data already in client cache; prefill doesn't need a new fetch |
| Duplicate create (save) | API / Backend | Browser / Client (TanStack mutation) | Same POST `/api/deadlines` endpoint used for create; no new route needed |

---

## Standard Stack

### Core (all already installed — no new packages except `ics`)

| Library | Installed Version | Purpose | Phase 7 Usage |
|---------|------------------|---------|---------------|
| `ics` | 3.12.0 (NEW) | RFC 5545 iCal generation | `createEvents` sync API in `deadlines.ics.ts` handler |
| `hono` | 4.12.21 | HTTP API + etag middleware | `etag` middleware for 304 caching; `c.body()` for iCal response |
| `drizzle-orm` | 0.45.2 | Filtered DB queries | `and`, `inArray`, `isNull`, `eq` for iCal server-side filter |
| `react-day-picker` | 10.0.1 | Date picker in JumpToDateDialog | `mode="single"`, `onSelect: OnSelectHandler<Date>` |
| `@fullcalendar/core` | 6.1.20 | Calendar navigation | `getApi().gotoDate(isoString)` on CalendarView handle |
| `date-fns` | 4.2.1 | Date formatting for aria-labels | `format(parseLocalDate(str), 'MMMM d, yyyy')` |
| `node:crypto` | built-in | SHA1 for manual ETag (fallback) | `crypto.createHash('sha1').update(body).digest('hex')` |

### Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `ics` | npm | 12 yrs (created 2014-10-25) | ~350K/month (moderate) | github.com/adamgibbons/ics | OK | Approved |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

`ics` 3.12.0 was published 2026-04-23. No postinstall script. TypeScript types bundled in `index.d.ts` — no `@types/ics` needed.

**Installation:**
```bash
npm install ics
```
(Already appears to be installed per package.json — `ics` was added. Verify with `npm list ics`.)

---

## Architecture Patterns

### System Architecture Diagram

```
External calendar client (Outlook/Apple Calendar)
  │  GET webcal://localhost:3747/api/deadlines.ics
  │  (webcal:// is rewritten to http:// by client before fetch)
  ▼
Hono server (127.0.0.1:3747)
  │  GET /api/deadlines.ics?case=X&type=1,2&showCompleted=1
  │
  ├─ etag middleware wraps response
  │    ├─ compute SHA-1 of body
  │    ├─ compare to If-None-Match
  │    └─ return 304 (no body) or 200 (with body)
  │
  ├─ deadlines.ics handler
  │    ├─ parse query params (case, type csv, showCompleted)
  │    ├─ Drizzle query: getAllDeadlines() filtered with and()/inArray()/isNull()
  │    ├─ getAllDeadlineTypes() for typeName lookup
  │    ├─ map rows to EventAttributes[]
  │    │    start: [y,m,d], end: [y,m,d+1]
  │    │    uid: `${id}@case-calendar.local`
  │    │    lastModified/created: unix ms from SQLite timestamp
  │    └─ createEvents(events, headerAttrs) → VCALENDAR string
  │
  └─ Response: Content-Type: text/calendar; charset=utf-8

React frontend
  │
  ├─ useKeyboardShortcuts: case 'g' → setJumpDialogOpen(true)
  │
  ├─ JumpToDateDialog (Dialog + Calendar, mode="single")
  │    └─ onSelect: Date → toISODateString(date) → onDateSelect(isoStr)
  │         → close dialog
  │         → calendarRef.current.jumpToDate(isoStr)
  │              → getApi().gotoDate(isoStr)
  │              → setTimeout(0) → querySelector('[data-date]') → add fc-date-flash class
  │
  ├─ CalendarView
  │    ├─ dayMaxEvents={true} (dynamic height-based limit)
  │    ├─ moreLinkContent={(arg) => <DensityBadge count={arg.num} />}
  │    │    (NOTE: arg.date NOT available in moreLinkContent — see Pitfall 1)
  │    └─ moreLinkClick="popover" (FC default popover)
  │
  ├─ EventPopover: Duplicate Deadline button → onDuplicate(deadlineId)
  ├─ DeadlineRow: Duplicate icon button → onDuplicate(deadline.id)
  │
  └─ App.tsx: setDuplicateSource(deadline)
       → DeadlineForm receives prefillValues={...}
            → useEffect: setValue each field → scroll → focus caseLabel
            → form submits as POST (new deadline, not PATCH)

  SubscribeIcalItem (in settings panel)
  └─ Copy button → navigator.clipboard.writeText('webcal://localhost:3747/api/deadlines.ics')
       → swap Copy icon to Check for 2s (or show error URL for 5s)
```

### Recommended Project Structure

```
src/
├─ server/
│  └─ routes/
│     ├─ deadlines.ts          (modified: mount ICS handler)
│     ├─ deadlines.ics.ts      (NEW: ICS handler module)
│     └─ deadlines.ics.test.ts (NEW: vitest, no jsdom)
├─ client/
│  ├─ components/
│  │  ├─ JumpToDateDialog.tsx   (NEW)
│  │  ├─ JumpToDateDialog.test.tsx (NEW, jsdom)
│  │  ├─ SubscribeIcalItem.tsx  (NEW, in settings/)
│  │  ├─ DeadlineForm.tsx       (modified: prefillValues prop)
│  │  ├─ calendar/
│  │  │  ├─ CalendarView.tsx    (modified: dayMaxEvents, moreLinkContent, jumpToDate)
│  │  │  ├─ DensityBadge.tsx   (NEW or inline in CalendarView)
│  │  │  ├─ EventPopover.tsx    (modified: Duplicate button)
│  │  │  └─ calendar.css        (modified: fc-more-link reset, fc-date-flash keyframes)
│  │  ├─ list/
│  │  │  └─ DeadlineRow.tsx     (modified: Duplicate row action)
│  │  └─ help/
│  │     └─ ShortcutsDialog.tsx (modified: add g row)
│  ├─ hooks/
│  │  └─ useKeyboardShortcuts.ts (modified: add onJumpToDate handler)
│  └─ App.tsx                   (modified: jumpDialogOpen, duplicateSource state)
└─ tests/fixtures/
   └─ sample-calendar.ics       (NEW: snapshot test fixture)
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| iCal string generation | Custom VCALENDAR formatter | `ics` 3.12.0 | Line folding (75-octet RFC 5545 §3.1), CRLF, escaping commas/semicolons — all handled; confirmed by live test |
| ETag computation + 304 | Manual `crypto.createHash` + header check | Hono `etag` middleware | Built into Hono 4.x; handles weak ETags, `If-None-Match` multi-value parsing, retains required 304 headers |
| Date-picker dialog | Custom calendar grid | shadcn `Calendar` (react-day-picker v10) | Already installed; keyboard navigation, focus management, and accessibility are built in |
| Focus trapping in dialog | Custom focus trap | Radix `Dialog` (via shadcn) | Already installed; Radix Dialog handles focus trap and focus restoration automatically |
| Clipboard write state machine | Custom timeout logic | Inline `useState` + `setTimeout` in `SubscribeIcalItem` | Simple enough to hand-write; no library needed |

**Key insight:** The `ics` package removes a complex surface area. Verified via live test: it correctly outputs `DTSTART;VALUE=DATE:YYYYMMDD` for all-day events, escapes commas/semicolons in SUMMARY/DESCRIPTION, uses CRLF line endings, and folds long lines at 75 octets.

---

## Critical Findings (Verified)

### Finding 1: MoreLinkContentArg Does NOT Have `date`

**Verified from installed `@fullcalendar/core` types** (`node_modules/@fullcalendar/core/internal-common.d.ts`):

```typescript
interface MoreLinkContentArg {
  num: number;
  text: string;
  shortText: string;
  view: ViewApi;
  // NO `date` property
}
```

The UI-SPEC (07-UI-SPEC.md line 259) plans `<DensityBadge count={arg.num} date={arg.date} />` — this will produce a TypeScript error because `arg.date` does not exist on `MoreLinkContentArg`.

**`MoreLinkArg`** (the click handler type) DOES have `date: Date` — but that is only available in `moreLinkClick`, not in `moreLinkContent`.

**Required adjustment:** `DensityBadge` cannot receive `date` from `moreLinkContent`. Options:
1. **Preferred (simplest):** Omit the date from the `aria-label` — use `aria-label="+{N} more"`. FC's day-cell structure already provides location context for screen readers via the surrounding grid.
2. **Alternative:** Use `moreLinkDidMount` (receives `{ ...MoreLinkContentArg, el: Element }`) to imperatively set `aria-label` on `el` by calling `el.closest('[data-date]')?.getAttribute('data-date')` after mount.

Option 1 is simpler and avoids DOM traversal in a test environment. The planner should document this deviation from the UI-SPEC's exact aria-label format.

---

### Finding 2: `gotoDate` Accepts ISO String Directly

**Verified from `@fullcalendar/core` types:**
```typescript
gotoDate(zonedDateInput: DateInput): void;
// where DateInput = Date | string | number | number[]
```

Passing `isoDateStr` (e.g., `'2026-06-15'`) to `getApi().gotoDate(isoDateStr)` works correctly — no `new Date(str)` conversion needed. This is SAFE-03-safe.

---

### Finding 3: `ics` All-Day Format Verified Correct

**Verified via live execution:**
- `start: [2026, 6, 15]`, `end: [2026, 6, 16]` → outputs `DTSTART;VALUE=DATE:20260615` / `DTEND;VALUE=DATE:20260616`
- CRLF: confirmed (`\r\n` throughout)
- Comma/semicolon escaping: `\,` and `\;` — confirmed in DESCRIPTION and SUMMARY
- `createEvents` sync overload returns `{ error, value }` — fits Hono's synchronous style

---

### Finding 4: SQLite Timestamp → `ics` Conversion Pattern

SQLite `CURRENT_TIMESTAMP` stores UTC as `'YYYY-MM-DD HH:MM:SS'`. The `ics` package when passed a **number (unix milliseconds)** as `lastModified`/`created` outputs correct UTC times.

**Correct conversion pattern (verified):**
```typescript
function sqliteTimestampToUnixMs(ts: string): number {
  return new Date(ts.replace(' ', 'T') + 'Z').getTime()
}
// Example: '2026-05-23 10:30:00' → 1779532200000 → LAST-MODIFIED:20260523T103000Z
```

Passing an array `[year, month, day, hour, minute]` to `ics` treats it as **local time** and converts to UTC — this would produce wrong output when `TZ=America/Los_Angeles`. Use unix milliseconds instead.

---

### Finding 5: Hono Built-in `etag` Middleware

**Verified from installed `hono/dist/middleware/etag`:**
- Computes SHA-1 of response body using Web Crypto (`crypto.subtle.digest`)
- Handles `If-None-Match` multi-value header parsing
- Returns 304 with required headers (`cache-control`, `content-location`, `date`, `etag`, `expires`, `vary`)
- Import: `import { etag } from 'hono/middleware/etag'`
- Apply as per-route middleware before the handler

```typescript
// deadlines.ics.ts
import { etag } from 'hono/middleware/etag'

deadlinesRouter.get('/deadlines.ics', etag(), (c) => {
  // handler
})
```

**Note:** Hono's etag middleware uses Web Crypto (`crypto.subtle`) — this is async but the middleware handles it transparently. The Hono handler itself can remain synchronous.

---

### Finding 6: react-day-picker v10 `onSelect` Signature

**Verified from installed `react-day-picker@10.0.1` types:**

```typescript
type OnSelectHandler<T> = (
  selected: T,
  triggerDate: Date,
  modifiers: Modifiers,
  e: React.MouseEvent | React.KeyboardEvent
) => void;

// For mode="single": onSelect?: OnSelectHandler<Date | undefined>
```

The first argument (`selected`) is a `Date` object (or `undefined` if deselected). This is a `Date` at the clicked day (time component is midnight local). To get the ISO string: `toISODateString(selected)` using the existing `toISODateString` helper (which uses `date.getFullYear()`, `.getMonth()`, `.getDate()` — local time). This is SAFE-03-compliant: `toISODateString` does not call `new Date(string)`.

```typescript
// In JumpToDateDialog:
<Calendar
  mode="single"
  onSelect={(date) => {
    if (date) {
      onDateSelect(toISODateString(date))
    }
  }}
/>
```

---

### Finding 7: Webcal:// on Localhost — Plain HTTP Works

`webcal://` is a protocol hint that Apple Calendar and Outlook rewrite to `http://` before fetching. The actual transport is plain HTTP. Localhost (127.0.0.1) over plain HTTP is accepted by both Outlook and Apple Calendar for local subscriptions.

HTTPS is only required when the endpoint is on a public domain. For localhost:3747 (the v1 use case), plain HTTP works. The SAFE-07 loopback binding (127.0.0.1 only) means the subscription only works from the local machine — correct for Phase 1.

**Subscription link to surface:** `webcal://localhost:3747/api/deadlines.ics`
When the user adds this to Apple Calendar or Outlook, the client fetches `http://localhost:3747/api/deadlines.ics`. [ASSUMED — authoritative Apple/Outlook documentation not found; based on community consensus and webcal protocol definition]

---

## Common Pitfalls

### Pitfall 1: `MoreLinkContentArg.date` Does Not Exist
**What goes wrong:** TypeScript compile error: `Property 'date' does not exist on type 'MoreLinkContentArg'`. UI-SPEC plans `arg.date` in `moreLinkContent` but FC's type has no such property.
**Why it happens:** `date` is on `MoreLinkArg` (click handler), not `MoreLinkContentArg` (render hook).
**How to avoid:** Don't pass `date` to DensityBadge from moreLinkContent. Use simplified aria-label or moreLinkDidMount for DOM-based date retrieval.
**Warning signs:** TypeScript error during compilation.

### Pitfall 2: SQLite Timestamp Arrays Shift by TZ Offset in `ics`
**What goes wrong:** `ics` treats `[year, month, day, hour, minute]` arrays as **local time**, then converts to UTC for output. With `TZ=America/Los_Angeles`, passing `[2026, 5, 23, 10, 30]` (a UTC value) outputs `20260523T173000Z` (wrong — shifted by 7 hours).
**Why it happens:** `ics` uses `Date` constructor with local timezone for array form.
**How to avoid:** Always pass unix milliseconds (number) for `lastModified` and `created`. Use `new Date(sqliteTs.replace(' ', 'T') + 'Z').getTime()`.
**Warning signs:** Timestamps in `.ics` output are hours off from expected UTC value.

### Pitfall 3: `gotoDate` with `new Date(isoString)` Causes SAFE-03 Violation
**What goes wrong:** Calling `getApi().gotoDate(new Date(isoDateStr))` violates SAFE-03. At midnight DST boundaries, `new Date('2026-11-01')` evaluates to `2026-10-31T23:00:00` in America/Los_Angeles, jumping to the wrong month.
**Why it happens:** `Date(string)` parses ISO dates as UTC midnight, not local midnight.
**How to avoid:** Pass the ISO string directly: `getApi().gotoDate(isoDateStr)`. FC accepts `string` as `DateInput`. Verified from TypeScript types: `type DateInput = Date | string | number | number[]`.
**Warning signs:** Calendar navigates to wrong month when `g` is used on dates near DST boundaries.

### Pitfall 4: Flash Class Added Before Month Navigation Renders
**What goes wrong:** `querySelector('[data-date="${isoDateStr}"]')` returns `null` because FC hasn't re-rendered the new month yet.
**Why it happens:** `gotoDate` triggers a state update; DOM reflects new month only after React paint.
**How to avoid:** Use `setTimeout(0, ...)` before the DOM query. This yields to the event loop after `gotoDate` triggers the FC re-render. The UI-SPEC (line 354) documents this explicitly.
**Warning signs:** No flash animation; `classList.add` silently fails on null element.

### Pitfall 5: Hono `etag` Middleware Applied Globally Breaks Non-Cacheable Routes
**What goes wrong:** Applying `etag()` globally would hash all API JSON responses and issue ETags for mutation endpoints (POST, PATCH, DELETE). This is incorrect — ETags on mutation responses mislead clients.
**Why it happens:** Developers apply `etag()` at the app or router level.
**How to avoid:** Apply `etag()` as route-level middleware only on `GET /deadlines.ics`.
**Warning signs:** POST/PATCH/DELETE responses start returning `ETag` headers.

### Pitfall 6: `prefillValues` Effect Fires When `deadline` Is Also Set
**What goes wrong:** Both `deadline` (edit mode) and `prefillValues` effects could fight each other if both are set, producing unpredictable field values.
**Why it happens:** Independent `useEffect`s both call `setValue`.
**How to avoid:** Effect for `prefillValues` must guard `if (isEdit) return` — same guard pattern as `selectedDate` effect in the existing code. Conflict resolution: `deadline` wins (as locked in CONTEXT.md).
**Warning signs:** Edit form fields briefly flash duplicate values then settle.

### Pitfall 7: Duplicate Row Button Hidden From Keyboard Users
**What goes wrong:** `opacity-0 group-hover:opacity-100` hides the Duplicate button from keyboard users who Tab to it.
**Why it happens:** CSS opacity-based reveal only responds to hover state.
**How to avoid:** Add `focus-visible:opacity-100` alongside `group-hover:opacity-100` (documented in UI-SPEC accessibility checklist).
**Warning signs:** Tab order reaches the button but it remains invisible and no focus ring appears.

### Pitfall 8: iCal Query Param `type` Filter Expects Integers, Receives Strings
**What goes wrong:** URL query params are always strings. `?type=1,2,3` arrives as `'1,2,3'`; splitting and using as integers requires explicit `parseInt`.
**Why it happens:** Hono `c.req.query()` returns `string | undefined`.
**How to avoid:** Parse with `type.split(',').map(s => parseInt(s, 10)).filter(n => !isNaN(n))`. An empty or all-NaN array → no type filter applied.
**Warning signs:** Type filter silently returns no events (inArray with strings against integer column).

---

## Code Examples

### iCal Handler — Core Pattern
```typescript
// src/server/routes/deadlines.ics.ts
// Source: ics package README (github.com/adamgibbons/ics) + live test verification
import { createEvents } from 'ics'
import type { EventAttributes } from 'ics'
import { createHash } from 'node:crypto'
import { getAllDeadlines, getAllDeadlineTypes } from '../queries.js'

// Verified: ics treats number (unix ms) as UTC. SQLite CURRENT_TIMESTAMP is UTC.
function sqliteTimestampToUnixMs(ts: string): number {
  return new Date(ts.replace(' ', 'T') + 'Z').getTime()
}

export function buildIcsHandler(/* Hono context arg typed separately */) {
  const deadlines = getAllDeadlines()     // filter applied before this in handler
  const types = getAllDeadlineTypes()
  const typeMap = new Map(types.map(t => [t.id, t.name]))

  const events: EventAttributes[] = deadlines.map(d => ({
    uid: `${d.id}@case-calendar.local`,
    start: d.date.split('-').map(Number) as [number, number, number],
    end: (() => {
      // DTEND is next day per RFC 5545 half-open interval
      const [y, m, day] = d.date.split('-').map(Number)
      const next = new Date(y, m - 1, day + 1) // local time OK — just arithmetic
      return [next.getFullYear(), next.getMonth() + 1, next.getDate()] as [number, number, number]
    })(),
    title: `${d.caseLabel} — ${typeMap.get(d.typeId) ?? 'Unknown'}`,
    ...(d.description?.trim() ? { description: d.description } : {}),
    status: 'CONFIRMED',
    lastModified: sqliteTimestampToUnixMs(d.updatedAt),
    created: sqliteTimestampToUnixMs(d.createdAt),
  }))

  const { error, value } = createEvents(events, {
    calName: 'Case Calendar',
    method: 'PUBLISH',
    productId: '-//Case Calendar//Deadlines//EN',
  })

  if (error || !value) throw new Error('iCal generation failed')
  return value
}
```

### Hono Route with `etag` Middleware
```typescript
// Source: hono/dist/types/middleware/etag/index.d.ts — verified from node_modules
import { etag } from 'hono/middleware/etag'

deadlinesRouter.get('/deadlines.ics', etag(), (c) => {
  // ... handler body
  return c.body(icsString, 200, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="case-calendar.ics"',
  })
})
```

### Drizzle Filter Pattern for iCal
```typescript
// Source: Drizzle ORM docs pattern; operators verified present: and, inArray, isNull, eq
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { deadlines } from '../../drizzle/schema.js'

function getIcsDeadlines(opts: {
  caseLabel?: string
  typeIds?: number[]
  showCompleted?: boolean
}) {
  const conditions = []
  if (opts.caseLabel) conditions.push(eq(deadlines.caseLabel, opts.caseLabel))
  if (opts.typeIds?.length) conditions.push(inArray(deadlines.typeId, opts.typeIds))
  if (!opts.showCompleted) conditions.push(isNull(deadlines.completedAt))

  return db
    .select()
    .from(deadlines)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(deadlines.date)
    .all()
}
```

### CalendarViewHandle Extension (jumpToDate)
```typescript
// Source: existing CalendarView.tsx forwardRef pattern (verified)
export interface CalendarViewHandle {
  jumpToToday: () => void
  jumpToDate: (isoDateStr: string) => void   // NEW — gotoDate accepts string per DateInput type
}

// Inside useImperativeHandle:
useImperativeHandle(ref, () => ({
  jumpToToday: () => { calendarApiRef.current?.getApi().today() },
  jumpToDate: (isoDateStr: string) => {
    calendarApiRef.current?.getApi().gotoDate(isoDateStr) // string is valid DateInput
  },
}), [])
```

### JumpToDateDialog `onSelect` Pattern
```typescript
// Source: react-day-picker v10 OnSelectHandler type verified from node_modules
import { toISODateString } from '@/shared/lib/date.js'

<Calendar
  mode="single"
  onSelect={(date) => {
    if (date) {
      // toISODateString uses getFullYear/getMonth/getDate — SAFE-03 compliant
      onDateSelect(toISODateString(date))
    }
  }}
/>
```

### fc-date-flash Implementation (setTimeout Pattern)
```typescript
// Source: UI-SPEC §3 fc-date-flash Trigger Sequence
// setTimeout(0) ensures FC has rendered the new month before DOM query
function jumpToDate(isoDateStr: string) {
  calendarApiRef.current?.getApi().gotoDate(isoDateStr)
  setTimeout(() => {
    const cell = document.querySelector(`[data-date="${isoDateStr}"]`)
    if (!cell) return
    cell.classList.remove('fc-date-flash') // reset in case of rapid re-trigger
    void (cell as HTMLElement).offsetHeight  // force reflow so animation restarts
    cell.classList.add('fc-date-flash')
    setTimeout(() => cell.classList.remove('fc-date-flash'), 1500)
  }, 0)
}
```

### DensityBadge — Correct Signature (no `date` from moreLinkContent)
```typescript
// Source: @fullcalendar/core MoreLinkContentArg type (verified from node_modules)
// DEVIATION FROM UI-SPEC: arg.date is NOT available in moreLinkContent
// aria-label simplified to not include date string

interface DensityBadgeProps {
  count: number
  // date: Date  ← NOT available from moreLinkContent arg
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

// Usage in CalendarView:
// moreLinkContent={(arg) => <DensityBadge count={arg.num} />}
```

### DeadlineForm `prefillValues` Effect Pattern
```typescript
// Source: existing deadline prop effect in DeadlineForm.tsx (verified pattern match)
// prefillValues effect mirrors selectedDate effect (line 135-143 in DeadlineForm.tsx)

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
}, [prefillValues])  // stable reference from App.tsx useState setter
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `ics` v2.x callback-only API | `ics` v3.x sync `{ error, value }` return + async `createEventsAsync` | v3.0 | Sync overload fits Hono's synchronous handler; no Promise chain needed |
| FC `dayMaxEventRows: 3` (hard limit) | `dayMaxEvents: true` (dynamic height-based) | FC 5.x | No fixed number; FC measures available cell height — correct for variable-height calendar rows |
| MoreLinkContent render props in FC 4.x | Same in FC 6.x — `MoreLinkContentArg` shape unchanged | FC 5.0 | Shape stable; `num`, `text`, `shortText`, `view` only |
| react-day-picker v8 `onDayClick` | react-day-picker v10 `onSelect: OnSelectHandler<Date>` | v9.0 | Different callback signature; `selected` is first arg (not `day`); see type above |

**Deprecated/outdated:**
- `ics.createEvent` callback form: still supported but the sync overload (no callback) is simpler for server handlers. Use the sync return form.
- `dayMaxEventRows` vs `dayMaxEvents`: both exist; `dayMaxEvents: true` is the correct setting for height-responsive behavior per CONTEXT.md decision.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `webcal://` rewritten to `http://` by Outlook/Apple Calendar; plain HTTP on localhost is accepted | Webcal Finding, Pitfall section | If Outlook/Apple Calendar requires HTTPS even for localhost, subscription would fail; workaround: document that user can paste `http://localhost:3747/api/deadlines.ics` directly into "Subscribe to Calendar" dialog |
| A2 | The `[data-date]` attribute on FC day cells is a stable API (not a private implementation detail) | Flash animation code example | If FC removes `[data-date]` in a minor release, flash animation silently fails; low risk for FC 6.x patch releases |
| A3 | `@fullcalendar/core` types in the installed `node_modules` reflect the actual runtime behavior of `MoreLinkContentArg` | MoreLinkContentArg finding | Low risk; TypeScript types match implementation for stable APIs in FC 6.x |

**If this table is empty:** All claims were verified. Three assumptions remain, all LOW risk.

---

## Open Questions (RESOLVED)

> Both questions below were resolved during planning. Plan 03 uses the simplified DensityBadge `aria-label` (count-only) per the MoreLinkContentArg type constraint; Plan 01 uses `toMatchFileSnapshot()` with `tests/fixtures/sample-calendar.ics` for ICS-output fixture sync.



1. **Does the simplification of `aria-label` on DensityBadge satisfy accessibility?**
   - What we know: `MoreLinkContentArg` has no `date`; the badge can only say "+{N} more"
   - What's unclear: Whether a screen reader reading the FC grid would already announce the date from the day-cell header, making the date redundant in the badge
   - Recommendation: Accept simplified `aria-label="{N} more deadline{s}"`. FC renders the badge inside the day cell, which has implicit context from the `[data-date]` cell's own heading. If date-in-aria is required, use `moreLinkDidMount` approach.

2. **How does the `.ics` snapshot fixture stay in sync with code changes?**
   - What we know: Vitest does not have built-in snapshot-diffing for non-JSX content
   - What's unclear: Whether the planner should use `expect(value).toMatchFileSnapshot('tests/fixtures/sample-calendar.ics')` (Vitest 2.x feature) or `toMatchInlineSnapshot`
   - Recommendation: Use `expect(value).toMatchInlineSnapshot()` for the core shape test; commit `tests/fixtures/sample-calendar.ics` as a reference file for line-by-line assertions.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js crypto module | ETag SHA-1 (if not using Hono middleware) | ✓ | built-in | — |
| `ics` npm package | POLISH-01 iCal generation | ✓ | 3.12.0 | — |
| Hono `etag` middleware | POLISH-01 304 caching | ✓ | 4.12.21 | Manual crypto.createHash('sha1') |
| `@fullcalendar/core` `gotoDate` | POLISH-02 navigation | ✓ | 6.1.20 | — |
| react-day-picker `mode="single"` | POLISH-02 date picker | ✓ | 10.0.1 | — |
| shadcn `Dialog` | POLISH-02 modal | ✓ | installed | — |
| shadcn `Calendar` | POLISH-02 picker | ✓ | installed | — |
| navigator.clipboard.writeText | POLISH-01 copy link | ✓ (on localhost with Secure Context) | browser API | Show raw URL inline for 5s |

**Missing dependencies with no fallback:** None — all required packages already installed or being added.

**Clipboard API note:** `navigator.clipboard.writeText` requires a Secure Context (HTTPS or localhost). Since the app runs on `http://localhost:3747`, localhost qualifies as a Secure Context in all major browsers. The UI-SPEC already documents the fallback (show raw URL on failure).

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 |
| Config file | `vitest.config.ts` (root) |
| Quick run command | `cross-env TZ=America/Los_Angeles vitest run --reporter=verbose` |
| Full suite command | `cross-env TZ=America/Los_Angeles vitest run` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| POLISH-01 | `GET /api/deadlines.ics` returns valid VCALENDAR | integration | `vitest run src/server/routes/deadlines.ics.test.ts` | ❌ Wave 0 |
| POLISH-01 | Content-Type header is `text/calendar` | integration | same file | ❌ Wave 0 |
| POLISH-01 | `?case=X` filters to matching deadlines only | integration | same file | ❌ Wave 0 |
| POLISH-01 | `?type=1,2` filters to matching typeIds | integration | same file | ❌ Wave 0 |
| POLISH-01 | `?showCompleted=1` includes completed deadlines | integration | same file | ❌ Wave 0 |
| POLISH-01 | Default excludes completed deadlines | integration | same file | ❌ Wave 0 |
| POLISH-01 | ETag header present; If-None-Match → 304 | integration | same file | ❌ Wave 0 |
| POLISH-01 | UID format is `{id}@case-calendar.local` | unit (snapshot) | same file | ❌ Wave 0 |
| POLISH-01 | DTSTART;VALUE=DATE format (no time component) | unit (snapshot) | same file | ❌ Wave 0 |
| POLISH-01 | Long description folds at 75 octets | unit (snapshot) | same file | ❌ Wave 0 |
| POLISH-02 | `g` key opens JumpToDateDialog | unit (jsdom) | `vitest run src/client/components/JumpToDateDialog.test.tsx` | ❌ Wave 0 |
| POLISH-02 | Date select closes dialog and calls onDateSelect | unit (jsdom) | same file | ❌ Wave 0 |
| POLISH-02 | Esc closes without calling onDateSelect | unit (jsdom) | same file | ❌ Wave 0 |
| POLISH-03 | `dayMaxEvents={true}` set on FC instance | unit (CalendarView) | `vitest run src/client/components/calendar/CalendarView.density.test.tsx` | ❌ Wave 0 |
| POLISH-03 | DensityBadge renders `+{N}` for N hidden events | unit (jsdom) | same file | ❌ Wave 0 |
| POLISH-04 | Duplicate prefills all 4 fields verbatim (date, caseLabel, typeId, description) | unit (jsdom) | `vitest run src/client/components/DeadlineForm.prefill.test.tsx` | ❌ Wave 0 |
| POLISH-04 | Submit after prefill creates new row (POST, not PATCH) | unit (jsdom) | same file | ❌ Wave 0 |
| POLISH-04 | Cancel clears prefillValues | unit (jsdom) | same file | ❌ Wave 0 |
| POLISH-04 | When both `deadline` and `prefillValues` are set, `deadline` (edit mode) wins | unit (jsdom) | same file | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `vitest run [task-specific test file]`
- **Per wave merge:** `vitest run` (full suite)
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `src/server/routes/deadlines.ics.test.ts` — covers POLISH-01 integration tests
- [ ] `src/client/components/JumpToDateDialog.test.tsx` — covers POLISH-02
- [ ] `src/client/components/calendar/CalendarView.density.test.tsx` — covers POLISH-03
- [ ] `src/client/components/DeadlineForm.prefill.test.tsx` — covers POLISH-04
- [ ] `tests/fixtures/sample-calendar.ics` — reference fixture for iCal format snapshot
- [ ] `src/client/components/settings/SubscribeIcalItem.test.tsx` — clipboard copy states

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | Single-user, no auth in v1 |
| V3 Session Management | No | No sessions |
| V4 Access Control | Partial | iCal endpoint is GET-only, no mutation; loopback binding (SAFE-07) is the access boundary |
| V5 Input Validation | Yes | `?case=`, `?type=`, `?showCompleted=` query params must be sanitized before use in Drizzle query |
| V6 Cryptography | No | ETag is a cache hint, not a security control; SHA-1 via Hono middleware is acceptable for non-security use |

### Threat Model for Phase 7

| Surface | Threat | Mitigation |
|---------|--------|-----------|
| `GET /api/deadlines.ics?type=../../../etc/passwd` | Path traversal via query param | Drizzle `inArray` with integer-parsed typeIds rejects non-integer input automatically |
| `?case=<sql injection>` | SQL injection | Drizzle parameterized query; `eq(deadlines.caseLabel, caseLabel)` is parameterized |
| `?type=1,2,...,99999` (very long CSV) | DoS via large inArray | Limit typeIds array to 50 items max; extra items dropped |
| `navigator.clipboard.writeText` | XSS if webcal URL is user-controlled | URL is hardcoded in component JSDoc per SAFE-07; no user input in URL |
| iCal feed exposes all deadline data | Information disclosure to other local users | SAFE-07 loopback binding restricts to localhost; no auth needed in v1 (single user) |

**No new critical attack surfaces introduced.** The iCal endpoint is GET-only, read-only, contains no auth tokens, and is restricted to localhost by SAFE-07.

---

## Sources

### Primary (HIGH confidence)

- `node_modules/@fullcalendar/core/internal-common.d.ts` — `MoreLinkContentArg` type verified: `{ num, text, shortText, view }` — NO `date` property
- `node_modules/@fullcalendar/core/internal-common.d.ts` — `MoreLinkArg` (click handler) type: `{ date: Date, allDay, allSegs, hiddenSegs, jsEvent, view }`
- `node_modules/@fullcalendar/core/internal-common.d.ts` — `gotoDate(zonedDateInput: DateInput)` where `DateInput = Date | string | number | number[]`
- `node_modules/react-day-picker/dist/cjs/types/props.d.ts` — `OnSelectHandler<Date>` signature verified
- `node_modules/hono/dist/types/middleware/etag/index.d.ts` — built-in etag middleware with SHA-1 and 304 support
- `node_modules/ics/index.d.ts` — `EventAttributes`, `HeaderAttributes`, `createEvents` sync overload, `DateTime = DateArray | number | string`
- Live execution test — ics package: CRLF output confirmed; DTSTART;VALUE=DATE format confirmed; DESCRIPTION escaping confirmed; unix ms timestamp → correct UTC output confirmed
- Live execution test — SQLite timestamp conversion: `new Date(ts.replace(' ', 'T') + 'Z').getTime()` produces correct unix ms
- `node_modules/drizzle-orm/index.js` — `and`, `inArray`, `isNull`, `eq` all available

### Secondary (MEDIUM confidence)

- github.com/adamgibbons/ics README (fetched via gh API) — `createEvents` API, HeaderAttributes (`calName`, `method`, `productId`), all-day event array format, lastModified/created field types
- fullcalendar.io/docs/more-link-render-hooks — `moreLinkContent` arg: `{ num, text }` (consistent with type definitions)
- fullcalendar.io/docs/Calendar-gotoDate — accepts parsable Date format (consistent with type: `DateInput = Date | string | number | number[]`)

### Tertiary (LOW confidence)

- Community consensus: webcal:// rewrites to http:// for local subscription; localhost over plain HTTP accepted by Apple Calendar and Outlook (tagged `[ASSUMED]` — A1 in assumptions log)

---

## Metadata

**Confidence breakdown:**
- iCal generation (POLISH-01): HIGH — ics package live-tested; Hono etag middleware verified from types and source; Drizzle operators verified
- Jump-to-date (POLISH-02): HIGH — FC gotoDate signature verified; react-day-picker onSelect type verified; existing CalendarViewHandle pattern confirmed in source
- Density badge (POLISH-03): HIGH — MoreLinkContentArg type verified; critical deviation from UI-SPEC documented
- Quick-duplicate (POLISH-04): HIGH — DeadlineForm effect pattern verified from source; all types confirmed
- Webcal localhost behavior: LOW — tagged [ASSUMED]; no authoritative source found

**Research date:** 2026-05-24
**Valid until:** 2026-06-24 (stable APIs; ics, FC, and react-day-picker have low churn)

## Project Constraints (from CLAUDE.md)

- **SAFE-03**: Never pass date string to `new Date(str)`. Use `parseLocalDate()` for string→Date, `toISODateString()` for Date→string. Applies to: DensityBadge aria-label, JumpToDateDialog `onSelect` callback. `gotoDate(isoString)` passes string directly to FC — compliant.
- **Port locked at 3747** (SAFE-07): The webcal URL must hardcode `localhost:3747`. No dynamic port reading.
- **No new shadcn components**: All UI uses already-installed `dialog`, `calendar`, `button`, `popover` components.
- **Type colors from DB**: Duplicate prefill includes `typeId` (not a hex string). No hardcoded color constants.
- **Pessimistic save pattern**: Duplicate create must not reset form until server confirms 201. Existing `createMutation` already handles this.
- **GSD Workflow**: All file edits through GSD execute workflow.
- **No external network** (SAFE-09): iCal endpoint serves data from local DB only; no third-party API calls.
- **Tailwind v4**: CSS-first config, no JS config file. `bg-muted`, `text-muted-foreground`, `rounded-full`, etc. are all v4 compatible.

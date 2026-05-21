# Architecture Research

**Domain:** Self-hosted single-user legal deadline tracker (local webapp, Phase 1; remote + wallpaper + email in later phases)
**Researched:** 2026-05-20
**Confidence:** HIGH

---

## Standard Architecture

### System Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                          BROWSER (localhost:3000)                     │
│                                                                        │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────────────┐  │
│  │  Calendar Pane │  │   List Pane    │  │     Detail / Form      │  │
│  │  (react comp)  │  │  (react comp)  │  │      (react comp)      │  │
│  └───────┬────────┘  └───────┬────────┘  └──────────┬─────────────┘  │
│          └──────────────────┬┘                       │               │
│                             ▼                        │               │
│                    React Query cache                 │               │
│                   (in-memory, per tab)               │               │
└──────────────────────────────┬───────────────────────────────────────┘
                               │  HTTP (fetch / Server Actions)
┌──────────────────────────────▼───────────────────────────────────────┐
│                       NEXT.JS SERVER (Node.js)                        │
│                                                                        │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │  Route Handlers / Server Actions  (app/api/* + app/**/actions)  │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                               │                                        │
│  ┌────────────────────────────▼────────────────────────────────────┐  │
│  │              Data Layer  (lib/db.ts + lib/queries.ts)            │  │
│  │             Drizzle ORM  ──  better-sqlite3 driver               │  │
│  └────────────────────────────┬────────────────────────────────────┘  │
│                               │                                        │
│  ┌──────────────── Phase 2+ ──▼────────────────────────────────────┐  │
│  │  Background Workers (lib/workers/*)                              │  │
│  │    • wallpaper.ts  — runs Playwright, writes PNG, calls helper   │  │
│  │    • email.ts      — node-cron + nodemailer digest               │  │
│  └─────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────┬───────────────────────────────────────┘
                               │  libsql / better-sqlite3 (file I/O)
┌──────────────────────────────▼───────────────────────────────────────┐
│                     DATA LAYER  (deadlines.db)                        │
│                                                                        │
│  ┌─────────────┐  ┌───────────────┐  ┌──────────────────────────┐    │
│  │  deadlines  │  │  case_labels  │  │  (future: deadline_types) │    │
│  │   (table)   │  │  (view / tbl) │  │                           │    │
│  └─────────────┘  └───────────────┘  └──────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────┘

Phase 2+ additions (no Phase 1 changes required):

  Browser (phone/travel laptop)
       │
  Tailscale Serve (WireGuard mesh — tailnet-only, HTTPS)
       │
  Next.js Server (same process, same port — just now accessible to tailnet)
```

---

## Component Responsibilities

| Component | Responsibility | Implementation |
|---|---|---|
| Browser UI | Calendar/list/detail panes; form CRUD; filter state | Next.js App Router + React; React Query for client cache |
| Next.js Route Handlers | REST-ish API (`GET /api/deadlines`, `POST /api/deadlines`, etc.) | `app/api/**` — used by client-side fetch |
| Server Actions | Inline mutations from Server Components (form submit without round-trip) | `"use server"` functions co-located with forms |
| Data Layer | Type-safe query abstraction over SQLite | Drizzle ORM + better-sqlite3; one singleton `db` instance |
| SQLite file | Persistent store; WAL mode enabled at startup | `deadlines.db` in project root or `data/` |
| Wallpaper Worker (Phase 2+) | Screenshot `/wallpaper` route at 7680×2160; write PNG; call `wallpaper-set.ps1` | Playwright + node-cron; triggered on schedule or POST `/api/wallpaper/regenerate` |
| Email Worker (Phase 2+) | Build daily digest from upcoming deadlines; SMTP send | node-cron + nodemailer; reads same DB via Data Layer |
| Tailscale Serve (Phase 2+) | Expose localhost:3000 to tailnet with HTTPS | OS-level daemon; zero app-code changes required |

---

## Recommended Project Structure

```
case-calendar/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Root layout, ultrawide CSS vars
│   ├── page.tsx                  # Main three-pane view
│   ├── wallpaper/
│   │   └── page.tsx              # /wallpaper route — simplified, 7680×2160 CSS
│   └── api/
│       ├── deadlines/
│       │   └── route.ts          # GET (list/filter), POST (create)
│       ├── deadlines/[id]/
│       │   └── route.ts          # GET, PUT, DELETE
│       └── wallpaper/
│           └── regenerate/
│               └── route.ts      # POST — triggers wallpaper worker (Phase 2+)
├── lib/
│   ├── db.ts                     # Singleton better-sqlite3 + Drizzle instance; WAL pragma
│   ├── schema.ts                 # Drizzle table definitions (single source of truth)
│   ├── queries.ts                # Named query functions (getDeadlines, createDeadline, etc.)
│   └── workers/                  # Phase 2+ — not wired up in Phase 1
│       ├── wallpaper.ts
│       └── email.ts
├── components/
│   ├── CalendarPane.tsx
│   ├── ListPane.tsx
│   ├── DeadlineDetail.tsx
│   ├── DeadlineForm.tsx
│   └── FilterBar.tsx
├── hooks/
│   └── useDeadlines.ts           # React Query wrapper over /api/deadlines
├── types/
│   └── deadline.ts               # Shared TypeScript types (derived from Drizzle schema)
├── drizzle/
│   └── migrations/               # Drizzle Kit generated migration files
├── scripts/
│   └── wallpaper-set.ps1         # Phase 2+: PowerShell one-liner to apply PNG as wallpaper
├── drizzle.config.ts
└── data/
    └── deadlines.db              # SQLite file (gitignored)
```

**Structure rationale:**

- `lib/db.ts` is a single module — all DB access goes through it. This prevents multiple simultaneous better-sqlite3 connections from different modules, which causes WAL contention in a Node.js process.
- `lib/schema.ts` is the single source of truth for types. Drizzle's `$inferSelect` / `$inferInsert` utility types flow outward to `types/deadline.ts`, eliminating hand-maintained interfaces.
- `app/wallpaper/page.tsx` exists as a real route Phase 1 — a blank page is fine to stub it. The route being present from the start costs nothing and avoids a "new route introduces new CSS bugs" problem later.
- `lib/workers/` is stubbed as a directory with no wiring in Phase 1. Adding `node-cron` in Phase 2 is a new import in `lib/workers/email.ts`; zero Phase 1 files change.

---

## Architectural Patterns

### Pattern 1: Single Drizzle DB Singleton

**What:** Instantiate `better-sqlite3` and `drizzle` once at module scope in `lib/db.ts`. Export the `db` object. Every query module imports from there.

**When to use:** Always — this is not optional for better-sqlite3. The library is synchronous and not designed for multiple instances competing over the same file.

**Trade-offs:** No connection pooling complexity. The downside — one slow query blocks the event loop — is irrelevant at single-user scale with simple queries.

```typescript
// lib/db.ts
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';

const sqlite = new Database('./data/deadlines.db');
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });
```

### Pattern 2: Route Handlers for API, Server Actions for Inline Forms

**What:** Use Next.js Route Handlers (`app/api/**/route.ts`) for all data endpoints — these are the canonical REST interface that the React Query client calls. Use Server Actions only as thin wrappers for form-level mutations that benefit from progressive enhancement.

**When to use:** Route Handlers are the right choice here because React Query's invalidation pattern (`queryClient.invalidateQueries`) works cleanly against fetch-based endpoints. Server Actions are best for forms that must degrade without JavaScript — useful for the quick-add form.

**Trade-offs:** Slightly more code than pure Server Actions. Pays off because the wallpaper worker and email digest can call `/api/deadlines` over HTTP to get data without importing Next.js internals — clean separation.

### Pattern 3: React Query for Client Cache

**What:** Wrap all `GET /api/deadlines` calls in `useQuery`. Invalidate the `['deadlines']` key after any mutation. No Zustand or Redux needed.

**When to use:** This app is read-heavy (load page → see deadlines) with infrequent writes. React Query's stale-while-revalidate fits exactly. It also gives you a "retry on refocus" behavior that keeps the view current after returning from another app.

**Trade-offs:** Adds `@tanstack/react-query` dependency. Justified — the alternative (manual `useEffect` + `useState` + re-fetch after mutation) is more code and more bugs.

---

## Data Flow

### Deadline CRUD Path

```
User submits DeadlineForm
    ↓
POST /api/deadlines  (or Server Action mutation)
    ↓
lib/queries.ts → createDeadline(data)
    ↓
Drizzle INSERT → SQLite (WAL mode)
    ↓
Route Handler returns { id, ...deadline }
    ↓
React Query invalidates ['deadlines']
    ↓
useDeadlines() refetches GET /api/deadlines
    ↓
CalendarPane + ListPane re-render with new data
```

### List/Calendar Query Path

```
Page load / filter change
    ↓
useDeadlines(filters) → React Query
    ↓
GET /api/deadlines?case=Smith&type=hearing&from=2026-06-01
    ↓
lib/queries.ts → getDeadlines(filters)
    ↓
Drizzle SELECT with WHERE clauses → SQLite
    ↓
JSON response → React Query cache
    ↓
CalendarPane maps deadlines to date cells
ListPane groups by date bucket (today / this week / later)
```

### Phase 2+ Wallpaper Generation Path

```
node-cron fires (e.g., every 30 min) OR POST /api/wallpaper/regenerate
    ↓
lib/workers/wallpaper.ts
    ↓
GET http://localhost:3000/wallpaper  (the /wallpaper route in Next.js)
    ↓ (Playwright, headless Chromium)
page.setViewportSize({ width: 7680, height: 2160 })
page.screenshot({ path: './data/wallpaper.png', type: 'png' })
    ↓
execa('powershell.exe', ['-File', './scripts/wallpaper-set.ps1', './data/wallpaper.png'])
    ↓
Windows applies PNG as desktop wallpaper
```

### Phase 2+ Email Digest Path

```
node-cron fires at 07:00 daily
    ↓
lib/workers/email.ts
    ↓
lib/queries.ts → getDeadlines({ from: today, to: today+14 })
    ↓
Build plain-text/HTML digest template
    ↓
nodemailer → user's SMTP (or local relay)
```

---

## Storage Model — SQLite Schema

### The Core Question: `case` as Denormalized String vs. Separate Table

#### Option A: Denormalized string (recommended for Phase 1)

```typescript
// lib/schema.ts
import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';

export const DEADLINE_TYPES = [
  'filing', 'hearing', 'deposition', 'sol', 'response', 'status_conference', 'other'
] as const;
export type DeadlineType = typeof DEADLINE_TYPES[number];

export const deadlines = sqliteTable('deadlines', {
  id:          integer('id').primaryKey({ autoIncrement: true }),
  caseLabel:   text('case_label').notNull(),          // "Smith v. Jones", free text
  type:        text('type', { enum: DEADLINE_TYPES }).notNull(),
  date:        text('date').notNull(),                // ISO 8601 date string "2026-06-15"
  description: text('description').notNull().default(''),
  color:       text('color'),                         // hex override; null = use type default
  createdAt:   integer('created_at', { mode: 'timestamp' })
                 .notNull()
                 .$defaultFn(() => new Date()),
  updatedAt:   integer('updated_at', { mode: 'timestamp' })
                 .notNull()
                 .$defaultFn(() => new Date()),
});
```

**Argument for Option A:**
- Zero joins. `SELECT * FROM deadlines WHERE case_label = ?` is the entire filter query.
- Cases in Phase 1 are just labels — there is no other case data to normalize. A `cases` table with only a `name` column is normalized theater.
- The filter dropdown is `SELECT DISTINCT case_label FROM deadlines ORDER BY case_label` — one line.
- Schema migrations are the most common source of bugs during early phases. Fewer tables = fewer migrations.
- SQLite stores text efficiently; 100 cases × 50 deadlines = 5,000 rows. Denormalization at this scale is irrelevant to performance.

**Argument against Option A (and why it still loses):**
- If a case name changes ("Smith v. Jones" → "Smith v. Jones Corp."), you must `UPDATE deadlines SET case_label = ? WHERE case_label = ?` — a multi-row update. This is safe in SQLite in a single transaction, but it is not atomic from a typing standpoint and can silently miss rows with typos.
- No enforced canonical list of case names — autocomplete must be built from `DISTINCT` queries.

Both of these are real costs, but they are low cost at single-user scale. A lawyer renaming a case is a rare deliberate act, and the multi-row update is one query. The autocomplete from `DISTINCT` is actually more useful than a fixed dropdown because it grows automatically as new cases are added.

#### Option B: Normalized `cases` table

```typescript
export const cases = sqliteTable('cases', {
  id:    integer('id').primaryKey({ autoIncrement: true }),
  name:  text('name').notNull().unique(),
});

export const deadlines = sqliteTable('deadlines', {
  id:      integer('id').primaryKey({ autoIncrement: true }),
  caseId:  integer('case_id').notNull().references(() => cases.id),
  // ... same other columns
});
```

**Argument for Option B:**
- Rename a case once — deadlines follow automatically via FK.
- FK enforcement prevents orphaned deadlines.
- Easier to add case metadata later (court, docket number, client name) without schema churn — just add columns to `cases`.

**Argument against Option B:**
- Every deadline query now joins `cases`. For a list view, this is trivial. For autocomplete, it requires a separate lookup.
- Adds a second entity to manage in the UI: creating a deadline requires either selecting an existing case or creating a new one inline. That's form UX complexity for Phase 1.
- If metadata is never added (likely in Phase 1), the `cases` table is pure overhead.

#### Recommendation: Start with Option A; migrate on the Phase 2 boundary if needed

Ship with the denormalized `case_label` text column. The migration to Option B is straightforward and well-defined:

```sql
-- Migration: promote case_label to cases table
CREATE TABLE cases (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

INSERT INTO cases (name)
  SELECT DISTINCT case_label FROM deadlines;

ALTER TABLE deadlines ADD COLUMN case_id INTEGER REFERENCES cases(id);

UPDATE deadlines
  SET case_id = (SELECT id FROM cases WHERE cases.name = deadlines.case_label);

-- After verifying case_id populated correctly:
ALTER TABLE deadlines DROP COLUMN case_label;
```

Drizzle Kit migrations make this a two-file change (new schema + generated SQL). The trigger for doing this upgrade is: "I want to add metadata to cases" (court, docket number, client name). If that never happens, Option A remains correct indefinitely.

### Full Phase 1 Schema Summary

```
deadlines
─────────
id           INTEGER  PK AUTOINCREMENT
case_label   TEXT     NOT NULL
type         TEXT     NOT NULL  -- enum: filing|hearing|deposition|sol|response|status_conference|other
date         TEXT     NOT NULL  -- "YYYY-MM-DD"
description  TEXT     NOT NULL  DEFAULT ''
color        TEXT               -- NULL = use type-default color map in UI
created_at   INTEGER  NOT NULL  -- Unix timestamp (Drizzle mode: 'timestamp')
updated_at   INTEGER  NOT NULL  -- Unix timestamp

Indexes:
  CREATE INDEX idx_deadlines_date ON deadlines(date);
  CREATE INDEX idx_deadlines_case_label ON deadlines(case_label);
  CREATE INDEX idx_deadlines_type ON deadlines(type);
```

Note on `date` as TEXT: SQLite has no native date type. Storing ISO 8601 strings ("2026-06-15") is the canonical SQLite pattern — lexicographic sort on ISO date strings is correct chronological order, so `ORDER BY date ASC` works without casting.

Note on `color`: Store as NULL by default; the UI maintains a `DEADLINE_TYPE_COLORS` constant for the default palette. The `color` column allows per-deadline overrides in Phase 2+ without a schema change.

---

## Suggested Build Order

Dependencies flow like this:

```
1. Schema + migrations (Drizzle)  →  2. Data layer (queries.ts)
                                           ↓
                                   3. Route Handlers (API)
                                           ↓
                               ┌───────────┴──────────┐
                               ↓                      ↓
                       4. List + Calendar views   5. Deadline Form (CRUD)
                               └───────────┬──────────┘
                                           ↓
                                   6. Filter bar
                                           ↓
                                   7. Ultrawide layout (CSS)
                                           ↓
                                   8. /wallpaper route stub
```

**Step-by-step:**

1. **Schema + Drizzle migrations** — define `deadlines` table, run `drizzle-kit push`. Nothing else can proceed without the data model.
2. **Data layer** — `lib/queries.ts` with `getDeadlines`, `createDeadline`, `updateDeadline`, `deleteDeadline`. Testable in isolation (no HTTP).
3. **Route Handlers** — thin wrappers that call query functions and return JSON. Verified with `curl` or a REST client before UI exists.
4. **List view** — simplest useful UI: fetch deadlines, render grouped by date. No calendar math required.
5. **Deadline form** — create/edit modal or slide-in panel. Once this works, the core loop (add deadline → see in list) is complete. **This is the first shippable moment.**
6. **Calendar view** — more complex date grid; depends on having real deadlines in DB to validate correctness.
7. **Filter bar** — `DISTINCT case_label` and type selectors. Depends on having enough data to validate filtering.
8. **Ultrawide layout polish** — three-pane CSS grid. Can be done in parallel with 4–7 but final polish comes last.
9. **`/wallpaper` route stub** — a styled page exists; content is read-only subset of list view. Zero worker code needed now.

---

## Phase 2+ Architecture Hooks

### Remote Access (Tailscale Serve)

**Is the app designed differently for remote access?** No. Keep `next start` binding to `0.0.0.0:3000` (Next.js default for production). In Phase 1, the OS firewall (Windows Defender Firewall) blocks port 3000 from external traffic. In Phase 2, Tailscale Serve proxies the tailnet to `http://localhost:3000` — the app sees all requests as coming from 127.0.0.1, Tailscale handles the WireGuard encryption and identity.

Cloudflare Tunnel is the alternative: simpler setup if the user already has a Cloudflare account, but it routes traffic through Cloudflare's servers (a privacy concern for privileged client data). Tailscale keeps traffic peer-to-peer between enrolled devices. **Recommendation: Tailscale** given the legal confidentiality requirement.

**Single-user "no auth" + remote access:** Once the app is on the tailnet, the threat model is "enrolled devices only." No application-level auth is needed — Tailscale ACLs are the access control. The concrete implementation:

```
Phase 1: Windows Firewall blocks port 3000. No auth anywhere. Localhost only.
Phase 2: tailscale serve https / --bg http://localhost:3000
          Windows Firewall rule unchanged (Tailscale uses its own interface).
          App code unchanged. Auth = "your device is in my tailnet."
```

If the user ever wants to give phone read-only access without adding the phone to the tailnet, the answer is Tailscale ACLs restricting to specific routes, not application-level auth — still no app code change.

**What the app must NOT do to keep this clean:** Do not hardcode `HOST=127.0.0.1` in the Next.js server binding. Let it bind to `0.0.0.0` (default for `next start`). The firewall is the Phase 1 guard; Tailscale is the Phase 2 guard.

### Wallpaper Generation

**Recommended approach: `/wallpaper` route + Playwright screenshot.**

Two alternatives:

| Approach | Pros | Cons |
|---|---|---|
| `/wallpaper` route + Playwright screenshot | Reuses existing React components and CSS; the wallpaper is always visually consistent with the main app; easy to style at 7680×2160 | Playwright is a large dependency (~250MB Chromium); adds ~2–5s to generation time |
| Server-generated PNG (sharp/canvas) | Smaller dependency; faster generation | Must maintain a separate rendering pipeline; any UI change requires updating two codepaths |
| SVG render via resvg-js | Lightest weight | SVG generation for complex layouts is painful; no CSS Grid support |

Use Playwright. The `/wallpaper` route exists as a stub from Phase 1. In Phase 2, `lib/workers/wallpaper.ts` launches a headless Chromium instance, navigates to `http://localhost:3000/wallpaper`, sets viewport to `7680×2160`, screenshots to `./data/wallpaper.png`, then runs:

```powershell
# wallpaper-set.ps1
param([string]$Path)
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class Wallpaper {
  [DllImport("user32.dll")] public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
[Wallpaper]::SystemParametersInfo(20, 0, $Path, 3)
```

This is the only Windows-specific piece. The Node.js worker calls it via `child_process.execFile('powershell.exe', [...])`. The server and app code are platform-agnostic.

**Triggering the worker:** Two mechanisms work together:
1. `node-cron` schedule (e.g., `'*/30 * * * *'` — every 30 minutes) in the persistent Next.js server process.
2. `POST /api/wallpaper/regenerate` — the user can trigger an immediate refresh from the UI.

The cron is initialized at server startup in `lib/workers/wallpaper.ts`, imported from `instrumentation.ts` (Next.js's server-side init hook, stable since Next.js 14). This is the correct pattern for persistent in-process jobs in self-hosted Next.js — it does NOT work on serverless, but this app is always self-hosted.

### Email Digest

Same pattern as wallpaper worker:

```typescript
// lib/workers/email.ts
import cron from 'node-cron';
import nodemailer from 'nodemailer';
import { getDeadlines } from '../queries';

export function startEmailWorker() {
  cron.schedule('0 7 * * *', async () => {  // 7:00 AM daily
    const upcoming = await getDeadlines({ from: today(), to: daysFromNow(14) });
    // build digest, send via nodemailer
  });
}
```

`startEmailWorker()` is called from `instrumentation.ts` alongside wallpaper. Configuration (SMTP host, from address, to address) lives in environment variables (`.env.local`).

No external cron service is needed. `node-cron` is reliable in a persistent Node.js process; Next.js in self-hosted mode is always a persistent process. The instability of node-cron in serverless environments (documented widely) does not apply here.

### Natural-Language Quick-Add (Phase 3+)

**Where it plugs in:** `POST /api/deadlines/parse` — a single route handler that accepts `{ text: string }` and returns a parsed `{ caseLabel, type, date, description }` object. The client pre-fills the form with the parsed values; the user confirms and submits normally.

This route is additive — it does not change the CRUD path. The NL parsing can use a local model (Ollama) or an API call (OpenAI) without affecting any other architecture layer.

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Multiple DB connections

**What people do:** Import `better-sqlite3` directly in multiple route handlers or components.
**Why it's wrong:** better-sqlite3 is synchronous; multiple connections to the same WAL-mode file from the same process create write-lock contention and race conditions in the WAL checkpoint.
**Do this instead:** One singleton `lib/db.ts`. All code imports `{ db }` from there.

### Anti-Pattern 2: Storing dates as integers (Unix timestamps) in the deadlines table

**What people do:** Store deadline dates as Unix timestamps (seconds or milliseconds) for "universality."
**Why it's wrong:** Legal deadlines are date-only. A Unix timestamp implies a time-of-day and a timezone. "June 15 filing deadline" stored as `1750032000` becomes ambiguous when the user is in a different timezone, or when the server and client disagree on UTC offset. Date math ("show me this week's deadlines") requires parsing, not string comparison.
**Do this instead:** Store as ISO 8601 text `"YYYY-MM-DD"`. SQLite sorts and compares them correctly. No timezone ambiguity. `BETWEEN '2026-06-01' AND '2026-06-07'` just works.

### Anti-Pattern 3: Fetching all deadlines and filtering client-side

**What people do:** `GET /api/deadlines` returns every row; React filters in-memory.
**Why it's wrong:** As the deadline count grows (a lawyer with 50 active cases might have 500+ deadlines), this makes the calendar render sluggish. More importantly, it leaks data — the browser holds all deadlines including closed cases.
**Do this instead:** Pass filter params to the API (`?case=Smith&type=hearing&from=2026-06-01&to=2026-06-30`). Drizzle WHERE clauses handle this cleanly. React Query keys include the filter params, so each distinct filter combo is cached separately.

### Anti-Pattern 4: Building multi-user auth "just in case"

**What people do:** Add a users table, session management, and middleware "to be ready for future sharing."
**Why it's wrong:** The project explicitly accepts that multi-user would be a near-total rewrite. Building auth now delays the MVP for zero current benefit and adds attack surface to an app that stores privileged legal information.
**Do this instead:** Trust the OS (Windows Firewall) in Phase 1 and the network (Tailscale ACLs) in Phase 2. If multi-user ever becomes a requirement, evaluate a fresh authentication layer at that time.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---|---|---|
| Tailscale | OS daemon + `tailscale serve` CLI command | Zero app-code change; Phase 2+ only |
| SMTP (email digest) | nodemailer transport in `lib/workers/email.ts` | Credentials in `.env.local`; Phase 2+ only |
| OpenAI / Ollama (NL parse) | HTTP fetch in `app/api/deadlines/parse/route.ts` | Phase 3+; additive route |
| Windows Wallpaper API | `powershell.exe -File scripts/wallpaper-set.ps1` via `child_process.execFile` | Phase 2+; only called from wallpaper worker |

### Internal Boundaries

| Boundary | Communication | Notes |
|---|---|---|
| UI components ↔ API | React Query `useQuery` / `useMutation` over fetch | No direct server imports in client components |
| Route Handlers ↔ Data Layer | Direct function call to `lib/queries.ts` | Route handler is thin; business logic lives in queries |
| Workers ↔ Data Layer | Direct function call to `lib/queries.ts` | Workers are server-side; same process; no HTTP round-trip |
| Workers ↔ OS | `child_process.execFile` for PowerShell; Playwright for Chromium | Workers handle all OS-level side effects |

---

## Scaling Considerations

This app is intentionally single-user. Scaling is not a meaningful concern. The only relevant performance dimensions are:

| Concern | Realistic ceiling | Approach |
|---|---|---|
| Deadline count | ~2,000 rows (50 cases × 40 deadlines/case) | SQLite WAL + indexes on `date`, `case_label`, `type`; no optimization needed |
| Calendar render | 365 cells × 5–10 deadlines/day visible | Windowing (react-window) is overkill; standard React rendering is sufficient |
| Wallpaper generation | Playwright cold start ~2s | Run on a schedule (every 30 min), not on every deadline change |
| Concurrent requests | 1 user × 1 browser tab | better-sqlite3 synchronous model is fine; no concurrency issues |

---

## Sources

- [Drizzle ORM SQLite — official docs](https://orm.drizzle.team/docs/get-started-sqlite)
- [better-sqlite3 performance / WAL guide](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/performance.md)
- [SQLite WAL mode official documentation](https://sqlite.org/wal.html)
- [Tailscale Serve documentation](https://tailscale.com/kb/1242/tailscale-serve)
- [Tailscale Funnel documentation](https://tailscale.com/kb/1223/funnel)
- [Access local web apps securely with Tailscale](https://blog.openreplay.com/secure-local-web-apps-tailscale/)
- [Cloudflare Tunnel vs Tailscale comparison](https://intellizu.com/articles/cloudflare-tunnel-vs-tailscale/)
- [Playwright screenshots documentation](https://playwright.dev/docs/screenshots)
- [sindresorhus/wallpaper — Node.js Windows wallpaper management](https://github.com/sindresorhus/wallpaper)
- [Running scheduled jobs in Next.js with node-cron](https://medium.com/@farmaan30327/running-a-scheduled-job-in-nextjs-with-node-cron-77f0433a713b)
- [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)
- [SQLite WAL mode for concurrent web performance](https://dev.to/ahmet_gedik778845/sqlite-wal-mode-for-better-concurrent-web-performance-4fck)
- [ENUM with TypeScript, Zod and Drizzle ORM](https://medium.com/@lior_amsalem/enum-with-typescript-zod-and-drizzle-orm-f7449a8b37d5)

---
*Architecture research for: Case Calendar — self-hosted single-user legal deadline tracker*
*Researched: 2026-05-20*

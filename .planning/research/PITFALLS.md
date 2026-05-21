# Pitfalls Research

**Domain:** Self-hosted single-user legal deadline / calendar webapp (SQLite, local-first, ultrawide)
**Researched:** 2026-05-20
**Confidence:** HIGH (timezone, SQLite data integrity, privacy); MEDIUM (wallpaper renderer, Phase 2 auth retrofit); LOW (calendar perf at this exact scale — too small to find direct precedent)

---

## Critical Pitfalls

### Pitfall 1: Date-Only UTC Midnight Drift

**What goes wrong:**
A deadline entered as "2026-06-15" is stored correctly in SQLite as the text string `2026-06-15`. On the way back to the browser, something — an ORM, a JSON serializer, a `new Date()` call — converts it to a JavaScript `Date` object. JavaScript's ECMAScript spec treats bare date strings (`YYYY-MM-DD`) as **UTC midnight**, not local midnight. In any timezone west of UTC (e.g., US Eastern = UTC-5), UTC midnight on June 15 is 7:00 PM on June 14 local time. The calendar renders the deadline on **June 14**, the day before the actual deadline. The user files late. This is not a theoretical edge case — it is the default behavior of `new Date("2026-06-15")` in every US timezone.

**Why it happens:**
The ECMAScript spec distinguishes between date-time strings (treated as local time) and date-only strings (treated as UTC). Most developers don't know this rule. ORMs such as Drizzle and Prisma may silently round-trip date columns through `Date` objects. The bug is invisible in CI running in UTC and invisible if the developer's machine is in UTC.

**How to avoid:**
1. Store deadlines as plain text `YYYY-MM-DD` in SQLite (TEXT affinity). Never store as a timestamp or integer epoch.
2. Transport them as plain strings over the API — never serialize to `Date` before sending to the client.
3. On the client, parse with explicit local-noon construction: `new Date(year, month-1, day, 12, 0, 0)` or use a date library that supports calendar-date types (Temporal API's `PlainDate`, or `date-fns/parseISO` combined with `startOfDay`).
4. When displaying, format directly from the string components — never let a `Date` object "round trip" through a timezone conversion for a date-only value.
5. Add a test: create a deadline for "2026-01-01", retrieve it, assert the displayed date string is still "2026-01-01" when the test runs in UTC-6 (set `TZ=America/Chicago node ...`).

**Warning signs:**
- Deadlines consistently display one day earlier than entered
- The bug appears only in production (machine in US timezone) not in dev (WSL often defaults to UTC)
- Off-by-one is consistent — always the previous day, never random

**Phase to address:** Phase 1 (MVP). This must be correct before first use. A single wrong deadline date is a malpractice event.

---

### Pitfall 2: SQLite WAL-Mode Backup Inconsistency

**What goes wrong:**
With WAL mode enabled (recommended for performance and concurrency), the live data for the database exists across **two files**: `deadlines.db` and `deadlines.db-wal`. A naive backup — copying only `deadlines.db` with a file manager or a scheduled `xcopy` — captures an inconsistent snapshot: the WAL file contains uncheckpointed writes that are not in the `.db` file. The backup appears valid (SQLite will open it) but silently contains none of the recent changes. When the user restores after an accidental deletion, weeks or months of deadlines are missing.

There is a second failure: copying both files sequentially (`.db` first, then `.db-wal`) at different clock moments creates a temporal mismatch — the WAL contains entries referencing database pages that were in a different state when `.db` was copied. Restoring this backup can produce corruption.

**Why it happens:**
WAL mode is presented as "just enable this PRAGMA" but the backup semantics change silently. The danger is not documented at the point of use; it's buried in the SQLite WAL documentation. Developers assume a single-file copy is safe because it worked with the default journal mode.

**How to avoid:**
1. Use SQLite's Online Backup API (or its CLI equivalent `sqlite3 source.db ".backup target.db"`) for all backups. This operates at the SQLite level, respects all locks, and handles WAL automatically in a single consistent snapshot.
2. Alternatively, use `VACUUM INTO 'backup_path.db'` which produces a clean, fully-checkpointed copy in one atomic operation with no WAL file needed.
3. Schedule automatic backups: on app startup, copy the previous backup aside and run `VACUUM INTO` to a timestamped file in a backup directory (e.g., `deadlines-2026-05-20.db`). Keep the last 30 days. Cost: ~1-2ms per run, negligible.
4. Never instruct the user to back up by copying the `.db` file while the server is running.
5. On startup, log the backup location prominently so the user knows where the backups live.

**Warning signs:**
- Backup files are smaller than expected relative to the live database
- Restore after deletion shows fewer records than the user remembers entering
- `-wal` file is large (>1MB) and no checkpoint has run in days

**Phase to address:** Phase 1 (MVP). Configure WAL mode and automated VACUUM INTO backups at initial setup. Do not defer — the first time the user enters real data, backup correctness matters.

---

### Pitfall 3: SQLite Crash Safety With SYNCHRONOUS = OFF

**What goes wrong:**
To maximize perceived speed, some Express/SQLite tutorials set `PRAGMA synchronous = OFF`. This tells SQLite not to wait for the OS to flush writes to disk before returning. On a normal workstation, this is usually fine. But if the Windows machine crashes (BSOD, power loss, forced shutdown) at the moment SQLite is mid-write, the database file is left in a corrupt state. For a legal deadline tracker, a crash during a "save deadline" operation could silently delete the deadline — with no recovery path.

**Why it happens:**
Tutorials optimize for benchmarks. "10x faster writes!" looks compelling. The crash-safety cost is not visible until a crash happens.

**How to avoid:**
Use `PRAGMA synchronous = NORMAL` with WAL mode. This is the recommended combination: WAL handles concurrent reads without blocking, and `NORMAL` ensures each committed transaction is fsync'd before the API returns a success response. The performance difference for a single-user app doing <10 writes per minute is imperceptible. `FULL` is acceptable but unnecessary for this use case.

Recommended startup PRAGMAs:
```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

**Warning signs:**
- Startup log shows `synchronous = 0` — OFF mode is active
- After a forced shutdown, `sqlite3 deadlines.db "PRAGMA integrity_check"` returns errors

**Phase to address:** Phase 1 (MVP). Set these PRAGMAs unconditionally at server startup before any query runs.

---

### Pitfall 4: Silent Save Failure via Optimistic UI + Disappearing Toast

**What goes wrong:**
A deadline is edited. The UI immediately shows the updated data (optimistic update). A small green toast notification appears for 3 seconds: "Saved." The server-side write actually failed — network stack error, SQLite lock, unhandled exception — but the rollback error toast appeared and disappeared while the user was focused on the form field. The user sees the updated data in the UI, believes the save succeeded, and moves on. The deadline was never persisted. The next time the app loads, the old (incorrect) date is shown.

This is the highest-consequence failure mode specific to this tool. The user trusts "Saved" and does not re-verify.

**Why it happens:**
Optimistic UI is a valid pattern for reducing perceived latency, but it requires rigorous rollback and error surfacing. Auto-dismissing toasts are not a reliable failure notification channel. Developers often copy toast patterns without thinking through the error path.

**How to avoid:**
1. For mutations (create, update, delete), wait for server confirmation before updating the UI. This is pessimistic update behavior. Sub-100ms SQLite writes make the latency invisible on localhost.
2. If optimistic updates are used, the error state must be **permanent and in-context** — not a toast. Highlight the deadline row in red. Show an inline "Save failed — retry?" banner that stays until dismissed or the retry succeeds.
3. Never auto-dismiss an error notification. Auto-dismiss is acceptable only for success confirmations.
4. In the deadline form, keep a "last saved" timestamp visible below the submit button. If the server confirms, update the timestamp. If the user sees a stale timestamp, they know something is wrong.
5. Add a health indicator to the app header: a persistent green dot that turns red when the last API call failed. Survives tab switches.

**Warning signs:**
- The success toast and failure toast use the same auto-dismiss behavior
- There is no visible UI distinction between "pending save" and "confirmed save"
- Error handling in API calls is a catch that calls `toast.error()` and nothing else

**Phase to address:** Phase 1 (MVP). Design the save confirmation model deliberately before building the form. This is harder to retrofit than it appears.

---

### Pitfall 5: "Today" Computed in the Wrong Timezone

**What goes wrong:**
The calendar's "today" highlight and the list view's "today / this week / next week" groupings are computed on the server using `new Date()`. The server (a Node.js process) may report today as UTC date, not local date. For a user in UTC-5, after midnight UTC but before midnight local time (i.e., between 7 PM and midnight local time), the server thinks it's already "tomorrow" while the user's wall clock says it's still "today." Deadlines due "today" are moved into "overdue," creating false urgency.

Compounding: the WSL2 environment used for development defaults to UTC, so this bug is invisible during development and surfaces only in production (or during evening work hours).

**Why it happens:**
Server-side date computation is convenient but uses the server process's timezone, not the user's. In a self-hosted single-user app on Windows, the Node process may be running in UTC (WSL default) even though the user's Windows timezone is Eastern.

**How to avoid:**
1. Compute "today" on the **client** (browser), not the server. The browser always has the correct local date via `new Date().toLocaleDateString()` or `Intl.DateTimeFormat`.
2. The API should return raw data (dates as `YYYY-MM-DD` strings). All grouping logic ("today," "this week," "overdue") runs in the browser.
3. If server-side computation is ever needed, explicitly configure the Node process timezone to match the user's system timezone, and document this in the startup configuration.
4. In the list view, "today" should be computed as: `new Intl.DateTimeFormat('en-CA').format(new Date())` which gives a locale-aware `YYYY-MM-DD` string in local time.

**Warning signs:**
- List view "today" group and calendar "today" highlight disagree during evening hours
- `process.env.TZ` is unset or set to `UTC` in the server process

**Phase to address:** Phase 1 (MVP). Decide upfront: all date grouping logic runs in the browser. Document this as an architectural constraint.

---

### Pitfall 6: App Dies at Reboot, User Never Notices Until a Deadline Is Missing

**What goes wrong:**
The user starts the app with `npm run dev` in a terminal. It works. They reboot the machine (Windows Update, etc.). The app is gone. The user, deep in a browser session, clicks the bookmarked localhost:3000 tab — it 404s. They assume the app is slow to load. They enter a deadline. The app still 404s. They enter it again in a different tool. They forget. The original entry was never saved. Or worse: they accept the 404 as "something's wrong" and stop entering deadlines, not realizing the tracking gap has opened.

The tool has one job: be there when the lawyer opens it. "Runs manually" is not acceptable for production use on a working lawyer's machine.

**Why it happens:**
Local development patterns carry over to daily use. `npm run dev` is how developers run apps, not how services should run. There is no automated startup mechanism set up, and no visible indicator to the user that the service is down.

**How to avoid:**
1. **Windows Service via NSSM**: Install the app as a Windows service using NSSM (Non-Sucking Service Manager). The service restarts automatically on boot and on crash. Configuration takes 10 minutes; the result is invisible permanent uptime.
2. **Alternative**: Package as a single portable executable (`pkg` or `bun build --compile`) and register as a startup task. Less robust than NSSM but easier to explain to non-technical users.
3. **Dead-man indicator**: Add a browser extension bookmark or a pinned tab with a visual health check. When the service is down, the tab shows a red "offline" state rather than a generic browser error. Alternatively, keep a tray icon (if building an Electron wrapper is acceptable).
4. **Port consistency**: Pick a memorable, non-conflicting port (e.g., `3747`) and document it in the README. Never use `3000` (too commonly taken) or a random port.

**Warning signs:**
- App is started manually by the user each session
- No Windows service or startup task is registered
- App crashes silently when SQLite is locked and no auto-restart is configured

**Phase to address:** Phase 1 (MVP) — the app should be configured as a Windows service before it is relied upon for real deadlines. Document this as a first-run setup step.

---

### Pitfall 7: Privacy Leak via npm Dependencies Phoning Home

**What goes wrong:**
An analytics library, error tracker (Sentry), or logging service is added to the stack — sometimes transitively as a dependency of another package. It captures unhandled exceptions, which in this app contain deadline descriptions, case names, and dates. The payload is sent to a third-party server. Client deadline information — privileged under attorney-client privilege — is now on an external server the user did not consent to and may not know about.

A secondary vector: Sentry or similar SDKs can capture breadcrumbs including the URL, which may contain the case label or deadline ID. Even without content, URL telemetry reveals the existence and shape of the user's caseload.

**Why it happens:**
Error tracking is useful for debugging. Developers add it without thinking through the data sensitivity. The default Sentry configuration captures `console.log` output, DOM content, and request/response bodies in some configurations. The risk is not malice — it's default behavior.

**How to avoid:**
1. **No third-party telemetry, analytics, or error tracking in v1.** This is a constraint from PROJECT.md and must be enforced at the dependency layer.
2. Audit `package.json` and `package-lock.json` on each new dependency addition: does this package have optional telemetry? Check the README for "telemetry," "analytics," "phoning home."
3. Postinstall: check for known telemetry packages: `next` (has telemetry, disable with `NEXT_TELEMETRY_DISABLED=1`), `vite` (no telemetry by default), `create-react-app` (has telemetry). Know which packages in your stack have opt-out telemetry.
4. Error logging: log to a local file (Winston, pino-pretty) — never to an external service. Expose a local `/logs` endpoint in the admin panel if log inspection is needed.
5. Do a periodic `npm audit` for newly introduced transitive dependencies.

**Warning signs:**
- `node_modules` contains `@sentry/`, `posthog-js`, `mixpanel-browser`, `amplitude-js`, or similar
- Network traffic from the Node process to external hosts during normal operation
- `next.config.js` does not set `NEXT_TELEMETRY_DISABLED=1`

**Phase to address:** Phase 1 (MVP) — establish a "no external calls" baseline. Verify with a network monitor before first real use.

---

### Pitfall 8: Browser Autofill Saves Case Names and Deadline Descriptions

**What goes wrong:**
The "New Deadline" form has fields for case label and description. Chrome's autofill sees these as generic text inputs and offers to save the values. If the browser is signed into a Google account with sync enabled, these field contents — case names, descriptions containing client matter details — are uploaded to Google's servers as autofill suggestions. The user never intended this; it happens silently.

**Why it happens:**
Chrome and Firefox aggressively autofill text fields. The default behavior is to save any value entered into an `<input type="text">` with a `name` attribute, especially if the form is submitted. The developer doesn't think about it because it's not a login form.

**How to avoid:**
1. Add `autocomplete="off"` to the deadline form element: `<form autocomplete="off">`.
2. Mark individual sensitive fields: `<input autocomplete="off" name="caseLabel">`.
3. Note: Chrome sometimes ignores `autocomplete="off"` for certain field names (like `name`, `email`). Use non-obvious `name` attributes (e.g., `name="dl-case"` instead of `name="case"`) to avoid triggering Chrome's heuristics.
4. Document this in the Phase 2 security review for when remote access is added — the attack surface expands significantly when the app leaves localhost.

**Warning signs:**
- Chrome shows autofill dropdown on case label or description fields
- Chrome's "Manage autofill data" contains case names

**Phase to address:** Phase 1 (MVP). A single `autocomplete="off"` attribute on the form is the entire fix. Do it at form creation time.

---

## High-Priority Pitfalls

### Pitfall 9: Wallpaper Renderer Stale Data Race Condition

**What goes wrong:**
Phase 2 involves generating a deadline-summary image and setting it as the Windows desktop wallpaper. The generation pipeline is: (1) query the database, (2) render to an image file, (3) call `SystemParametersInfo(SPI_SETDESKWALLPAPER, ...)` to update the wallpaper. If the user edits a deadline, the edit is saved to SQLite, but the wallpaper image was generated 5 minutes ago. The wallpaper now shows the old deadline date. The user trusts the wallpaper and misses the corrected deadline.

Compounding: Windows may cache the wallpaper path and not refresh even if the image file was overwritten in place. The stale image persists until the next scheduled refresh cycle.

**Why it happens:**
Periodic rendering (every N minutes) is not triggered by data changes. There is no invalidation mechanism. Writing to the same file path does not guarantee Windows will reload it.

**How to avoid:**
1. **Always write to a new filename** (e.g., `wallpaper-{timestamp}.png`) before calling `SystemParametersInfo`. Never overwrite in place — Windows caches by path.
2. **Trigger immediate re-render on deadline mutation.** When the user saves a deadline change, enqueue a wallpaper regeneration immediately (debounced by ~2 seconds to batch rapid changes). Do not wait for the next periodic tick.
3. Add a visible "wallpaper last updated" timestamp to the generated image (bottom corner). The user can see at a glance whether the wallpaper is stale.
4. Keep the periodic refresh as a safety net (every 15 minutes), but treat on-save regeneration as the primary trigger.

**Warning signs:**
- Wallpaper shows a deadline that was deleted an hour ago
- Image file timestamp is older than the last deadline edit timestamp
- After a save, Win+D still shows the old wallpaper

**Phase to address:** Phase 2 (Wallpaper). Design the on-save invalidation trigger in Phase 1 API code as a hook point (a simple event emitter or callback), so Phase 2 can plug in without modifying the save path.

---

### Pitfall 10: Windows DPI Scaling Corrupts Wallpaper Layout on Multi-Monitor Setups

**What goes wrong:**
The 57" Odyssey Neo G9 (7680×2160) runs at a Windows display scaling factor (e.g., 150% or 200%) to make text legible. A wallpaper image sized to the physical pixel dimensions (7680×2160) may be rescaled by Windows and appear blurry, or positioned incorrectly if another monitor with a different DPI is also attached. The calendar layout, designed for the ultrawide, may be cropped or letterboxed on secondary displays.

Additionally, Windows 11 no longer broadcasts `WM_SETTINGCHANGE` for wallpaper-only updates — code that listens for this message to confirm the wallpaper was applied will silently miss the notification.

**Why it happens:**
Per-monitor DPI scaling means Windows treats each display as a separate logical surface. Wallpaper rendering must account for the physical pixel resolution of each monitor independently. Most wallpaper-setting examples online target a single monitor at 100% scaling.

**How to avoid:**
1. Use the `IDesktopWallpaper` COM interface (available via PowerShell or C#/Python ctypes) instead of `SystemParametersInfo`. This interface supports per-monitor wallpaper assignment and handles DPI-aware placement.
2. Generate a wallpaper image at the physical pixel resolution of the target monitor, not the logical resolution. Query the physical pixel dimensions with `GetMonitorInfo` or the Windows Display Settings API.
3. For a single primary monitor (the ultrawide), generate at the full physical resolution (7680×2160) and assign only to that monitor. Do not span across monitors unless the user explicitly requests it.
4. Test the wallpaper pipeline on the actual hardware before shipping Phase 2.

**Warning signs:**
- Wallpaper appears blurry or text is misaligned on the ultrawide
- Second monitor shows a distorted or wrong region of the calendar image
- Changing the wallpaper via the app appears to have no effect (stale `WM_SETTINGCHANGE` assumption)

**Phase to address:** Phase 2 (Wallpaper). Research the `IDesktopWallpaper` API before writing any wallpaper-setting code; do not default to `SystemParametersInfo`.

---

### Pitfall 11: Phase 1 "No Auth" Assumptions That Break Phase 2 Remote Access

**What goes wrong:**
Phase 1 has no authentication layer. Every API route assumes the caller is the trusted local user. Common shortcuts taken in this context:
- All API endpoints return full data with no ownership check
- CORS is disabled or set to `*` because "it's just localhost"
- The server listens on `0.0.0.0` for convenience
- Hardcoded `localhost` in frontend API calls
- Session/user state is never threaded through the request context
- HTTP is used, no TLS consideration

When Phase 2 adds remote access (a reverse proxy, Tailscale, or similar), these assumptions become vulnerabilities:
- An open CORS policy allows any website visited on the remote machine to query the deadline API (CSRF-via-CORS)
- `0.0.0.0` binding means the app is already reachable on the local network from any device, with zero auth
- Deploying behind a reverse proxy without auth middleware means anyone who can reach the proxy URL can read all client deadlines
- No TLS means credentials (when eventually added) are sent in plaintext

**Why it happens:**
"No auth for now" is a valid Phase 1 decision. But shortcuts taken during Phase 1 persist because they work and no one notices until something bad happens.

**How to avoid:**
1. **Bind to 127.0.0.1 in Phase 1**, not 0.0.0.0. This ensures the app is strictly localhost-only and the network cannot reach it even accidentally. Document explicitly: "to add remote access, change the binding and add auth."
2. **Design the API as if auth will exist.** Every route handler should have a placeholder `req.user` context (even if it's always the hardcoded single user object). This means Phase 2 can insert real authentication without touching route logic.
3. **Set explicit CORS policy from day one**: `cors({ origin: 'http://localhost:PORT' })`. Never `*`.
4. **No sensitive data in URLs.** Case names and IDs go in request bodies or headers, not in query strings that end up in access logs.
5. **Document the Phase 2 security checklist** in the codebase now: what changes are required before the app is exposed beyond localhost. This prevents "I'll add auth later" from becoming "it's fine, only I know the URL."

**Warning signs:**
- Server configured with `app.listen(3000)` (binds 0.0.0.0 by default in Node.js)
- CORS configured as `app.use(cors())` with no origin restriction
- No `req.user` or equivalent placeholder in route handlers
- "We'll add auth when we do remote access" exists only as a mental note, not a written checklist

**Phase to address:** Phase 1 (MVP) for the localhost binding and CORS constraints. Phase 2 for authentication itself. The binding is a one-line fix now that prevents a major exposure later.

---

### Pitfall 12: DST Edge Case — Deadline Appears on Wrong Day Around Spring/Fall Transition

**What goes wrong:**
A hearing is scheduled for a Sunday in March (the day DST springs forward in the US). The attorney enters the date as "2027-03-14". The date is stored correctly as a string. But the calendar view calculates which week-column to render the deadline in using a `Date` object: `new Date("2027-03-14").getDay()`. Due to UTC midnight drift, this instantiates a moment in UTC that, when converted to local time, falls on Saturday March 13. The deadline appears in the Saturday column. The attorney sees Saturday and assumes the hearing is Saturday. (Note: this is a variant of Pitfall 1 but manifests specifically in the week-column calculation, and DST makes it worse because the offset changes.)

Additionally: "today" comparisons made near midnight during a DST transition can produce wrong results if the comparison uses `Date` arithmetic rather than string comparison of `YYYY-MM-DD`.

**Why it happens:**
Calendar rendering logic tends to use `Date` objects for column/row placement. Even a developer who correctly stores dates as strings often converts them back to `Date` objects for display math.

**How to avoid:**
1. All calendar grid placement logic must work purely with the `YYYY-MM-DD` string. Parse year, month, and day components with string splitting, not with `new Date()`.
2. Implement a `parseLocalDate(str)` utility: `const [y,m,d] = str.split('-').map(Number); return new Date(y, m-1, d, 12, 0, 0);` — noon local time avoids DST boundary issues.
3. "Is today?" comparison: compare `YYYY-MM-DD` strings directly. `deadline.date === getTodayString()` where `getTodayString()` uses `Intl.DateTimeFormat('en-CA').format(new Date())`. Never compare `Date` objects or timestamps for date equality.
4. Write a test suite covering: deadline on last Sunday in March, deadline on first Sunday in November, deadline on December 31.

**Warning signs:**
- Calendar uses `new Date(deadlineString).getDate()` or `.getDay()` for column placement
- No tests run with `TZ=America/New_York` or `TZ=America/Chicago`

**Phase to address:** Phase 1 (MVP). Build the `parseLocalDate` utility and use it consistently. Write the DST test cases before shipping.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Store dates as Unix timestamps (integers) | Simple arithmetic for sorting | Every display path does timezone math; midnight drift for date-only use | Never for date-only deadlines |
| Optimistic UI with toast-only error feedback | Feels fast | Silent data loss for the highest-stakes feature | Never for mutation confirmation in a legal tool |
| `npm run dev` as the production startup method | Zero setup time | App disappears at reboot; no crash recovery | Never for primary daily use |
| `PRAGMA synchronous = OFF` | Marginally faster writes | Database corruption on crash/power loss | Never |
| Bundling Sentry or Posthog for error visibility | Easy debugging | Client data exfiltration; violates privacy constraint | Never in v1 |
| Bind server to `0.0.0.0` for "easy" LAN testing | No config change needed | App exposed to local network with zero auth | Acceptable briefly in development, never in production |
| Copy `.db` file directly for backups | Simple | Incomplete backup if WAL is active; corruption risk | Never; use `VACUUM INTO` instead |
| Skip `autocomplete="off"` on forms | Saves one attribute | Case names uploaded to Google autofill sync | Never for a sensitive-data form |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| SQLite via Drizzle/Prisma ORM | ORM returns `Date` objects for `TEXT` date columns | Map date columns to `string` in the ORM schema; never return a `Date` object for a date-only field |
| Windows wallpaper API | Using `SystemParametersInfo` with in-place file overwrite | Use `IDesktopWallpaper` COM interface; write to a new filename each generation |
| Windows service (NSSM) | Not setting the app directory and env vars in the service config | Set `AppDirectory`, `AppEnvironmentExtra TZ=America/...`, and `AppStdout`/`AppStderr` log paths in NSSM config |
| Node.js `Date` object in server-side rendering | Server TZ differs from user TZ (WSL defaults to UTC) | Never use `new Date()` for "today" calculations server-side; delegate all date grouping to the client |
| Reverse proxy (Phase 2) | Forgetting to restrict the app to 127.0.0.1 before adding proxy | Bind to localhost in Phase 1; proxy passes through as the only external path |
| Chrome autofill | Autofill caches case names from form submissions | `autocomplete="off"` on form; non-obvious `name` attributes on sensitive fields |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Rendering all deadlines in the DOM simultaneously on a dense month view | Calendar scrolls slowly; interactions stutter; high memory on 32:9 showing 3 months | Use windowed/virtualized rendering for list view; for calendar grid, limit visible cells and lazy-load deadline chips within cells | Noticeable at ~200+ deadline elements in a single calendar render; may not hit this threshold for a solo practitioner but the ultrawide multi-month layout multiplies cell count |
| Re-fetching all deadlines on every keystroke in the filter input | Network waterfall on each filter character; UI jank | Debounce filter input (150ms); filter client-side against already-fetched data | Immediate — any delay on filter is perceptible |
| Large background images in the wallpaper renderer (uncompressed PNG at 7680×2160) | Slow generation; high disk I/O on each refresh cycle | Generate at 1/2 resolution for wallpaper (3840×1080); the desktop doesn't need full 4K fidelity for calendar text | Wallpaper generation taking >2 seconds signals this is a problem |
| SQLite queries without indexes on `deadline_date` and `case_label` | List view queries take measurable time as data grows | Add composite index on `(deadline_date, case_label)` at schema creation | Unlikely to matter below 5,000 rows but costs nothing to add |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Third-party error tracking capturing unhandled exceptions | Deadline content and case names sent to external server; attorney-client privilege violation | No external error tracking in v1; log locally with Winston/pino |
| `0.0.0.0` binding without awareness | App reachable on local network (home network, office network) with no auth | Explicitly bind to `127.0.0.1`; document the change needed for Phase 2 |
| No HTTPS even on localhost for Phase 2 | Credentials sent in plaintext when remote access is added | Plan for TLS at the reverse proxy layer before enabling remote access; do not store credentials in plain config files |
| Browser autofill syncing case names | Privileged client data uploaded to Google/browser account | `autocomplete="off"` on all deadline form fields |
| Backup files stored alongside the primary database | One deletion event or ransomware hit destroys both | Store backups to a separate directory or external drive; document this in setup |
| CORS `*` or missing CORS policy | Once remote access exists, any website the user visits can query the API | Explicit origin restriction from Phase 1 |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Auto-dismissing toast as sole save confirmation | User misses error; believes deadline was saved when it wasn't | Persistent in-context error state; "last saved" timestamp on the form |
| "Today" computed server-side | Deadline groupings wrong during evening hours; "today" shows wrong day | Compute all date groupings in the browser using local timezone |
| Filter state not preserved across navigation | User filters to a specific case, opens a deadline, goes back, filter is reset | Persist filter state in URL query params or sessionStorage |
| No visual distinction between date-only entry and date-time entry | User confused whether time matters; enters times in the date field | Make the date field explicitly date-only (date picker, no time component); show "All-day deadline" label |
| Overdue deadlines not visually distinct | Past deadlines blend with upcoming ones; user misses that a deadline has passed | Color past deadlines differently (muted red, strikethrough option) — a passed deadline that wasn't completed needs to be noticed |
| Week starts on Sunday vs Monday ambiguity | Calendar columns misaligned with user's mental model for a work week | Make week-start configurable in settings (US legal work week is Monday-Friday) |
| Ultrawide calendar with no sticky today indicator | User loses their place when navigating months | Sticky "jump to today" button; auto-scroll today into view on load |

---

## "Looks Done But Isn't" Checklist

- [ ] **Date storage:** Dates round-trip through the API and back to the calendar without shifting by one day — verify with `TZ=America/New_York` in tests
- [ ] **DST test:** Deadline entered as "last Sunday in March" renders on the correct calendar column after timezone conversion
- [ ] **SQLite backup:** Backup file is a valid, complete SQLite database — verify with `sqlite3 backup.db "SELECT COUNT(*) FROM deadlines;"` after a backup run
- [ ] **WAL PRAGMAs:** Server startup log shows `journal_mode=wal` and `synchronous=1` (NORMAL)
- [ ] **Save confirmation:** Simulate a 500 error on save; verify the user sees a persistent error state, not a dismissing toast
- [ ] **Localhost binding:** `netstat -ano | findstr :PORT` shows the server listening on `127.0.0.1`, not `0.0.0.0`
- [ ] **Autocomplete off:** Open DevTools on the deadline form; verify no autofill suggestions appear in the case label field
- [ ] **No external calls:** Run the app for 5 minutes with browser DevTools network tab open; verify no outbound requests to non-localhost hosts
- [ ] **Windows service:** Reboot the machine; verify the app is running without manual intervention
- [ ] **Overdue visibility:** Enter a deadline for yesterday; verify it is visually distinct from upcoming deadlines
- [ ] **"Today" grouping:** At 11 PM local time, verify the list view shows today's deadlines in "Today" (not "Overdue")
- [ ] **Wallpaper on-save invalidation (Phase 2):** Edit a deadline; verify the wallpaper updates within 5 seconds, not at the next scheduled refresh

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Date shift bug discovered after data entry | HIGH | Export all deadline dates; compare entered dates against stored dates; correct each shifted record manually; fix the bug; re-import |
| SQLite corruption from crash | HIGH if no backup; LOW if backup exists | Stop the server; run `sqlite3 deadlines.db "PRAGMA integrity_check"`; if corrupt, restore from latest `VACUUM INTO` backup; verify backup recency |
| Backup copies only `.db` without WAL | HIGH | Stop the server immediately before any new writes; do a fresh `sqlite3 deadlines.db ".backup consistent.db"` to get a consistent snapshot while the WAL is still present |
| App not running after reboot, deadlines not entered | MEDIUM | Start app manually; retroactively enter missed deadlines; set up NSSM service to prevent recurrence |
| Sentry/telemetry discovered post-install | MEDIUM | Remove the package; audit git history for when it was added and what data could have been sent; notify relevant parties of potential data exposure |
| Wallpaper shows stale data after edit (Phase 2) | LOW | Trigger manual wallpaper refresh via admin endpoint; investigate why on-save invalidation didn't fire |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| UTC midnight drift (date-only) | Phase 1 | Test with `TZ=America/Chicago`; assert deadline dates round-trip correctly |
| SQLite WAL backup inconsistency | Phase 1 | Confirm `VACUUM INTO` backup runs on startup; restore backup and count records |
| SQLite `synchronous = OFF` | Phase 1 | Check PRAGMA values in startup log |
| Silent save failure via toast | Phase 1 | Inject 500 error on save endpoint; verify persistent error UI |
| "Today" computed in wrong TZ | Phase 1 | Test at 11 PM local; verify list groupings use client-side date |
| App stops at reboot | Phase 1 | Reboot machine; verify app is running without manual start |
| npm telemetry / third-party tracking | Phase 1 | Network audit; `package.json` review |
| Browser autofill saving case names | Phase 1 | DevTools autofill check on deadline form |
| DST column placement bug | Phase 1 | DST boundary unit tests |
| Wallpaper stale data race | Phase 2 | Edit deadline; measure time to wallpaper update |
| Windows DPI/multi-monitor wallpaper | Phase 2 | Visual check on target hardware at actual DPI |
| Phase 1 no-auth assumptions | Phase 1 (binding/CORS) + Phase 2 (auth) | Verify 127.0.0.1 binding; CORS origin restriction in code |

---

## Sources

- ECMAScript spec on date-only string parsing (UTC assumption): https://tc39.es/ecma262/#sec-date-time-string-format
- JavaScript date/timezone survival guide: https://www.ursahealth.com/new-insights/dates-and-timezones-in-javascript
- 10 JS date-time bugs that survive code review: https://medium.com/@connect.hashblock/10-js-date-time-bugs-that-survive-code-review-d25883676e0b
- SQLite WAL mode documentation: https://sqlite.org/wal.html
- SQLite consistent backups in WAL mode: https://sqlite.work/ensuring-consistent-backups-in-sqlite-wal-mode-without-disrupting-writers/
- SQLite production setup best practices: https://oneuptime.com/blog/post/2026-02-02-sqlite-production-setup/view
- Toast notification UX problems (HN discussion): https://news.ycombinator.com/item?id=41298794
- DST calendar display bugs (Outlook precedent): https://www.slipstick.com/outlook/calendar/time-zone-dst-calendar-display-bug-in-outlook/
- Windows 11 wallpaper API breaking change (`WM_SETTINGCHANGE` no longer broadcast): https://learn.microsoft.com/en-us/answers/questions/5771029/windows-11-changing-wallpaper-in-the-settings-app
- NSSM (Node.js Windows service): https://www.ankri.de/nssm/
- Browser autofill privacy exposure: https://internetprivacy.com/what-your-browser-autofill-is-quietly-exposing/
- Legal malpractice and missed deadline statistics: https://caretlegal.com/blog/malpractice-for-missed-deadlines-a-litigators-constant-fear-how-to-curb-it/
- Reverse proxy security assumptions: https://blog.devsecopsguides.com/p/secure-by-design-the-reverse-proxy

---
*Pitfalls research for: self-hosted single-user legal deadline/calendar webapp*
*Researched: 2026-05-20*

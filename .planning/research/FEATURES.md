# Feature Research

**Domain:** Legal deadline tracking / case calendar (self-hosted, single-user, solo practitioner)
**Researched:** 2026-05-20
**Confidence:** HIGH (stack confirmed against live tool docs + multiple sources per claim)

---

## Context: Why This Domain Is High-Stakes

Missed deadlines are the #1 source of legal malpractice claims (Lawyer Mutual data). Missing a statute of limitations typically results in case dismissal with no recourse; missing a filing deadline can trigger sanctions. This shapes every UX decision: the tool must make "no deadline is invisible" a near-certainty, not a side effect of good habits.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features the user will assume exist. Missing these = product feels incomplete or untrustworthy.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Calendar month/week view** | Every calendar tool since 2000 has this. Users navigate time mentally in months. | S | Standard grid; highlight days with deadlines. No time-of-day needed (date-only). |
| **Chronological list view (grouped by date)** | Lawyers think "what's happening this week" not "what's on the 14th." Bucket view is table stakes for deadline-heavy workflows. | S | Groups: Today / This Week / Next Week / Later (or exact-date headers). |
| **Deadline CRUD (create, edit, delete)** | Without this the tool is read-only. Fast entry is critical — lawyers won't use a slow form. | S | Modal or slide-in panel; pre-fill date field to selected calendar cell. |
| **Color-coding by deadline type** | MyCase, PracticePanther, PracticeMaster, Smokeball — all do this. Users are trained to expect it. | S | Map: Filing=blue, Hearing=red, Deposition=orange, SOL=purple, Response=green, Status Conf=teal, Other=gray. Palette user-configurable later. |
| **Overdue / today visual differentiation** | Deadlines in the past that aren't marked done must scream. "Due today" must be unmissable. | S | Color shift (red for overdue, amber for today), not just a badge. Apply in both views. |
| **Filter by case label** | Users track many cases. Focusing on one case is the #1 filter in every legal calendar tool reviewed. | S | Dropdown or typeahead; multi-select is a differentiator, single-select is table stakes. |
| **Filter by deadline type** | Lawyers often ask "when are all my hearings?" Color coding without filter is incomplete. | S | Checkbox or tag filter panel. |
| **Filter by date range / time window** | "Show me the next 30 days" is basic. MyCase, PracticePanther, all tools offer this. | S | Preset buttons (Today / This Week / This Month / All) + custom range. |
| **Form field: date, case, type, description** | Defined in PROJECT.md. These four fields are the minimum meaningful record. | S | Date picker + case typeahead (from existing labels) + type dropdown + free text. |
| **"Today" anchor / jump-to-today** | Every calendar app (Google Calendar `T` key, Outlook, Apple Calendar) has this. Disorienting when absent. | S | Button in header + `T` keyboard shortcut. |
| **Persistent data (survives refresh)** | Obviously. SQLite or equivalent local store. | S | Not noteworthy except that local-first = no cloud dependency to break. |
| **Fast load / instant interaction** | PROJECT.md constraint: sub-100ms perceived. Legal tools are notorious for sluggishness; a fast local tool is its own differentiator. | S | Local server, minimal bundle, avoid round-trip blocking. |

**Deadline type vocabulary (from legal domain research):** Filing, Hearing, Deposition, Statute of Limitations, Discovery Cutoff, Expert Disclosure, Response/Opposition, Pretrial Conference, Status Conference, Trial, Mediation, Arbitration, Other. Phase 1 should ship a curated default set (~8-10 types) — the user finalizes during requirements.

---

### Differentiators (Competitive Advantage)

Features that improve the experience beyond what's expected. Each is justified by the product's specific context.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Keyboard shortcuts: `n` new deadline, `e` edit, `Delete`/`Backspace` delete, `t` today, `j`/`k` nav forward/back, `?` show help** | Google Calendar, Gmail, Notion all use vim-derived nav. Power users expect it. Lawyers who live in the app all day will love `n` + form fields. | S | Implement via global keydown listener; disable when modal/input is focused. Show shortcut hints in UI. `?` modal is a nice touch. |
| **`Esc` closes modal / cancels edit** | Universal UX convention; every modal that doesn't do this feels broken to keyboard users. Technically table stakes but often skipped in small apps. | S | Wire Esc globally to close the active modal. |
| **Ultrawide multi-pane layout (calendar + list + detail side-by-side)** | This user has a 57" 32:9 display. Every other tool is designed for 1080p or 1440p laptops. Using the screen intentionally is a daily delight. | M | Three columns: calendar (left), date-grouped list (center), deadline detail/edit (right). Collapse to two or one on smaller screens. |
| **`g` / date-jump keyboard shortcut** | Google Calendar's `g` (go to date) pattern. Useful when you need to check "what's due on September 8th" without scrolling. | S | Open a small date-picker popover, navigate calendar to that date. |
| **Inline / click-to-select detail panel** | Clicking a deadline in list or calendar opens detail in the right pane (not a full-page nav). Keeps context, no back button needed. | S | Right pane shows full detail + edit button. Edit opens form in-place or same pane. |
| **"This week" / "overdue" quick-filter chips** | Fast-access temporal filters. Legal workers check "what's due this week" every morning. One click, not three. | S | Chip row above list: Overdue / Today / This Week / This Month / All. Persists across sessions (or resets to "This Week" on load). |
| **Case autocomplete / typeahead on entry form** | Cases are free-text labels, but the user re-enters the same case names repeatedly. Autocomplete from existing labels prevents typos that break filtering. | S | Datalist or custom dropdown filtered by prefix. |
| **iCal / .ics feed export** | CosmoLex, LawToolBox, Smokeball all offer iCal export. Lets the user subscribe in Outlook or Apple Calendar for passive awareness on phone. Low implementation cost, high value. | S | Generate a static .ics endpoint (or downloadable file) filtered by case/type. webcal:// URL for subscription. |
| **URL deep-link to specific date / case** | e.g., `/#/2026/09` or `/?case=Smith+v+Jones`. Makes it bookmarkable. Lets the user open "this month" directly. Standard SPA routing. | S | Hash-router or path-based routing. Not expected, but noticed when absent. |
| **Past-deadline visual state ("done" or just greyed)** | Once a deadline passes, it clutters the view. A simple "mark complete" toggle (or auto-grey-past-dates after X days) keeps the list clean. | S | Toggle per deadline. Default list view hides completed; toggle shows them. |
| **Conflict / same-day density indicator** | When multiple deadlines fall on the same day (especially a hearing + filing), a visual density cue in the calendar view (badge count or dot count) warns without opening anything. | S | In month view: dot count or "+N more" badge per day. In list view: natural — they're all listed. |
| **Wallpaper-mode render endpoint (Phase 2 seed)** | A `/wallpaper` route that renders the next 14 days as a clean, high-contrast image suitable for desktop wallpaper. Serves the Phase 2 wallpaper feature without requiring a separate renderer. | M | Static or server-rendered; Puppeteer or html-to-image for Phase 2. Design the route in Phase 1, wire it to a real renderer in Phase 2. |
| **Deadline count / summary in page title or favicon badge** | "Case Calendar (3 due today)" in the browser tab. Visible when the user has other tabs open. Especially relevant for the "lost in Chrome tabs" pain point from PROJECT.md. | S | Update `document.title` dynamically; favicon badge is harder (canvas-based) — optional. |

---

### Anti-Features (Deliberately NOT Building)

Features that seem valuable but are excluded by scope or because they create more problems than they solve. Aligned with PROJECT.md "Out of Scope."

| Feature | Why Requested | Why Excluded | What We Do Instead |
|---------|---------------|--------------|-------------------|
| **Court-rules deadline calculation (CalendarRules / LawToolBox style)** | Automatically computing 80+ related deadlines from a trial date is incredibly valuable. | Enormous scope: requires a jurisdiction-rules database, maintenance, holiday calendars, per-state logic, and ongoing updates. Clio acquired CalendarRules to get this capability — it's a product in itself. For a solo practitioner who knows their deadlines, manual entry is sufficient and safer than a misconfigured auto-calc. | User enters dates manually. Types and descriptions communicate the deadline chain. |
| **Multi-user / paralegal sharing / firm-wide calendar** | Firms want everyone on one calendar. | User is solo. Auth + permissions would dominate Phase 1 complexity for zero benefit. | No auth; single-user local app. If the user hires a paralegal someday, this becomes a Phase N rewrite. |
| **Full matter management (notes, contacts, parties, documents)** | Clio, MyCase, PracticePanther all bundle this because firms want one tool. | This is a deadline tracker, not a case management system. Feature sprawl in this direction competes with tools that have 10+ year head starts. | Cases are just labels. If the user needs matter management, Clio/MyCase exist. |
| **Real-time push alerts (browser push, SMS)** | Proactive notifications prevent missed deadlines. | In-browser push requires service workers, permission flows, and a notification infrastructure. SMS requires a third-party gateway (Twilio). Both add non-trivial complexity and are out of scope for Phase 1. | Email digest (Phase 3) + wallpaper ambient view (Phase 2) handle proactive awareness without push infrastructure. |
| **Time-of-day on deadlines** | Hearings have a specific time. | Legal deadlines are date-bound; hearing times matter for scheduling but not for deadline tracking. Adding time adds a datetime picker, timezone logic, and sort complexity. Hearing time can go in description. | Free-text description field. "9:00 AM Dept. 14" in description is sufficient. |
| **Audit trail / change history** | Malpractice defense sometimes requires proving when a deadline was entered. | Single user, local app, no compliance requirement. History adds UI complexity (who changed what, when) for no practical value to a solo practitioner who trusts themselves. | Edits are in-place. If the user needs this, a future "log changes" feature is a small addition. |
| **Mobile-first editing** | Read deadlines on phone while at courthouse. | Full mobile editing UX (touch targets, virtual keyboard layout, offline sync) is a different product. The user explicitly deferred this. | Responsive read-only view on mobile is fine. Phase 2 remote access will make the webapp readable on phone. |
| **AI-extracted deadlines from filings / documents** | Upload a scheduling order; AI extracts all dates automatically. | High complexity, requires LLM integration, PDF parsing, hallucination risk on legal dates (catastrophic if wrong). The value is real but the risk/complexity ratio is wrong for v1. | Manual entry; NL quick-add (Phase 4) handles natural-language input for the power-user shortcut. |
| **Calendar sync (Google Calendar, Outlook integration)** | Users already live in Google/Outlook. | Sync requires OAuth flows, token management, conflict resolution, and an ongoing sync job. The reason to build this app is precisely because Google/Outlook don't model legal deadlines well. | iCal export (one-way, read-only) gives Outlook/Apple Calendar visibility without sync complexity. |
| **Recurring deadlines / recurring events** | Court status conferences recur monthly. | Recurring logic (end date, nth weekday, skip holidays, recalculate on drag-reschedule) is complex to get right and rarely needed for legal deadlines which are specific, not recurring. | User creates separate deadlines. If they have a standing monthly conference, a quick-duplicate function (Phase 1.5 differentiator) is the right answer. |
| **Drag-and-drop date rescheduling** | Dragging an event to a new day is standard in Google Calendar. | Sounds simple, is not. Requires calendar cell drop targets, touch support, undo, and conflict with the click-to-select interaction. Adds complexity for a feature where "edit the date field" is equally fast for a keyboard-oriented user. | Edit button opens form; date field is a focused input. Fast enough. |

---

## Feature Dependencies

```
[Deadline CRUD]
    └──requires──> [Case label autocomplete] (needs existing case list)
    └──requires──> [Deadline type vocabulary] (must define type list before form)

[Calendar month view]
    └──requires──> [Deadline CRUD] (nothing to show without data)
    └──enhances──> [Color-coding by type] (color dots on calendar cells)
    └──enhances──> [Same-day density indicator] (badge count per day)

[List view (date-grouped)]
    └──requires──> [Deadline CRUD]
    └──enhances──> [Quick-filter chips] (Today/This Week/Overdue)
    └──enhances──> [Filter by case / type / date range]

[Filter by case]
    └──requires──> [Case label autocomplete] (same label list)

[Keyboard shortcuts]
    └──enhances──> [Deadline CRUD] (`n` opens new form)
    └──enhances──> [Calendar navigation] (`j`/`k`, `t`, `g`)
    └──enhances──> [Inline detail panel] (`e` to edit selected)
    └──requires──> [? shortcut help modal] (discoverability)

[Ultrawide multi-pane layout]
    └──enhances──> [Calendar view] (left pane)
    └──enhances──> [List view] (center pane)
    └──enhances──> [Inline detail panel] (right pane)
    └──conflicts──> [Mobile-first editing] (different layout paradigm — out of scope)

[iCal feed export]
    └──requires──> [Deadline CRUD] (data must exist to export)
    └──requires──> [Filter by case] (to export per-case feeds)

[URL deep-linking]
    └──requires──> [Calendar view / list view] (something to link to)
    └──enhances──> [Browser title with deadline count] (tab identification)

[Wallpaper-mode render endpoint]
    └──requires──> [Deadline CRUD]
    └──enhances──> [Color-coding by type] (same palette)
    └──requires──> [Phase 2: headless render / image gen] (full feature deferred)

["Mark complete" / past-deadline state]
    └──enhances──> [List view] (hiding completed clears clutter)
    └──enhances──> [Overdue visual state] (overdue = past + not complete)
```

### Dependency Notes

- **Case autocomplete requires a case list:** Autocomplete must query existing case labels from the deadline store. This means the case label is not a separate entity (it's just a string on deadlines), but the query "give me distinct case labels" must work fast.
- **Quick-filter chips depend on date-grouped list view:** The chips are navigation into the list view; the list view must support bucketed groups for the chips to have meaning.
- **Keyboard shortcuts require focus management:** When a form/modal is open, global shortcuts must be suspended to avoid accidentally triggering `n` (new) while typing a description. This is subtle but critical.
- **Ultrawide layout conflicts with mobile editing:** The three-pane layout collapses gracefully but the collapsed single-pane mobile layout is a different interaction model. Phase 1 targets desktop; mobile read-only is acceptable.
- **iCal export enhances but doesn't require calendar sync:** One-way export (download or webcal feed) is independent of any sync logic. It's a read-only projection of the local data.

---

## MVP Definition

### Launch With (Phase 1)

These are the exact features in PROJECT.md Active requirements, confirmed as necessary by domain research.

- [x] **Deadline CRUD via form** — Core function; nothing else works without it
- [x] **Four fields: date, case label, type, description** — Minimum meaningful record
- [x] **Typed deadlines with color-coding** — Finalize ~8-10 type vocabulary during requirements step
- [x] **Overdue / today visual differentiation** — Safety-critical; makes missed deadlines visible
- [x] **Calendar month view** — Temporal orientation; standard expectation
- [x] **Date-grouped list view** — "Today / This Week / Next Week / Later" buckets
- [x] **Filter by case, date range, type** — Core workflow filter
- [x] **Ultrawide multi-pane layout (responsive collapse)** — Primary design target per PROJECT.md
- [x] **Keyboard shortcuts: n, t, j/k, e, Delete, Esc, ?** — Power-user baseline; low cost, high daily value
- [x] **Case label autocomplete** — Prevents typos that break filtering
- [x] **Quick-filter chips: Overdue / Today / This Week / This Month / All** — One-click temporal nav
- [x] **"Mark complete" toggle** — Keeps list clean; overdue = past + not complete
- [x] **Page title deadline count** — Visible in Chrome tab; addresses "lost in tabs" pain

### Add After Validation (Phase 1.x)

- [ ] **iCal / webcal feed export** — Once the data model is stable; low complexity, high value for Outlook users
- [ ] **URL deep-linking to date / case** — Once routing is in place; makes bookmarking work
- [ ] **`g` go-to-date shortcut** — Once keyboard shortcut infrastructure is in place
- [ ] **Same-day density indicator (calendar badge count)** — Cosmetic improvement to calendar view; add once layout is stable
- [ ] **Quick-duplicate deadline** — Useful for standing conferences; simpler than recurring events

### Future Consideration (Phase 2+)

- [ ] **Remote access** — Phase 2 per PROJECT.md; requires network exposure and potentially auth
- [ ] **Wallpaper-mode render endpoint** — Phase 2; requires headless renderer (Puppeteer or html-to-image)
- [ ] **Email digest** — Phase 3; requires mail infrastructure
- [ ] **Natural-language quick-add** — Phase 4; requires NL parsing (local LLM or pattern matching)

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Deadline CRUD | HIGH | LOW | P1 |
| Color-coding by type | HIGH | LOW | P1 |
| Overdue / today visual state | HIGH | LOW | P1 |
| Calendar month view | HIGH | LOW | P1 |
| Date-grouped list view | HIGH | LOW | P1 |
| Filter by case / type / date | HIGH | LOW | P1 |
| Ultrawide multi-pane layout | HIGH | MEDIUM | P1 |
| Keyboard shortcuts | HIGH | LOW | P1 |
| Case label autocomplete | HIGH | LOW | P1 |
| Quick-filter chips | HIGH | LOW | P1 |
| Mark complete / past-deadline state | MEDIUM | LOW | P1 |
| Page title deadline count | MEDIUM | LOW | P1 |
| iCal export | MEDIUM | LOW | P2 |
| URL deep-linking | MEDIUM | LOW | P2 |
| `g` go-to-date shortcut | MEDIUM | LOW | P2 |
| Same-day density badge | LOW | LOW | P2 |
| Quick-duplicate deadline | MEDIUM | LOW | P2 |
| Wallpaper render endpoint | HIGH | MEDIUM | P3 (Phase 2) |
| Email digest | HIGH | MEDIUM | P3 (Phase 3) |
| NL quick-add | MEDIUM | HIGH | P3 (Phase 4) |

**Priority key:**
- P1: Must have for Phase 1 launch
- P2: Add after Phase 1 is stable (Phase 1.x)
- P3: Future phase, don't let it shape Phase 1 architecture

---

## Competitor Feature Analysis

Research covered: Clio, MyCase, PracticePanther, LawToolBox, Smokeball, Aderant/Milana, Tabs3/PracticeMaster, CosmoLex, CARET Legal, ProLaw.

| Feature | Competitor Approach | Our Approach |
|---------|---------------------|--------------|
| **Color-coding** | All tools: color by event type or staff member | Color by deadline type (not staff — solo user) |
| **Views** | Day / Week / Month / Agenda in all tools | Month + date-grouped list; no day view (low value for date-only deadlines) |
| **Filters** | Case, type, staff, status in all tools | Case, type, date range — no staff filter (solo) |
| **Reminders/alerts** | Email, SMS, push in all tools | None in Phase 1; email digest in Phase 3 |
| **Court-rules auto-calc** | LawToolBox, CalendarRules (Clio), PracticePanther+LawToolBox | Deliberately excluded; manual entry |
| **iCal export** | CosmoLex, LawToolBox, most enterprise tools | Phase 1.x differentiator |
| **Multi-user / sharing** | All firm tools | Deliberately excluded |
| **Outlook/Google sync** | Smokeball, MyCase, PracticeMaster | Excluded; iCal export (one-way) instead |
| **Conflict detection** | CARET Legal, shared firm calendars | Not built; solo user, same-day density badge is sufficient |
| **Mobile app** | Clio, MyCase, PracticePanther all have iOS/Android | Responsive web only; read-only on phone |
| **Keyboard shortcuts** | Essentially absent in all reviewed legal tools | Strong differentiator for power users |
| **Ultrawide layout** | No legal tool designs for 32:9 | Primary target; major differentiator |
| **Wallpaper ambient view** | Not seen in any legal tool reviewed | Novel differentiator (Phase 2) |
| **Local-first / privacy** | All reviewed tools are cloud-hosted | Core differentiator; client data never leaves machine |

---

## Ambient Display Research (Phase 2 Wallpaper Feature)

Researched separately since Phase 2 is explicitly planned but must not shape Phase 1 architecture.

**What works in ambient displays:**
- High contrast, minimal chrome — ambient displays are read from across a room or at a glance
- Limited information density — 7-14 items max; more = unreadable at distance
- Strong temporal hierarchy — "today" must be visually primary; "this week" secondary; further = muted
- Color-coded categories — same palette as the webapp; no legend needed if the user already knows the colors

**What doesn't work:**
- Fine-grained typography at wallpaper scale — 7680×2160 is large but wallpaper text gets scaled; avoid anything smaller than ~18px effective
- Light-on-light or dark-on-dark — wallpaper competes with desktop icons; sufficient contrast is critical
- Real-time updates — Wallpaper Engine supports HTML wallpapers but resource-intensive; periodic screenshot/image is the right approach (PROJECT.md: "periodic is fine")
- Too much data — a 90-day calendar as wallpaper is unreadable; "next 14 days list" is the right unit

**Recommended pattern for Phase 2:**
A `/wallpaper` endpoint renders a 7680×2160 (or configured resolution) HTML page showing: (1) today's date large, (2) overdue deadlines in red, (3) next 14 days grouped by date with color-coded type badges. A cron job or scheduled task screenshots this page with Puppeteer and sets it as the Windows wallpaper. The wallpaper updates every hour or on any deadline change.

**Phase 1 implication:** Design the color palette and type vocabulary now. The wallpaper renderer uses the same palette. Do not design Phase 1 with type colors that will need to change in Phase 2.

---

## Deadline Type Vocabulary Recommendation

Based on legal domain research (civil litigation timeline, common deadline categories):

| Type | Color (suggested) | Priority |
|------|-------------------|----------|
| Filing / Submission | Blue | Core |
| Hearing | Red | Core |
| Deposition | Orange | Core |
| Statute of Limitations (SOL) | Purple | Core |
| Response / Opposition | Green | Core |
| Status Conference | Teal | Core |
| Discovery Cutoff | Yellow-Orange | Core |
| Trial | Dark Red / Crimson | Core |
| Expert Disclosure | Indigo | Consider |
| Mediation / Arbitration | Brown/Olive | Consider |
| Pretrial Conference | Steel Blue | Consider |
| Other | Gray | Core (catch-all) |

**Recommendation for Phase 1:** Launch with ~8 core types. Avoid too many — color discrimination degrades above 10 categories. User finalizes the list during requirements. Keep "Other" as a catch-all.

---

## Sources

- [MyCase Legal Calendaring](https://www.mycase.com/features/legal-calendaring/)
- [PracticePanther: 8 Features of the Best Legal Calendar Software](https://www.practicepanther.com/blog/8-features-of-the-best-legal-calendar-software/)
- [LawToolBox Key Differentiators](https://lawtoolbox.com/features/key_differentiators/)
- [Clio: How to Track Court Deadlines](https://www.clio.com/blog/track-court-deadlines-court-rules/)
- [CARET Legal: Calendar Conflict Management](https://caretlegal.com/blog/law-firm-calendar-conflict-management/)
- [Tabs3 PracticeMaster Features](https://www.tabs3.com/products/practicemaster/practicemaster_features.html)
- [Google Calendar Keyboard Shortcuts](https://support.google.com/calendar/answer/37034)
- [Missed Deadlines: A Litigator's Constant Fear (CARET Legal)](https://caretlegal.com/blog/malpractice-for-missed-deadlines-a-litigators-constant-fear-how-to-curb-it/)
- [CosmoLex Legal Calendaring Software](https://www.cosmolex.com/features/legal-calendaring-software/)
- [Gartner: Ambient and Glanceable Displays](https://www.gartner.com/en/information-technology/glossary/ambient-and-glanceable-displays)
- [ICS Files & Calendar Integration Guide](https://www.calen.events/blog/ics-file-calendar-integration-guide)
- [Wallpaper Engine](https://www.wallpaperengine.io/en)
- [Civil Litigation Deadline Cheat Sheet (California)](https://impactattorneys.com/litigation-cheat-sheet/)

---

*Feature research for: Legal deadline tracking — self-hosted single-user solo practitioner webapp*
*Researched: 2026-05-20*

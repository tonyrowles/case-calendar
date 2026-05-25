# Case Calendar

## What This Is

A self-hosted, single-user webapp for a practicing lawyer to track every active case deadline at a glance. Calendar view and date-grouped list view, typed deadlines (filing, hearing, deposition, statute of limitations, etc.), filterable by case, date, and type. Designed to live somewhere unobtrusive but instantly accessible on a cluttered desktop — Phase 1 ships as a fast local webapp; later phases add remote access and a dynamic desktop-wallpaper view so deadlines are visible via Win+D.

## Core Value

**Never lose a deadline.** Every upcoming case deadline must be visible at a glance, editable in seconds, and reachable without hunting through a sea of Chrome tabs.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

(None yet — ship to validate)

### Active

<!-- Current scope. Building toward these. -->

**Phase 1 — Local self-hosted MVP:**

- [ ] Self-hosted single-user webapp, runs locally with no auth
- [ ] Create, edit, and delete deadlines quickly via form + keyboard shortcuts
- [ ] Each deadline has: date (date-only, no time), case label, type, description
- [ ] Typed deadlines with color-coding (filing, hearing, deposition, SOL, response, status conference, other — finalize during requirements step)
- [ ] Calendar view showing deadlines on their dates
- [ ] List view grouped by date (chronological, "today / this week / next week / later" or similar)
- [ ] Filter by case, date range, and type
- [ ] Ultrawide-first multi-pane layout (calendar + list + detail side-by-side on 32:9), responsive collapse for smaller screens
- [ ] Cases are minimal: just a label/string. No client/court/case-number metadata in v1.

**Future phases (deferred, in roughly this order):**

- [ ] Remote access so the webapp is reachable from phone (read-only OK) and traveling laptop
- [ ] Dynamic desktop-wallpaper view (periodic image regeneration, set as Windows wallpaper — visible via Win+D)
- [ ] Email digest reminders (daily or per-deadline)
- [ ] Natural-language quick-add command bar (power-user shortcut alongside the form)

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- **Multi-user / firm-wide / paralegal sharing** — User is solo; auth and access control would dominate v1 complexity for no benefit.
- **Full matter management** (notes, documents, parties, contacts) — This is a deadline tracker, not a case management system. Existing tools (Clio, MyCase) own that space; competing there is out of scope.
- **Court-rules date math** (compute deadlines from triggers, holidays, jurisdiction-specific calendars) — High value but big scope. User enters dates manually for now.
- **Real-time wallpaper updates** (Wallpaper Engine integration, live HTML wallpaper) — Periodic image refresh is sufficient; real-time pushes Phase 2+ scope too far.
- **Mobile-first editing UX** — Phone access is read-only; full editing on phone is not a goal.
- **Time-of-day on deadlines** — Date-only is simpler and matches how legal deadlines are usually thought about. Hearing times can live in the description.
- **Audit history / change tracking** — Edits happen in place. User trusts themselves to remember changes.
- **Proactive alerts in Phase 1** (browser push, SMS, in-app banners) — The wallpaper layer (later) is the intended ambient alert. Email digest is the only proactive channel under consideration.

## Context

- **User:** Solo practicing lawyer with numerous active cases, each with multiple deadlines that change frequently.
- **Pain:** Existing calendar tools (Google Calendar, Outlook) don't slot deadlines into a lawyer's mental model (case → typed deadlines), and they require opening a browser tab that gets lost among many other Chrome instances and tabs.
- **Workstation:** 57" Odyssey Neo G9 (32:9 super-ultrawide, ~7680×2160). Lots of screen real estate, frequently cluttered. Win+D is the user's "show me my desktop" muscle memory, which seeds the eventual wallpaper-as-calendar idea.
- **Privacy:** Client deadlines reflect privileged information. Local-first hosting is a deliberate privacy choice — data never leaves the user's machine in v1.
- **Confidence note:** Phase 1 ships a tool the user wants to use daily; downstream phases (remote, wallpaper, NL) are real but should not pull weight on the v1 design.
- **NL parsing exception (Phase 11):** The natural-language quick-add command bar is the one deliberate exception to the "no third-party data" privacy stance. When ANTHROPIC_API_KEY is set, free text typed into Cmd+K is sent to Anthropic Claude for structured parsing. The exception is scoped to explicit user invocation only; it is disabled when the key is unset. See docs/DEPLOYMENT.md#nl-quick-add-phase-11.

## Constraints

- **Tech stack** — TBD; pick during requirements/roadmap. Bias toward something the user can self-host trivially (single binary, simple `docker run`, or `npm run dev` against a SQLite file). Avoid mandatory cloud services.
- **Hosting** — Local only in v1. Tool must run on the user's machine with no internet dependency. Remote access is a Phase 2+ concern and should not shape v1 architecture beyond "don't make remote access impossible later."
- **Privacy** — All deadline data stays on the user's machine in v1. No third-party analytics, no telemetry, no cloud sync.
- **Performance** — Page load and interactions must feel instant (sub-100ms perceived) — this is a glance-tool, latency kills the use case.
- **Display target** — Ultrawide (32:9, 7680×2160) is the primary design target. The layout must look intentional, not stretched, on that screen, and must collapse gracefully for laptop/phone.
- **Single user** — No auth, no users table, no permissions. Adding multi-user later would be a near-total rewrite; that's an accepted tradeoff.

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Local-first / self-hosted in v1; remote access deferred | Client deadlines are privileged; simpler scope; user is willing to wait for remote access | — Pending |
| Single-user, no auth | Solo practitioner; auth is dead weight in v1 | — Pending |
| Webapp form factor (not native app, not CLI) | Cross-device reach, easy ultrawide layout, eventual wallpaper layer can render the same HTML to an image | — Pending |
| Typed deadlines (filing/hearing/etc.) but no auto-date-math | Typing buys filter/color value cheaply; date math is a large separate scope | — Pending |
| Cases are just labels, not entities with metadata | Keeps v1 surface area tiny; can upgrade later if needed | — Pending |
| Ultrawide-first layout, responsive collapse | Primary use case is the 32:9 monitor; not designing for it would waste the user's screen | — Pending |
| Wallpaper layer deferred to Phase 2+ | Get the webapp right first; wallpaper is risky/novel and shouldn't gate the MVP | — Pending |
| Date-only deadlines, no time-of-day field | Matches how legal deadlines work in practice; time can go in description | — Pending |
| NL parser uses Anthropic Claude (hosted) | Best-in-class reasoning for sparse free-text; ANTHROPIC_API_KEY in .env.local; only invoked when user opens Cmd+K and submits — never invoked for stored/displayed deadlines | Accepted scope deviation from "no third-party data" — only NL inputs leave the machine; structured DB data does not |

> **Note on NL Quick-Add (Phase 11):** NL parser is optional — disabled by default when ANTHROPIC_API_KEY unset; data stays local in that mode. When enabled, only the free text typed into the Cmd+K palette is sent to Anthropic — stored deadlines and case labels are never transmitted.

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-20 after initialization*

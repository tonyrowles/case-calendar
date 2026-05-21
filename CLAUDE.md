<!-- GSD:project-start source:PROJECT.md -->
## Project

**Case Calendar**

A self-hosted, single-user webapp for a practicing lawyer to track every active case deadline at a glance. Calendar view and date-grouped list view, typed deadlines (filing, hearing, deposition, statute of limitations, etc.), filterable by case, date, and type. Designed to live somewhere unobtrusive but instantly accessible on a cluttered desktop — Phase 1 ships as a fast local webapp; later phases add remote access and a dynamic desktop-wallpaper view so deadlines are visible via Win+D.

**Core Value:** **Never lose a deadline.** Every upcoming case deadline must be visible at a glance, editable in seconds, and reachable without hunting through a sea of Chrome tabs.

### Constraints

- **Tech stack** — TBD; pick during requirements/roadmap. Bias toward something the user can self-host trivially (single binary, simple `docker run`, or `npm run dev` against a SQLite file). Avoid mandatory cloud services.
- **Hosting** — Local only in v1. Tool must run on the user's machine with no internet dependency. Remote access is a Phase 2+ concern and should not shape v1 architecture beyond "don't make remote access impossible later."
- **Privacy** — All deadline data stays on the user's machine in v1. No third-party analytics, no telemetry, no cloud sync.
- **Performance** — Page load and interactions must feel instant (sub-100ms perceived) — this is a glance-tool, latency kills the use case.
- **Display target** — Ultrawide (32:9, 7680×2160) is the primary design target. The layout must look intentional, not stretched, on that screen, and must collapse gracefully for laptop/phone.
- **Single user** — No auth, no users table, no permissions. Adding multi-user later would be a near-total rewrite; that's an accepted tradeoff.
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## Recommended Stack
### Core Technologies
| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | 22.x LTS | Runtime for backend server | LTS until April 2027; required by Vite 7 (dropped Node 18); prebuilt binaries for Windows; zero extra install for most Windows devs who already have it. Simpler than Bun for this use case (see Alternatives section). |
| Hono | 4.12.x | HTTP API server | Ultrafast, built on Web Standards, trivially serves a React SPA alongside a JSON API. `@hono/node-server` 2.0 adapter drops in cleanly. 14 KB footprint; no magic. |
| React | 19.2 | Frontend UI | Stable, universal React knowledge, all UI libraries in this stack target it first. React 19.2 (Oct 2025) brings compiler and concurrent rendering stable. Nothing in this app needs signals or fine-grained reactivity — React's model is fine. |
| Vite | 7.x | Frontend build + dev server | Standard in 2026. 5x faster than webpack, native ES modules HMR. Requires Node 22. `@tailwindcss/vite` plugin (Tailwind v4) replaces PostCSS config entirely. |
| TypeScript | 5.8+ | Language (both client and server) | End-to-end type safety from DB schema → API response → React component. Zod 4 + Drizzle together eliminate the "types drift" class of bugs. |
| SQLite (via better-sqlite3) | 11.x / Node 22 | Database | Perfect single-user local-first fit: one file, zero server, trivially backed up, WAL mode makes reads non-blocking. `better-sqlite3` is synchronous and fastest on Node (Bun's built-in is faster but Bun has higher Windows friction — see Alternatives). |
| Drizzle ORM | 0.40.x (drizzle-orm) + drizzle-kit 0.31.x | Type-safe DB queries + migrations | Lightest TS-first ORM: ~7.4 KB gzipped, zero dependencies, schema-as-code, `drizzle-kit push` for rapid iteration. Not an abstraction that hides SQL — you stay in control. |
| Tailwind CSS | 4.x | Styling | CSS-first config (no tailwind.config.js), `@import "tailwindcss"` only, 5x faster builds. Vite-native plugin. Flexbox + grid utilities make ultrawide multi-pane layout straightforward without custom CSS. |
### UI Component and Calendar Libraries
| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-----------------|
| shadcn/ui | Latest (copy-paste, no npm version) | Component primitives | Not a dependency — you own the code. Built on Radix UI (accessible) + Tailwind v4. Includes `Resizable` (react-resizable-panels), `Command` (cmdk), `Calendar` (react-day-picker), `Popover`, `Dialog` — everything this app needs in one coherent system. |
| FullCalendar | 6.x (MIT plugins only) | Month/week calendar view | The only open-source calendar library with production-grade month + week + custom day-grid views, proper event color-coding, React component integration, and JSX-level event content customization. The MIT tier (dayGrid, timeGrid, interaction plugins) covers 100% of Phase 1 needs. Premium ($480/dev/yr) is only needed for resource/timeline views — not required here. |
| react-resizable-panels | 2.x | Multi-pane ultrawide layout | Powers shadcn's `Resizable` component. VSCode-style keyboard-navigable panels, constrainable min/max sizes, horizontal + vertical orientations. Ideal for calendar + list + detail three-pane 32:9 layout. Collapses to single-column on mobile via a size=0 / collapsed prop pattern. |
| react-day-picker | 9.x (via shadcn Calendar) | Date picker in quick-add form | Shadcn upgraded its Calendar component to the latest react-day-picker (v9/v10 as of June 2025 update). Date-only, no time picker, which matches this app's model perfectly. Headless with Tailwind styling means it fits the design system without friction. |
| cmdk | 1.x (via shadcn Command) | Future NL command bar (Phase 2) | The zero-effort path for Phase 2's NL command bar. Powers Linear, Raycast, Vercel. Shadcn's `Command` component wraps it styled-and-ready. Include now at zero cost; wire up the quick-add shortcut (Cmd/Ctrl+N) in Phase 1 to good UX habits. |
### Form and Data Libraries
| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-----------------|
| react-hook-form | 7.76.x | Quick-add form state | Minimal re-renders, uncontrolled inputs, built-in keyboard submission (Enter key on last field). Zero dependencies. The `@hookform/resolvers` package connects it to Zod 4 for schema validation. |
| Zod | 4.x | Schema validation (shared client + server) | 14x faster than Zod 3, 57% smaller. Define deadline shape once; use same schema for API request validation on the server (via Hono middleware) and form validation on the client. Eliminates dual schema drift. |
| TanStack Query | 5.x | Client-side data fetching and cache | Handles the CRUD loop cleanly: `useQuery` for deadline lists, `useMutation` + `invalidateQueries` for create/update/delete. Keeps UI in sync without manual state management. This beats Zustand for server-derived data; no Redux needed. |
| date-fns | 3.x | Date formatting and arithmetic | Lightweight, tree-shakable, modular. Used by react-day-picker internally. Handles "days until deadline", grouping by week, and formatting display dates. Do not use Moment.js (deprecated) or Luxon (heavier). |
### Development Tools
| Tool | Purpose | Notes |
|------|---------|-------|
| Vite 7 + `@vitejs/plugin-react` | Frontend dev server with HMR | React Refresh via Oxc in Vite 7+ (no Babel needed). Sub-second HMR on any modern machine. |
| `@tailwindcss/vite` plugin | Tailwind v4 Vite integration | Replaces PostCSS pipeline entirely. One plugin, zero config files. |
| drizzle-kit | DB migrations CLI | `npx drizzle-kit push` in dev (no migration files yet), `npx drizzle-kit migrate` for production-style versioned migrations. Also provides Drizzle Studio for browsing the SQLite file. |
| tsx | TypeScript execution for server in dev | `tsx watch src/server/index.ts` for hot-reloading the Hono server during development. |
| Vitest | Unit testing | Same config as Vite, zero setup, runs in Node. Test deadline date logic, filter logic. |
| ESLint + typescript-eslint | Linting | Standard 2026 React linting. |
## Self-Host Deployment Story
- `tsx watch` runs the Hono backend on `localhost:3001`
- `vite` serves the React frontend on `localhost:5173` with HMR and a proxy to `:3001`
## Installation
# Create project
# Backend
# Frontend state and data
# UI
# Calendar
# Dev tooling
## Alternatives Considered
| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Node.js + `@hono/node-server` | Bun | Bun is faster and has built-in SQLite, but as of May 2026 it has more friction on Windows: prebuilt binaries are less reliable, `bun build --compile` embeds a read-only SQLite (all writes lost on exit), and the ecosystem for Windows developers is still Node-centric. Bun is the right answer on Linux/Mac or in Docker. Use it in Phase 2 if you containerize. |
| Hono | Express / Fastify | Express has no TypeScript-native types and is slow by modern benchmarks. Fastify is good but heavier. Hono's Web Standards base means the same code could run on Cloudflare Workers if the user ever wants serverless hosting — a free migration path. |
| React 19 | SvelteKit / Vue | Svelte is leaner but fewer developers know it and the calendar/UI library ecosystem is thinner. FullCalendar React is the most mature calendar integration. React 19 is "boring" in a good way. |
| FullCalendar (MIT) | react-big-calendar | react-big-calendar is last published 1+ year ago (version 1.19.4, ~450K weekly downloads but stagnant). FullCalendar v6 is actively developed, has JSX-level event rendering hooks, better TypeScript, and the MIT plugins cover this use case completely. |
| react-big-calendar | Custom calendar grid | Building a custom calendar grid from scratch is a 2–3 week detour. FullCalendar handles timezone edge cases, overflow rendering, week start day, and keyboard navigation that you'll regret not having. |
| Drizzle ORM | Prisma | Prisma has an external binary ("query engine") that complicates self-hosting and adds startup overhead. Drizzle is pure JS, zero binary, and 10x lighter. For a single-user SQLite app, Drizzle is the correct choice. |
| TanStack Query | Zustand / Redux | Zustand is excellent for pure client state. But deadline data is server-owned (lives in SQLite), so TanStack Query's automatic cache invalidation and background refetch model fits better. Use Zustand only if you later need shared UI state (e.g., selected-pane tracking). |
| Tailwind v4 | Tailwind v3 / CSS Modules | Tailwind v4 has a CSS-first config (no JS config file), is 5x faster, and ships a first-party Vite plugin. The shadcn/ui components are now updated for v4. Starting on v3 would require a migration mid-project. |
| better-sqlite3 | libsql / Turso | libsql is the Drizzle docs' first example because it supports Turso cloud sync — which is Phase 2 territory. For Phase 1 (local-only), `better-sqlite3` is simpler and has prebuilt Windows binaries for Node 22. Swap to libsql in Phase 2 when adding remote sync. |
| date-fns | Day.js / Luxon | Day.js lacks TypeScript-native types and some DST edge cases. Luxon is heavier and chains a different API that conflicts with react-day-picker's expectations. date-fns is what react-day-picker uses internally — use the same library. |
## What NOT to Use
| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Next.js | Massive framework for a problem that doesn't need SSR, routing, or server components. Adds complexity with no return for a local single-page tool. App Router adds confusion when you just need `GET /api/deadlines`. | Vite + Hono (separate frontend/backend) |
| Prisma | External Rust binary ("query engine"), significantly harder to deploy as a single self-hosted process. Startup time adds latency. Overkill for SQLite. | Drizzle ORM |
| react-big-calendar | Last release 1+ year ago, no active maintenance signal, requires more manual implementation for features FullCalendar includes (drag-and-drop, overflow, keyboard nav). | FullCalendar v6 (MIT plugins) |
| Moment.js | Officially deprecated by its own maintainers. Large bundle (~67 KB). Mutable API causes bugs. | date-fns |
| Electron | Turns this into a native app distribution problem. The user specifically wants a webapp (for eventual browser/phone access). Electron adds 100+ MB to the install. | `npm run dev` / PM2 |
| Redux Toolkit | Excessive architecture for a ~200-event CRUD tool. TanStack Query handles server state; the remaining UI state (open panel, active filter) fits in React useState/context. | TanStack Query + React state |
| Docker (for Phase 1) | Adds Docker Desktop dependency on Windows (significant overhead, licensing). Phase 1 is `npm install && npm start`. Docker is the right Phase 2 story for making remote access easy. | npm scripts + PM2 |
| FullCalendar Premium | $480/developer/year. Only needed for timeline/resource views (multi-resource scheduling). The MIT plugins (dayGrid, timeGrid, interaction) cover month view, week view, date clicking, and event drag-and-drop entirely. | FullCalendar v6 MIT plugins |
| SQLite in WAL mode via Bun compile | `bun build --compile` embeds SQLite read-only into the binary (all writes lost on exit). This is confirmed in Bun's own docs. Fine for shipping static data, fatal for a deadline tracker. | Node.js + better-sqlite3 with a database file on disk |
## Phase 2+ Readiness Notes
| Phase 2 Goal | Stack Impact | Action Required |
|--------------|-------------|-----------------|
| Remote access from phone/laptop | None — Hono server is already a standalone HTTP process. | Open firewall port + add a single auth middleware (HTTP Basic or Cloudflare Access). |
| Desktop wallpaper image generation | None — Hono can spawn a scheduled Playwright/Puppeteer job that GETs `/wallpaper-view` and screenshots it. | Add Playwright dev dependency + a `/wallpaper` route + Task Scheduler entry. |
| Email digest | None — add Nodemailer or Resend SDK to Hono server. | Add a cron job (node-cron or OS scheduler) that calls a digest endpoint. |
| NL command bar | None — cmdk (`Command` from shadcn) is already included. | Wire up an LLM API call (OpenAI / local Ollama) behind the command input. |
| Docker packaging | Minor — wrap Hono server + built frontend in a `FROM node:22-alpine` Dockerfile. | Create `Dockerfile` + `.dockerignore`. Consider switching `better-sqlite3` → `libsql` for simpler Linux compat. |
| Replace libsql (Turso sync) | Low — Drizzle supports `libsql` driver drop-in. | Change import from `drizzle-orm/better-sqlite3` → `drizzle-orm/libsql`, update config. |
## Version Compatibility
| Package | Compatible With | Notes |
|---------|-----------------|-------|
| Vite 7.x | Node.js 20.19+ or 22.12+ | Node 18 is EOL and dropped from Vite 7. Use Node 22 LTS. |
| React 19.2 | Vite 7, `@vitejs/plugin-react` 4.x | React 19 stable since Dec 2024, 19.2 Oct 2025. |
| Tailwind v4 | `@tailwindcss/vite` (no PostCSS config) | Do not mix with PostCSS-based Tailwind setup. |
| shadcn/ui | Tailwind v4 + React 19 | As of Feb 2025 shadcn updated all components for Tailwind v4 + React 19. |
| react-day-picker 9/10 | shadcn Calendar (June 2025 update) | shadcn upgraded Calendar in June 2025. If you `npx shadcn add calendar`, you get the current version. |
| FullCalendar 6.x | React 19 | `@fullcalendar/core` is a peer dep of `@fullcalendar/react` — must install both. |
| better-sqlite3 11.x | Node.js 22 | Node 22 prebuilt binaries available on Windows x64. Node 24 binaries were temporarily missing (GitHub issue #1384) — prefer Node 22 LTS. |
| Drizzle ORM 0.40.x | drizzle-kit 0.31.x | ORM and Kit versions move together; check `drizzle-orm/docs/latest-releases` before upgrading either. |
| react-hook-form 7.76.x | React 19, Zod 4 via `@hookform/resolvers` | `@hookform/resolvers` has a first-party Zod 4 resolver. |
| TanStack Query 5.x | React 19 | v5 is the current stable line. Do not use v4 with React 19. |
## Sources
- Context7 `/llmstxt/hono_dev_llms_txt` — Hono Node.js adapter, static file serving, Bun/Node deployment patterns (HIGH confidence)
- Context7 `/llmstxt/orm_drizzle_team_llms_txt` — Drizzle SQLite + better-sqlite3 + bun:sqlite integration (HIGH confidence)
- Context7 `/fullcalendar/fullcalendar-docs` — React integration, custom event content rendering, plugin architecture (HIGH confidence)
- Context7 `/react-hook-form/react-hook-form` — handleSubmit, useForm patterns (HIGH confidence)
- https://hono.dev/docs/getting-started/nodejs — Node.js adapter v2.0, serveStatic (HIGH confidence, official)
- https://bun.com/docs/bundler/executables — Compile to Windows exe, SQLite embedding limitation confirmed (HIGH confidence, official)
- https://orm.drizzle.team/docs/get-started/sqlite-new — better-sqlite3 install commands, node:sqlite driver (HIGH confidence, official)
- https://ui.shadcn.com/docs/changelog/2025-06-calendar — Calendar component upgraded to latest react-day-picker (HIGH confidence, official)
- https://vite.dev/blog/announcing-vite7 — Node 22 requirement, Oxc React Refresh (HIGH confidence, official)
- https://fullcalendar.io/license — MIT vs Premium plugin split confirmed (HIGH confidence, official)
- https://npm-compare.com + npmjs.com — react-big-calendar last release date, FullCalendar activity (MEDIUM confidence, cross-referenced)
- Hacker News thread: Hono + Bun + SQLite personal projects pattern (MEDIUM confidence, community validation)
- Zod v4 release on InfoQ (Aug 2025) — 14x faster, @zod/mini (HIGH confidence, verified against zod.dev)
- react-hook-form npm (7.76.0, published 5 days ago from research date) — HIGH confidence, live npm
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->

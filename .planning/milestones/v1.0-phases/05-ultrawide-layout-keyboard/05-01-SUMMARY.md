---
phase: 05-ultrawide-layout-keyboard
plan: 01
subsystem: layout-infrastructure
tags: [react-resizable-panels, shadcn, test-stubs, wave-0, nyquist]
dependency_graph:
  requires: []
  provides:
    - react-resizable-panels v2 installed
    - src/client/components/ui/resizable.tsx (shadcn primitive)
    - 6 Nyquist W0 stub files (it.todo placeholders)
  affects:
    - Plans 02, 03, 04 (build against these stubs)
tech_stack:
  added:
    - react-resizable-panels v2 (npm dependency)
  patterns:
    - shadcn resizable primitive wrapping react-resizable-panels
    - Nyquist test stubs with it.todo() forward contracts
key_files:
  created:
    - src/client/components/ui/resizable.tsx
    - src/client/hooks/useBreakpoint.test.ts
    - src/client/hooks/useKeyboardShortcuts.test.ts
    - src/client/components/layout/PaneLayout.test.tsx
    - src/client/components/help/ShortcutsDialog.test.tsx
    - src/client/components/help/CommandPaletteShell.test.tsx
    - src/client/App.layout.test.tsx
  modified:
    - package.json
    - package-lock.json
decisions:
  - react-resizable-panels installed via npm (not bundled); v2 per CLAUDE.md recommended stack
  - shadcn CLI (4.8.0) used to generate resizable.tsx — canonical shadcn output, not hand-written
  - All 6 stub files use // @vitest-environment jsdom pragma matching existing client test convention
  - Stub todos worded as exact future test names (forward contracts for Waves 1-3)
metrics:
  duration: ~5m
  completed: 2026-05-23
  tasks_completed: 2
  files_created: 7
  files_modified: 2
  commits: 2
---

# Phase 05 Plan 01: Wave 0 Foundations — Install + Stubs Summary

react-resizable-panels v2 installed, shadcn resizable.tsx generated, and 6 Nyquist W0 test stub files created with 40 it.todo() forward contracts covering every Phase 5 requirement.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Install react-resizable-panels + shadcn resizable | e0cf1fc | package.json, package-lock.json, resizable.tsx |
| 2 | Create 6 Nyquist W0 test stub files | 04d855d | 6 test stub files |

## Verification Results

- `npm ls react-resizable-panels` — installed at v2 (confirmed by npm output)
- `src/client/components/ui/resizable.tsx` — exports ResizablePanelGroup, ResizablePanel, ResizableHandle; uses react-resizable-panels imports; cn util from @/client/lib/utils; Tailwind classes only (no hex literals)
- All 6 stub files exist with // @vitest-environment jsdom pragma and it.todo() entries only
- TYPE-06 (type-color-source.test.ts) — PASS (resizable.tsx introduces no hex literals)
- Full suite: 284 passing, 40 todo, 0 failures

## Deviations from Plan

None — plan executed exactly as written. shadcn CLI ran non-interactively with `--yes` flag and produced the canonical resizable.tsx without fallback needed.

## Stub Coverage Map

| Requirement | Stub File | Todo Count |
|-------------|-----------|------------|
| VIEW-07 | useBreakpoint.test.ts | 7 |
| KBD-01..09, KBD-08 | useKeyboardShortcuts.test.ts | 14 |
| VIEW-06, VIEW-07 | PaneLayout.test.tsx | 7 |
| KBD-07 | ShortcutsDialog.test.tsx | 3 |
| KBD-09 | CommandPaletteShell.test.tsx | 3 |
| Integration | App.layout.test.tsx | 6 |
| **Total** | | **40** |

## Known Stubs

All files in this plan are intentional stubs (it.todo() only). Production implementations land in Plans 02-04. No data-flow stubs that prevent plan goal — the goal of this plan is to establish the test surface, which is fully achieved.

## Threat Flags

None. No new network endpoints, auth paths, or trust-boundary surfaces introduced. Package install is pre-approved in CLAUDE.md recommended stack (T-05-01-SC: accept).

## Self-Check: PASSED

- [x] src/client/components/ui/resizable.tsx — FOUND
- [x] src/client/hooks/useBreakpoint.test.ts — FOUND
- [x] src/client/hooks/useKeyboardShortcuts.test.ts — FOUND
- [x] src/client/components/layout/PaneLayout.test.tsx — FOUND
- [x] src/client/components/help/ShortcutsDialog.test.tsx — FOUND
- [x] src/client/components/help/CommandPaletteShell.test.tsx — FOUND
- [x] src/client/App.layout.test.tsx — FOUND
- [x] Commit e0cf1fc — FOUND
- [x] Commit 04d855d — FOUND
- [x] 284 passing tests, 40 todos, 0 failures

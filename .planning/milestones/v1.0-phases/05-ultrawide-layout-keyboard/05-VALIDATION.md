---
phase: 5
slug: ultrawide-layout-keyboard
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-23
---

# Phase 5 — Validation Strategy

## Test Infrastructure

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 + jsdom |
| Full suite | `cross-env TZ=America/Los_Angeles npm test` |
| Estimated runtime | ~30–40s |

## Per-Task Verification Map

| Task | Plan | Wave | Requirement | Test File | Type |
|------|------|------|-------------|-----------|------|
| 05-01-01 | 01 | 0 | infrastructure | `npx shadcn add resizable` + `npm i react-resizable-panels` | install |
| 05-01-02 | 01 | 0 | VIEW-06/07, KBD-01..09 | 6 W0 stubs (see below) | unit |
| 05-02-01 | 02 | 1 | VIEW-07 | useBreakpoint.test.ts | unit (matchMedia) |
| 05-02-02 | 02 | 1 | KBD-01..09 | useKeyboardShortcuts.test.ts | unit (keydown + typing guard) |
| 05-03-01 | 03 | 2 | VIEW-06 | PaneLayout.test.tsx | unit (DOM assertions per tier) |
| 05-03-02 | 03 | 2 | KBD-07 | ShortcutsDialog.test.tsx | unit |
| 05-03-03 | 03 | 2 | KBD-09 | CommandPaletteShell.test.tsx | unit |
| 05-04-01 | 04 | 3 | integration | App.test.tsx (mount with tier=three; assert all 3 panes render) | integration |
| 05-04-02 | 04 | 3 | regression | Phase 1-4 tests | regression |

## Wave 0 Stub Files

- [ ] `src/client/hooks/useBreakpoint.test.ts` — VIEW-07
- [ ] `src/client/hooks/useKeyboardShortcuts.test.ts` — KBD-01..09
- [ ] `src/client/components/layout/PaneLayout.test.tsx` — VIEW-06/07
- [ ] `src/client/components/help/ShortcutsDialog.test.tsx` — KBD-07
- [ ] `src/client/components/help/CommandPaletteShell.test.tsx` — KBD-09
- [ ] `src/client/App.layout.test.tsx` — integration

## Nyquist

| Check | Pass? |
|-------|-------|
| Every requirement (VIEW-06/07, KBD-01..09) has a row | ✅ |
| Wave 0 stubs precede Wave 1+ live tests | ✅ |

**Deferred:** Visual layout proof at 7680×2160 (manual smoke via `/gsd:verify-work`).

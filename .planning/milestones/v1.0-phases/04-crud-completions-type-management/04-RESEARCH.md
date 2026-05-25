# Phase 4: CRUD Completions & Type Management - Research

**Researched:** 2026-05-23
**Confidence:** HIGH
**Note:** Orchestrator-written inline (long autonomous run; saving an agent spawn). All patterns verified against the existing repo from Phases 1-3.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

Locked decisions (do NOT renegotiate):
- Dual-mode DeadlineForm (single component for create/edit); click row/event to load
- Inline 2-step delete confirmation (no modal)
- Per-row Checkbox for mark/unmark complete; calendar pill gets ✓
- FilterBar Switch "Show completed" → `?completed=1` URL param
- Completed treatment: opacity 0.5 + strikethrough on case label
- `/settings` route with inline Add row + click-to-rename + click-dot-to-recolor + hover Delete
- "Other" type protected at server; in-use blocked with structured 409
- 5 new endpoints: PATCH/DELETE /api/deadlines/:id; POST/PATCH/DELETE /api/deadline-types/:id
- TYPE-06 enforced by a grep test scoped to `src/client/**`
- Pessimistic UX throughout

</user_constraints>

## Phase Requirements

| Req | Coverage |
|-----|----------|
| CRUD-03 | PATCH /api/deadlines/:id + dual-mode DeadlineForm |
| CRUD-04 | DELETE /api/deadlines/:id + 2-step inline confirm |
| CRUD-05 | PATCH /api/deadlines/:id { completedAt } + per-row Checkbox; default hidden |
| CRUD-06 | FilterBar Switch + applyFilters honors showCompleted |
| CRUD-07 | Same PATCH endpoint with completedAt: null + same checkbox |
| TYPE-01 | POST /api/deadline-types + AddTypeRow + ColorSwatchPicker |
| TYPE-02 | PATCH /api/deadline-types/:id {name} + inline rename |
| TYPE-03 | PATCH /api/deadline-types/:id {color} + click-dot ColorSwatchPicker |
| TYPE-04 | DELETE /api/deadline-types/:id + 409 type_in_use guard at server |
| TYPE-05 | Server-side check: name === "Other" → 409 type_protected |
| TYPE-06 | tests/type-color-source.test.ts grep guard |

## Summary

Phase 4 is server-and-UI work, no new infrastructure. It extends established patterns:
- **5 new endpoints** layered onto existing Hono routers (deadlines + deadline-types) using the Phase 1 zValidator + structured error response shape (`{ error: { code, message } }`)
- **Mutations layer** via centralized hooks: `useDeadlineMutations()` + `useDeadlineTypeMutations()` wrapping TanStack `useMutation` with `invalidateQueries` on success — same pattern as the existing `createDeadline` mutation in DeadlineForm
- **Drizzle UPDATE** uses `.set({...partial}).where(eq(deadlines.id, id))`; UPDATE returns the row via `.returning().get()` (better-sqlite3 returning syntax already used in Phase 1's createDeadline)
- **TYPE-06 guard** is a 30-line vitest test using fs.readFileSync + globby + a hex regex; no new deps required

## Architectural Responsibility Map

| Capability | Tier | New/Modified |
|------------|------|--------------|
| Deadline update | Server route + Drizzle query | NEW route handler + queries.ts:updateDeadline |
| Deadline delete | Server route + Drizzle query | NEW route handler + queries.ts:deleteDeadline |
| Type create/update/delete | Server route + Drizzle query | NEW route handlers + 3 query functions |
| In-use guard | Server query (SELECT COUNT) | NEW in queries.ts |
| "Other" protection | Server route (name === 'Other' check) | NEW in route handler |
| Dual-mode form | Client component | MODIFY DeadlineForm.tsx |
| Click-to-edit | Client App state | MODIFY App.tsx (lift selectedDeadlineId) |
| 2-step delete confirm | Client component (local state) | MODIFY DeadlineRow.tsx |
| Show-completed | Client hook + URL param | EXTEND useFilters.ts |
| Settings page | Client route | NEW settings.tsx + sub-components |
| TYPE-06 audit | Vitest grep test | NEW tests/type-color-source.test.ts |
| Mutation hooks | Client hook | NEW useDeadlineMutations + useDeadlineTypeMutations |

## Standard Stack

No new dependencies. All packages installed:
- Hono routers + zValidator (Phase 1)
- Drizzle ORM .update/.delete syntax
- TanStack Query useMutation (Phase 1)
- react-router-dom Routes (Phase 2/3)
- shadcn Switch (need: `npx shadcn add switch`)
- shadcn Checkbox (Phase 3)
- shadcn Popover (Phase 2)
- lucide-react icons

## Architecture Patterns

### Pattern 1 — PATCH /api/deadlines/:id

```ts
// src/shared/schemas/deadline.ts (extend)
export const deadlineUpdateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => parseLocalDate(s) !== null).optional(),
  caseLabel: z.string().min(1).max(200).optional(),
  typeId: z.number().int().positive().optional(),
  description: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),  // ISO timestamp or null
}).refine(obj => Object.keys(obj).length > 0, { message: 'At least one field required' })
```

```ts
// src/server/routes/deadlines.ts
deadlinesRouter.patch('/deadlines/:id',
  zValidator('json', deadlineUpdateSchema, /* ... */),
  (c) => {
    const id = parseInt(c.req.param('id'), 10)
    if (!Number.isInteger(id) || id <= 0) {
      return c.json({ error: { code: 'validation_failed', message: 'Invalid id' } }, 400)
    }
    const body = c.req.valid('json')
    try {
      const updated = updateDeadline(id, body)
      if (!updated) return c.json({ error: { code: 'not_found', message: 'Deadline not found' } }, 404)
      return c.json(updated)
    } catch (err) {
      logger.error({ err, id }, 'PATCH /deadlines/:id failed')
      return c.json({ error: { code: 'db_error', message: "Couldn't update deadline." } }, 500)
    }
  }
)
```

```ts
// src/server/queries.ts
export function updateDeadline(id: number, patch: DeadlineUpdate): Deadline | null {
  const result = db.update(deadlines).set(patch).where(eq(deadlines.id, id)).returning().get()
  if (result) notifyMutation()  // HOOK-04 still fires
  return result ?? null
}
```

### Pattern 2 — DELETE /api/deadlines/:id

```ts
deadlinesRouter.delete('/deadlines/:id', (c) => {
  const id = parseInt(c.req.param('id'), 10)
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: { code: 'validation_failed', message: 'Invalid id' } }, 400)
  try {
    const ok = deleteDeadline(id)
    if (!ok) return c.json({ error: { code: 'not_found', message: 'Deadline not found' } }, 404)
    return c.body(null, 204)
  } catch (err) {
    return c.json({ error: { code: 'db_error', message: "Couldn't delete deadline." } }, 500)
  }
})
```

### Pattern 3 — Type DELETE with in-use + "Other" guards

```ts
// src/server/queries.ts
export function countDeadlinesByType(typeId: number): number {
  return db.select({ count: sql<number>`count(*)` })
    .from(deadlines).where(eq(deadlines.typeId, typeId)).get()?.count ?? 0
}
export function getDeadlineTypeById(typeId: number): DeadlineType | null {
  return db.select().from(deadlineTypes).where(eq(deadlineTypes.id, typeId)).get() ?? null
}
export function deleteDeadlineType(typeId: number): boolean {
  const result = db.delete(deadlineTypes).where(eq(deadlineTypes.id, typeId)).run()
  if (result.changes > 0) notifyMutation()
  return result.changes > 0
}
```

```ts
deadlineTypesRouter.delete('/deadline-types/:id', (c) => {
  const id = parseInt(c.req.param('id'), 10)
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: { code: 'validation_failed', message: 'Invalid id' } }, 400)
  const type = getDeadlineTypeById(id)
  if (!type) return c.json({ error: { code: 'not_found', message: 'Type not found' } }, 404)
  if (type.name === 'Other') {
    return c.json({ error: { code: 'type_protected', message: 'The "Other" type cannot be deleted.' } }, 409)
  }
  const count = countDeadlinesByType(id)
  if (count > 0) {
    return c.json({ error: { code: 'type_in_use', message: `Cannot delete: ${count} deadlines use this type. Reassign them first.` } }, 409)
  }
  try {
    deleteDeadlineType(id)
    return c.body(null, 204)
  } catch (err) {
    return c.json({ error: { code: 'db_error', message: "Couldn't delete type." } }, 500)
  }
})
```

### Pattern 4 — Centralized mutation hook

```ts
// src/client/hooks/useDeadlineMutations.ts
export function useDeadlineMutations() {
  const qc = useQueryClient()
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['deadlines'] })
    qc.invalidateQueries({ queryKey: ['case-labels'] })  // case labels may change
  }
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: DeadlineUpdate }) =>
      apiFetch(`/api/deadlines/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/deadlines/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { update, remove }
}
```

### Pattern 5 — TYPE-06 grep guard

```ts
// tests/type-color-source.test.ts
import { describe, it, expect } from 'vitest'
import { globSync } from 'glob'
import fs from 'node:fs'

const ALLOWED_HEX = new Set([
  '#374151',  // gray fallback (useTypeColors.ts)
  '#B91C1C',  // overdue border (EventPill.tsx)
])
const ALLOW_TAG = /\/\/\s*allow-hex:/

describe('TYPE-06: no hardcoded type-color hex in React source', () => {
  it('src/client/**/*.{ts,tsx} contains no unauthorized hex literals', () => {
    const files = globSync('src/client/**/*.{ts,tsx}', { ignore: ['**/*.test.*'] })
    const offenders: Array<{ file: string; line: number; hex: string }> = []
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf-8').split('\n')
      lines.forEach((line, i) => {
        if (ALLOW_TAG.test(line)) return  // escape hatch
        const matches = line.matchAll(/#[0-9A-Fa-f]{6}/g)
        for (const m of matches) {
          if (!ALLOWED_HEX.has(m[0].toUpperCase())) offenders.push({ file, line: i + 1, hex: m[0] })
        }
      })
    }
    expect(offenders, JSON.stringify(offenders, null, 2)).toEqual([])
  })
})
```

### Pattern 6 — useFilters extension for showCompleted

```ts
// existing useFilters() — add:
const showCompleted = params.get('completed') === '1'
const setShowCompleted = useCallback((v: boolean) => {
  setParams(prev => {
    const next = new URLSearchParams(prev)
    if (!v) next.delete('completed'); else next.set('completed', '1')
    return next
  })
}, [setParams])
```

```ts
// src/shared/lib/filters.ts — applyFilters extension
if (!filters.showCompleted) {
  list = list.filter(d => d.completedAt === null)
}
// completed deadlines remain visible when showCompleted=true
```

### Pattern 7 — Dual-mode DeadlineForm

```tsx
interface DeadlineFormProps {
  selectedDate?: string
  deadline?: Deadline | null  // when set, edit mode
  onSuccess?: () => void
}
export function DeadlineForm({ selectedDate, deadline, onSuccess }: DeadlineFormProps) {
  const isEdit = deadline != null
  const heading = isEdit ? 'Edit Deadline' : 'Add Deadline'
  const submitLabel = isEdit ? 'Save Changes' : 'Save Deadline'
  // ... existing form code; submit calls PATCH when isEdit, POST when create
  // values prefill from `deadline` when present
  // useEffect([deadline?.id]) resets form with deadline values
}
```

## Don't Hand-Roll

| Avoid | Use Instead |
|-------|-------------|
| Custom switch UI | `npx shadcn add switch` |
| Bare native `confirm()` for delete | Inline 2-step pattern (locked) |
| Per-route fetch wrapper | Existing `apiFetch()` in `src/client/lib/api.ts` |
| Custom color picker | shadcn Popover + 8 colored `<button>` swatches + escape hatch to native `<input type="color">` |
| Optimistic updates | Pessimistic everywhere (CRUD-02 lock) |

## Common Pitfalls

1. **PATCH body partial validation.** Zod `.partial()` allows empty objects unless explicitly refined. Add a `.refine(obj => Object.keys(obj).length > 0)` to PATCH schemas.

2. **DELETE returning 200 with body vs 204.** Use 204 for DELETE success — matches HTTP semantics and saves a JSON parse on the client.

3. **`?completed=1` filter must STILL hide completed from wallpaper overdue column.** The overdue column is informational; a completed-overdue item is not actionable. Add the explicit filter at the wallpaper-overdue path.

4. **TanStack invalidateQueries scope.** A type rename should invalidate both `['deadline-types']` AND `['deadlines']` (the latter because rendered type names propagate through the cache via `useTypeColors`).

5. **Inline rename race.** If the user clicks the name (entering rename mode) and then immediately clicks another type's name, the first blur fires while the second's mount runs. Use a key on the input so React reconciles correctly.

6. **The "Other" name check should be case-insensitive.** Server compares `type.name.toLowerCase() === 'other'`. Prevents bypass via `OTHER` or `Other ` (trailing space).

7. **Empty PATCH body validation BEFORE Zod's .refine.** Hono's zValidator throws on parse failures with the validation message; the empty-body case yields a clean 422 with `code: 'validation_failed'`.

8. **PATCH /deadlines/:id with completedAt: <ISO> must accept arbitrary ISO format.** Use `z.string().datetime().nullable()` or `z.string().regex(/^\d{4}-\d{2}-\d{2}T.+$/).nullable()`. Client always passes `new Date().toISOString()`, so test both formats.

9. **Calendar event class for completed.** FullCalendar's `eventClassNames` callback receives `arg.event.extendedProps`. Must thread `completedAt` through `mapDeadlinesToEvents` so the callback can read it.

10. **2-step delete confirm timing.** If the user clicks Delete → "Are you sure?" then DOES NOT click again for >5 seconds, reset to "Delete" via a setTimeout cleared on confirm. Otherwise the row appears mid-confirm-state if revisited later.

## Validation Architecture

Same Vitest infrastructure (Phase 1+2+3 baseline; per-worker test DB from Phase 3 fix).

### Per-Task Verification Map (high level — full list in VALIDATION.md)

| Req | Test File | Type |
|-----|-----------|------|
| CRUD-03 | src/server/routes/deadlines.test.ts (PATCH path) | route |
| CRUD-03 | src/client/components/DeadlineForm.test.tsx (dual-mode) | unit |
| CRUD-04 | src/server/routes/deadlines.test.ts (DELETE path) | route |
| CRUD-04 | src/client/components/list/DeadlineRow.test.tsx (2-step confirm) | unit |
| CRUD-05/07 | DeadlineRow checkbox + applyFilters showCompleted | unit |
| CRUD-06 | FilterBar.test.tsx Show-completed switch | unit |
| TYPE-01..05 | src/server/routes/deadline-types.test.ts (POST/PATCH/DELETE) | route |
| TYPE-01..05 | src/client/routes/settings.test.tsx | unit |
| TYPE-04 in-use | server test: insert type, insert deadline using it, DELETE → expect 409 type_in_use | route |
| TYPE-05 protected | server test: DELETE "Other" → expect 409 type_protected | route |
| TYPE-06 | tests/type-color-source.test.ts | grep |

## Security Domain

| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| PATCH /api/deadlines/:id arbitrary fields | Tampering | Zod schema explicitly lists allowed fields; unknown keys rejected by `.strict()` |
| DELETE /api/deadlines/:id missing auth | (single-user, no auth in v1) | SAFE-10 placeholder `req.user='local'` — Phase 8 wires Tailscale identity |
| Type rename to "Other" then delete | Tampering | "Other" check at delete time, not at create/rename time — prevents escalation |
| Hex injection in type color | Tampering | Zod regex `/^#[0-9A-Fa-f]{6}$/` rejects scripts/quotes; inline `style={{ backgroundColor: color }}` does string interpolation into CSS not HTML |
| SQL injection via PATCH partial | Tampering | Drizzle parameterized queries (all values bound) |
| Server returning 409 with N count exposes row counts | Information disclosure | Acceptable in single-user app; not a real exposure |

ASVS L1 sufficient.

## Sources

- `src/server/routes/deadlines.ts` — Phase 1 router pattern with zValidator + structured errors (verified)
- `src/server/queries.ts` — Drizzle .insert / .returning pattern (verified)
- `src/client/components/DeadlineForm.tsx` — Phase 1 form with TanStack mutation, ErrorBanner integration (verified)
- `src/client/hooks/useFilters.ts` — Phase 3 useSearchParams + default-elision pattern (verified)
- `src/shared/lib/filters.ts` — Phase 3 applyFilters pipeline (verified)
- Drizzle ORM docs — `.update().set().where().returning().get()` for better-sqlite3 driver

## Open Questions (RESOLVED)

1. **Should DELETE return the deleted row?** — No, 204 no content. Client mutation hook calls `invalidateQueries` to refetch the list; no need to know what was deleted.
2. **Should rename validate uniqueness on the client or only server?** — Server. Client UX shows the 409 in an inline error banner; client-side uniqueness check adds complexity without value.

## Metadata

| Field | Value |
|-------|-------|
| Phase | 4 |
| Confidence | HIGH |
| Files to create | ~12 |
| Files to modify | ~10 |
| New endpoints | 5 |
| New dependencies | 0 npm; 1 shadcn add (switch) |

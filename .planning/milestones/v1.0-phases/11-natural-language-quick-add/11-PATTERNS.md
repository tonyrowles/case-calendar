# Phase 11: Natural-Language Quick-Add - Pattern Map

**Mapped:** 2026-05-24
**Files analyzed:** 10 (new/modified files with code changes)
**Analogs found:** 10 / 10

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/server/lib/nl-parser.ts` | service | request-response | `src/server/workers/email.ts` | exact (DI seam + SDK wrapper + env-key guard) |
| `src/server/lib/nl-parser.test.ts` | test | — | `src/server/workers/email.test.ts` | exact (vi.mock + DI seam reset + vi.stubEnv) |
| `src/server/routes/deadlines.ts` (add POST /parse) | route | request-response | `src/server/routes/deadlines.ts` existing POST handler | exact (same router, same zValidator pattern) |
| `src/server/routes/deadlines.parse.test.ts` | test | — | `src/server/routes/deadlines.delete.test.ts` | exact (app.request + sqlite seed + status assertions) |
| `src/client/lib/api.ts` (add parseDeadline) | utility | request-response | `src/client/lib/api.ts` existing `createDeadline` | exact (POST + error unwrap pattern) |
| `src/client/components/help/CommandPaletteShell.tsx` (add NL state) | component | request-response | `src/client/components/JumpToDateDialog.tsx` (Dialog + mutation wiring) | role-match |
| `src/client/components/help/CommandPaletteShell.test.tsx` | test | — | `src/client/components/DeadlineForm.prefill.test.tsx` | role-match (jsdom + QueryClientProvider + vi.mock api) |
| `src/client/App.tsx` (add nlSource state) | component | — | `src/client/App.tsx` existing `duplicateSource` / `prefillValues` | exact (same file, mirror pattern) |
| `.env.example` (add ANTHROPIC_API_KEY) | config | — | `.env.example` existing SMTP block | exact (comment + key=value style) |
| `tests/docs-exist.test.ts` (add Phase 11 anchors) | test | — | `tests/docs-exist.test.ts` existing DOCS array | exact (push to DOCS array, same DocSpec shape) |

---

## Pattern Assignments

### `src/server/lib/nl-parser.ts` (service, request-response)

**Analog:** `src/server/workers/email.ts`

**Imports pattern** (`email.ts` lines 15-28):
```typescript
import { fileURLToPath } from 'node:url'
import cron, { type ScheduledTask } from 'node-cron'
import nodemailer from 'nodemailer'
import dotenv from 'dotenv'
import { logger } from '../logger.js'
import { getAllDeadlines, getAllDeadlineTypes } from '../queries.js'
import { toISODateString } from '../../shared/lib/date.js'
```
For nl-parser.ts the import block mirrors this shape — replace nodemailer/node-cron with `@anthropic-ai/sdk`, keep `logger` from `../logger.js`, keep `toISODateString` from `../../shared/lib/date.js`.

**DI seam pattern** (`email.ts` lines 33-43):
```typescript
export type SendMailFn = (opts: nodemailer.SendMailOptions) => Promise<nodemailer.SentMessageInfo>

// Default throws — replaced by buildAndWireTransporter at startup, or by tests via setSendMailImpl
let sendMailImpl: SendMailFn = async () => {
  throw new Error('sendMailImpl not set — startEmailWorker must be called before sendDigest')
}

export function setSendMailImpl(fn: SendMailFn): void {
  sendMailImpl = fn
}
```
For nl-parser.ts: replace with `AnthropicCreateFn` type alias, `let anthropicImpl: AnthropicCreateFn | null = null`, and `export function setAnthropicImpl(fn: AnthropicCreateFn): void`. The null initial value (not a throwing default) is correct here because `parseDeadline` calls `anthropicImpl ?? buildRealImpl()` at call time rather than at startup.

**Test reset helper pattern** (`email.ts` lines 235-245):
```typescript
export function __resetForTests(): void {
  if (cronTask) {
    cronTask.destroy()
    cronTask = null
  }
  transporter = null
  // Restore throwing default so tests that forget to call setSendMailImpl fail loudly
  sendMailImpl = async () => {
    throw new Error('sendMailImpl not set — startEmailWorker must be called before sendDigest')
  }
}
```
For nl-parser.ts: export `__resetAnthropicImpl(): void { anthropicImpl = null }` — simpler because there is no cronTask or transporter to tear down.

**Env-key guard + graceful 503 pattern** (`email.ts` lines 168-178 — the "no-op when not configured" section):
```typescript
if (process.env.EMAIL_DIGEST_ENABLED !== 'true') {
  logger.info('email digest disabled (set EMAIL_DIGEST_ENABLED=true in .env.local)')
  return
}

const missing = REQUIRED_ENV.filter((k) => !process.env[k])
if (missing.length > 0) {
  logger.info({ missing }, 'email digest disabled (missing env vars)')
  return
}
```
For nl-parser.ts the env guard moves to the route handler (not the lib), returning `c.json({ error: { code: 'parser_unconfigured', ... } }, 503)` when `!process.env.ANTHROPIC_API_KEY`.

**Pino structured logging pattern** (`email.ts` line 137):
```typescript
logger.info({ messageId: info.messageId, count, to: process.env.SMTP_TO }, 'email digest sent')
```
For nl-parser.ts (success path): `logger.info({ inputLength, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens, caseLabel: parsed.caseLabel, typeId, date: parsed.date }, 'nl-parse: success')`.

---

### `src/server/lib/nl-parser.test.ts` (test)

**Analog:** `src/server/workers/email.test.ts`

**vi.mock block structure** (`email.test.ts` lines 20-46):
```typescript
vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      verify: vi.fn().mockResolvedValue(true),
      sendMail: vi.fn().mockResolvedValue({ messageId: 'test-msg-id' }),
    })),
  },
}))

vi.mock('dotenv', () => ({
  default: { config: vi.fn() },
}))

vi.mock('../queries.js', () => ({
  getAllDeadlines: vi.fn().mockReturnValue([]),
  getAllDeadlineTypes: vi.fn().mockReturnValue([]),
}))

vi.mock('../logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
```
For nl-parser.test.ts: mock `@anthropic-ai/sdk` with `{ default: class Anthropic { messages = { create: vi.fn() } } }` structure — but the DI seam (`setAnthropicImpl`) means the real SDK is never instantiated in tests. The mock is a safety net; the primary test vector is injecting a mock function via `setAnthropicImpl`.

**beforeEach reset pattern** (`email.test.ts` lines 76-89):
```typescript
beforeEach(() => {
  // Reset module-level state: cronTask, transporter, sendMailImpl
  em.__resetForTests()
  vi.clearAllMocks()
  // Re-establish default mock return values after clearAllMocks resets them
  ;(cron.schedule as ReturnType<typeof vi.fn>).mockReturnValue({ stop: vi.fn(), destroy: vi.fn() })
  ...
})

afterEach(() => {
  vi.unstubAllEnvs()
})
```
For nl-parser.test.ts: `beforeEach(() => { __resetAnthropicImpl(); vi.clearAllMocks() })`.

**DI seam usage in test** (`email.test.ts` lines 224-228):
```typescript
// Install a spy via DI seam
const spy = vi.fn().mockResolvedValue({ messageId: 'x' })
em.setSendMailImpl(spy)
await em.sendDigest()
expect(spy).toHaveBeenCalledTimes(1)
```
For nl-parser.test.ts:
```typescript
const mockCreate = vi.fn().mockResolvedValue({
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', name: 'parse_deadline', input: {
    caseLabel: 'Smith v. Jones', typeName: 'Deposition',
    date: '2026-06-15', description: ''
  }}],
  usage: { input_tokens: 100, output_tokens: 50 }
})
setAnthropicImpl(mockCreate)
const result = await parseDeadline('Smith deposition June 15', ['Filing', 'Deposition', 'Other'], '2026-05-24')
expect(mockCreate).toHaveBeenCalledWith(
  expect.objectContaining({ model: 'claude-sonnet-4-6', tool_choice: { type: 'tool', name: 'parse_deadline' } }),
  { timeout: 10_000 }
)
```

**Graceful degradation test shape** (`email.test.ts` lines 100-115):
```typescript
describe('startEmailWorker — graceful degradation (EMAIL-02)', () => {
  it('10-02-01: EMAIL_DIGEST_ENABLED unset → no-op (no cron, no transport)', async () => {
    vi.stubEnv('EMAIL_DIGEST_ENABLED', '')
    await em.startEmailWorker()
    expect(cron.schedule).not.toHaveBeenCalled()
    ...
  })
})
```
For nl-parser.test.ts: the key unconfigured path is tested at the route level (deadlines.parse.test.ts), not the lib level — because the env check is in the route handler. The lib tests focus on: correct SDK params, type resolution, error unwrapping, missing tool_use block.

---

### `src/server/routes/deadlines.ts` — POST /deadlines/parse handler (route, request-response)

**Analog:** `src/server/routes/deadlines.ts` existing `POST /deadlines` handler (lines 21-43)

**zValidator + route handler pattern** (`deadlines.ts` lines 21-43):
```typescript
deadlinesRouter.post(
  '/deadlines',
  zValidator('json', deadlineCreateSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: { code: 'validation_failed', message: 'One or more fields are invalid.' } },
        422
      )
    }
  }),
  (c) => {
    const data = c.req.valid('json')
    try {
      const deadline = createDeadline(data)
      return c.json(deadline, 201)
    } catch (err) {
      logger.error({ err }, 'POST /deadlines failed')
      return c.json({ error: { code: 'db_error', message: "Couldn't save to database." } }, 500)
    }
  }
)
```
For POST /deadlines/parse: add `async` to the second middleware. The Zod schema is `z.object({ text: z.string().min(1).max(500) })` defined inline (not imported from shared/schemas). Use the same error response shape `{ error: { code, message } }`. Add the pre-flight env check before the `try` block.

**Error response shape** (consistent across `deadlines.ts`):
```typescript
{ error: { code: 'validation_failed', message: '...' } }   // 422
{ error: { code: 'not_found',         message: '...' } }   // 404
{ error: { code: 'db_error',          message: '...' } }   // 500
```
For parse route: add `parser_unconfigured` (503), `parser_timeout` (504), `parse_failed` (422), `parser_error` (502).

**Route registration at bottom of file** (`deadlines.ts` lines 94-96):
```typescript
// Mount the iCal feed handler LAST — after all :id-parameterized routes
registerIcsRoute(deadlinesRouter)
```
POST /deadlines/parse can be added before this `registerIcsRoute` call. It is a non-parameterized literal path so ordering relative to `:id` routes does not matter, but the convention is to add new routes before the `registerIcsRoute` call at the bottom.

---

### `src/server/routes/deadlines.parse.test.ts` (test)

**Analog:** `src/server/routes/deadlines.delete.test.ts`

**Test file structure** (`deadlines.delete.test.ts` lines 1-12):
```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import { app } from '../index.js'
import { sqlite } from '../db.js'

function cleanTables(): void {
  sqlite.exec('DELETE FROM deadlines')
  sqlite.exec('DELETE FROM deadline_types')
}
```
For deadlines.parse.test.ts: same imports. `cleanTables` + `seedType` helpers are reused. The parse endpoint does not write to deadlines — it reads `getAllDeadlineTypes()`. Mock `../lib/nl-parser.js` via `vi.mock` so no real Anthropic calls are made.

**app.request POST pattern** (from `deadlines.delete.test.ts` line 32):
```typescript
const res = await app.request(`/api/deadlines/${id}`, {
  method: 'DELETE',
})
expect(res.status).toBe(204)
```
For parse test:
```typescript
const res = await app.request('/api/deadlines/parse', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text: 'Smith deposition June 15' }),
})
expect(res.status).toBe(200)
const body = await res.json()
expect(body.typeId).toBeGreaterThan(0)
```

**Error code assertion pattern** (`deadlines.delete.test.ts` lines 42-49):
```typescript
const body = await res.json() as { error: { code: string } }
expect(body.error.code).toBe('not_found')
```
Same shape for 503 (`parser_unconfigured`), 422 (`validation_failed`, `parse_failed`), 504 (`parser_timeout`).

**vi.stubEnv for env gating tests** (from `email.test.ts` pattern):
```typescript
// For 503 test: ensure ANTHROPIC_API_KEY is not set
vi.stubEnv('ANTHROPIC_API_KEY', '')
afterEach(() => vi.unstubAllEnvs())
```

---

### `src/client/lib/api.ts` — add `parseDeadline` (utility, request-response)

**Analog:** `src/client/lib/api.ts` `createDeadline` function (lines 30-41)

**POST helper with error unwrap** (`api.ts` lines 30-41):
```typescript
export async function createDeadline(input: DeadlineCreate): Promise<Deadline> {
  const res = await fetch('/api/deadlines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error?.message ?? 'Save failed. Check your connection and try again.')
  }
  return res.json()
}
```
For `parseDeadline`: same structure with `/api/deadlines/parse` and `{ text: string }` body. Return type is `{ caseLabel: string; typeId: number; date: string; description: string | null }`. The error thrown goes into `useMutation`'s `onError` callback in CommandPaletteShell, so the `message` is displayed directly in the palette.

**ApiError for distinct error codes** (`api.ts` lines 9-15):
```typescript
export class ApiError extends Error {
  code: string
  constructor(message: string, code: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}
```
Use `ApiError` (not plain `Error`) for `parseDeadline` so CommandPaletteShell can branch on `err.code === 'parser_unconfigured'` to show the "see docs/DEPLOYMENT.md#phase-11" message vs. a generic retry message.

---

### `src/client/components/help/CommandPaletteShell.tsx` — NL state + mutation (component, request-response)

**Analog:** `src/client/components/help/CommandPaletteShell.tsx` (current shell to extend)

**Current shell structure** (`CommandPaletteShell.tsx` lines 1-36):
```typescript
import React from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/client/components/ui/dialog.js'
import {
  Command, CommandInput, CommandList, CommandEmpty,
} from '@/client/components/ui/command.js'

export interface CommandPaletteShellProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CommandPaletteShell(props: CommandPaletteShellProps): React.JSX.Element {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="overflow-hidden p-0 max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>Quick command</DialogTitle>
        </DialogHeader>
        <Command>
          <CommandInput placeholder="Quick command…" />
          <CommandList>
            <CommandEmpty>No suggestions yet — Phase 11 wires this in.</CommandEmpty>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
```
Phase 11 changes: add `onParsed` prop to interface; add `useState` for `inputValue`, `isParsing`, `parseError`; add `useMutation` from `@tanstack/react-query`; add `handleKeyDown` for Enter capture; replace `CommandEmpty` body with the spinner/error/hint conditional; add `shouldFilter={false}` to `Command`; add `Loader2` from `lucide-react`.

**useMutation pattern** (from `src/client/hooks/useDeadlineMutations.ts` or any existing mutation):
```typescript
const parseMutation = useMutation({
  mutationFn: (text: string) => parseDeadline(text),  // from api.ts
  onSuccess: (result) => {
    props.onParsed(result)
    props.onOpenChange(false)
    setInputValue('')
    setParseError(null)
  },
  onError: (err: Error) => {
    setParseError(mapErrorMessage(err))
  },
  onSettled: () => setIsParsing(false),
})
```

**Dialog + Command wrapper** — the `DialogHeader className="sr-only"` must be preserved for accessibility (existing pattern lines 23-25).

---

### `src/client/components/help/CommandPaletteShell.test.tsx` (test)

**Analog:** `src/client/components/DeadlineForm.prefill.test.tsx`

**jsdom + QueryClientProvider wrapper pattern** (`DeadlineForm.prefill.test.tsx` lines 1-45):
```typescript
// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/client/lib/api.js', () => ({
  getDeadlineTypes: vi.fn().mockResolvedValue([...]),
  createDeadline: vi.fn().mockResolvedValue({ id: 42 }),
  ...
}))

afterEach(() => cleanup())

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  })
}

function renderForm(ui: React.ReactElement) {
  const qc = makeQueryClient()
  return {
    ...render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
      </MemoryRouter>
    ),
    qc,
  }
}
```
For CommandPaletteShell.test.tsx: mock `@/client/lib/api.js` with a `parseDeadline: vi.fn()` that resolves to a fixture `ParsedDeadline`. No `MemoryRouter` needed (no routing in the palette shell). Keep `makeQueryClient()` and `cleanup` pattern.

---

### `src/client/App.tsx` — nlSource state + prefillValues merge (component)

**Analog:** `src/client/App.tsx` existing `duplicateSource` + `prefillValues` (lines 39-41, 252-260, 262-279)

**duplicateSource state declaration** (`App.tsx` line 40):
```typescript
const [duplicateSource, setDuplicateSource] = useState<import('@/shared/schemas/deadline.js').Deadline | null>(null)
```
For nlSource add directly below:
```typescript
const [nlSource, setNlSource] = useState<{ caseLabel: string; typeId: number; date: string; description: string | null } | null>(null)
```

**prefillValues useMemo** (`App.tsx` lines 252-260):
```typescript
const prefillValues = useMemo(
  () => duplicateSource ? {
    date: duplicateSource.date,
    caseLabel: duplicateSource.caseLabel,
    typeId: duplicateSource.typeId,
    description: duplicateSource.description ?? '',
  } : undefined,
  [duplicateSource]
)
```
Expand to include nlSource (takes precedence):
```typescript
const prefillValues = useMemo(
  () => {
    if (nlSource) return { date: nlSource.date, caseLabel: nlSource.caseLabel, typeId: nlSource.typeId, description: nlSource.description ?? '' }
    if (duplicateSource) return { date: duplicateSource.date, caseLabel: duplicateSource.caseLabel, typeId: duplicateSource.typeId, description: duplicateSource.description ?? '' }
    return undefined
  },
  [nlSource, duplicateSource]
)
```

**onCancel + onSuccess clear pattern** (`App.tsx` lines 268-279):
```typescript
onCancel={() => {
  setSelectedDeadlineId(null)
  setSelectedDeadlineIndex(null)
  setDuplicateSource(null)
}}
onSuccess={() => {
  setSelectedDeadlineId(null)
  setSelectedDeadlineIndex(null)
  setDuplicateSource(null)
}}
```
Add `setNlSource(null)` to both callbacks.

**onNewDeadline clear pattern** (`App.tsx` lines 122-126):
```typescript
const onNewDeadline = useCallback(() => {
  setSelectedDeadlineId(null)
  setSelectedDeadlineIndex(null)
  setDuplicateSource(null)
}, [])
```
Add `setNlSource(null)` here too (mutual exclusion).

**CommandPaletteShell mounting** (`App.tsx` line 306):
```typescript
<CommandPaletteShell open={commandKOpen} onOpenChange={setCommandKOpen} />
```
Add `onParsed` prop:
```typescript
<CommandPaletteShell
  open={commandKOpen}
  onOpenChange={setCommandKOpen}
  onParsed={(parsed) => {
    setDuplicateSource(null)   // mutual exclusion
    setNlSource(parsed)
    setCommandKOpen(false)
  }}
/>
```

---

### `.env.example` — add ANTHROPIC_API_KEY (config)

**Analog:** `.env.example` existing SMTP block (lines 1-16)

**Existing comment + key pattern** (`.env.example` lines 1-4):
```
# Copy this file to .env.local and fill in your values.
# DO NOT commit .env.local -- it is gitignored.
# Phase 10: Email Digest -- the worker reads .env.local at startup.
# If EMAIL_DIGEST_ENABLED is not 'true' or any required var is missing, the worker no-ops gracefully.
```
Append after the current content:
```
# Phase 11: NL Quick-Add (optional) -- set to enable Cmd+K natural-language parsing.
# Only the text you type into the command palette is sent to Anthropic -- stored deadlines are NOT sent.
# Leave unset to keep Cmd+K open but show "parser unconfigured" on Enter.
# Cost: ~$0.001 per 100 parses. See docs/DEPLOYMENT.md#nl-quick-add-phase-11
ANTHROPIC_API_KEY=
```

---

### `tests/docs-exist.test.ts` — Phase 11 anchors (test)

**Analog:** `tests/docs-exist.test.ts` existing DOCS array pattern (lines 12-101)

**DocSpec shape** (lines 10-11, full example lines 28-29):
```typescript
type DocSpec = { path: string; anchors: string[] }
const DOCS: DocSpec[] = [
  {
    path: 'README.md',
    anchors: [
      '## Email Digest',
      'docs/DEPLOYMENT.md#email-digest-phase-10',
    ],
  },
```
For Phase 11, add anchors to the existing `README.md` entry and the `docs/DEPLOYMENT.md` entry:

README.md additions:
```typescript
'## NL Quick-Add',
'docs/DEPLOYMENT.md#nl-quick-add-phase-11',
```

docs/DEPLOYMENT.md additions:
```typescript
'## NL Quick-Add (Phase 11)',
'ANTHROPIC_API_KEY',
'parse:once',
```

.env.example additions:
```typescript
'ANTHROPIC_API_KEY',
```

---

## Shared Patterns

### DI Seam (applies to: `nl-parser.ts`, `nl-parser.test.ts`)

**Source:** `src/server/workers/email.ts` lines 33-43 and 235-245, `src/server/workers/spawn-apply.ts` lines 30-34

The project has two DI seam variants:
1. **Throwing default** (`email.ts`): `sendMailImpl` starts as a function that throws; must be configured before use. Use when the seam must always be set before calling (startup-time wiring).
2. **Null + runtime fallback** (`spawn-apply.ts` style adapted for nl-parser): `anthropicImpl = null`; production code calls `anthropicImpl ?? buildRealImpl()` on every invocation. Use when the real impl is built lazily from env vars at call time.

`nl-parser.ts` uses variant 2. `buildRealImpl()` reads `process.env.ANTHROPIC_API_KEY` at call time (not at import time), which means tests that call `setAnthropicImpl(mock)` never trigger real API key reads.

### Error Response Shape (applies to: POST /deadlines/parse handler)

**Source:** `src/server/routes/deadlines.ts` all handlers

All error responses use:
```typescript
c.json({ error: { code: string, message: string } }, statusCode)
```
Never a flat `{ error: string }` or `{ message: string }`. Client-side `ApiError.code` maps to these `code` strings.

### Hono Route with zValidator (applies to: POST /deadlines/parse handler)

**Source:** `src/server/routes/deadlines.ts` lines 21-43

Two-middleware pattern: first middleware is `zValidator('json', schema, errorCallback)`, second middleware is the async handler. The validator's error callback returns early with `422`; the handler reads `c.req.valid('json')`.

### Pino Structured Logging (applies to: `nl-parser.ts`, route handler)

**Source:** `src/server/logger.ts` + usage in `src/server/routes/deadlines.ts` line 17, `email.ts` line 137

```typescript
logger.info({ key: value }, 'message string')   // structured payload first, message second
logger.warn({ err }, 'context message')          // err object in payload for pino serialization
logger.error({ err, context }, 'message')
```
Never `logger.info('message ' + variable)` (string concat).

### TanStack Query useMutation (applies to: `CommandPaletteShell.tsx`)

**Source:** existing mutation hooks in `src/client/hooks/useDeadlineMutations.ts`

Pattern: `mutationFn` returns a Promise; `onSuccess`/`onError`/`onSettled` manage local UI state. `onSettled` is used for cleanup that runs regardless of outcome (e.g., clearing `isParsing`).

### Client-side API Helper (applies to: `api.ts` addition)

**Source:** `src/client/lib/api.ts` `createDeadline` function (lines 30-41)

POST helper pattern: `fetch` with JSON body → check `res.ok` → on failure parse `body?.error?.message` with fallback string → throw `ApiError` (not plain `Error`) so the consumer can check `.code`. On success return `res.json()`.

---

## No Analog Found

All files have analogs in the codebase. No entries.

---

## Metadata

**Analog search scope:** `src/server/workers/`, `src/server/routes/`, `src/client/lib/`, `src/client/components/`, `src/client/App.tsx`, `tests/`, `.env.example`
**Files scanned:** 14 source files + 6 test files
**Pattern extraction date:** 2026-05-24

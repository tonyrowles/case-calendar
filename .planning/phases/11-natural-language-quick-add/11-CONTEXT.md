# Phase 11: Natural-Language Quick-Add - Context

**Gathered:** 2026-05-24
**Status:** Ready for planning
**Mode:** Smart discuss (autonomous)

<domain>
## Phase Boundary

Wire the existing `CommandPaletteShell` (Phase 5 scaffold) into a working free-text deadline parser:

1. Pressing `Cmd/Ctrl+K` opens the existing palette (already does — Phase 5 wired the shortcut + dialog shell)
2. Free-text input typed into the cmdk `CommandInput` → on Enter → `POST /api/deadlines/parse { text }` → server proxies to Anthropic Claude Sonnet 4.6 with tool_use forcing structured JSON output
3. Server resolves the LLM's `type` name string to a real `typeId` via the DB types table (unknown → "Other")
4. Parsed `{ caseLabel, typeId, date, description }` opens the existing `DeadlineForm` prefilled (reuse Phase 7's `prefillValues` prop from POLISH-04)
5. User MUST click Save — NL output is NEVER auto-saved (NL-03 — malpractice risk if LLM hallucinates a date)
6. `PROJECT.md` Key Decisions table updated with the parser-model rationale + scope-change note (data now leaves the machine when NL is used; documented as a deliberate trade-off)

NOT in this phase:
- Local Ollama fallback (user chose hosted)
- OpenAI / multi-provider support (user picked Anthropic)
- Streaming response (one-shot parse is plenty for ~50-char inputs)
- Suggestions / autocomplete inside the palette
- Voice input
- Bulk parse (one deadline per parse call)

</domain>

<decisions>
## Implementation Decisions

### Parser Model Choice (NL-04 — locked by user)

- **Provider** — Anthropic Claude `claude-sonnet-4-6` via `@anthropic-ai/sdk` (latest, ^0.30+)
- **Privacy disclaimer** — User explicitly accepted the trade-off: NL parsing sends the free-text input to Anthropic; PROJECT.md must be updated to reflect this scope change.
- **PROJECT.md Key Decisions update (NL-04)** — Add row:
  > | NL parser uses Anthropic Claude (hosted) | Best-in-class reasoning for sparse free-text; ANTHROPIC_API_KEY in .env.local; only invoked when user opens Cmd+K and submits — never invoked for stored/displayed deadlines | Accepted scope deviation from "no third-party data" — only NL inputs leave the machine; structured DB data does not |
- **What gets sent** — ONLY the user-typed text from the cmdk input. NOT: existing deadlines, case labels from the DB, type list (type names ARE sent in the system prompt to help the LLM choose a real type — those are non-private metadata).
- **Cost ceiling** — none enforced in v1; document that each parse ≈ $0.001 in DEPLOYMENT.md.

### Server-side Parse Endpoint (NL-02)

- **Route** — `POST /api/deadlines/parse` mounted on existing `deadlinesRouter`. Body: `{ text: string }` (Zod-validated, 1-500 chars). Response: `{ caseLabel: string, typeId: number, date: string (YYYY-MM-DD), description: string | null }`.
- **LLM call** — `@anthropic-ai/sdk` 0.30+; `client.messages.create({ model: 'claude-sonnet-4-6', max_tokens: 256, tools: [parseDeadlineTool], tool_choice: { type: 'tool', name: 'parse_deadline' } })`. Forced tool_use guarantees JSON output.
- **Tool schema** —
  ```typescript
  {
    name: 'parse_deadline',
    description: 'Extract a legal deadline from free text.',
    input_schema: {
      type: 'object',
      properties: {
        caseLabel: { type: 'string', description: 'Short case name, e.g. "Smith v. Jones"' },
        typeName: { type: 'string', description: 'One of: ' + types.map(t => t.name).join(', ') + ' — pick the closest match' },
        date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'ISO date YYYY-MM-DD' },
        description: { type: 'string', description: 'Optional brief note; empty string if none' },
      },
      required: ['caseLabel', 'typeName', 'date'],
    },
  }
  ```
- **System prompt** — `Today is ${today ISO}. Extract a single legal-deadline record from the user's input. Use a date in the FUTURE unless the user clearly says past. If month/day is ambiguous, prefer US conventions. If no year given, infer the next occurrence (this year if upcoming, next year if past).`
- **Type resolution** — Server fetches `deadline_types` from DB; passes the available type names in the tool schema description; LLM returns `typeName` string; server maps name → typeId (case-insensitive exact match, fall back to "Other" typeId on no match).
- **Date validation** — Server validates LLM date against `^\d{4}-\d{2}-\d{2}$` regex + `parseLocalDate` round-trip; reject if invalid (return 422 with `{ error: 'parse_failed', message: ... }`).
- **API key** — `ANTHROPIC_API_KEY` env var (`.env.local`). If unset → 503 `{ error: 'parser_unconfigured', message: 'Set ANTHROPIC_API_KEY in .env.local to enable NL parsing.' }`. UI handles 503 by showing a graceful error.
- **Timeout** — 10s on the SDK call (Anthropic typical: ~2s for this prompt). On timeout → 504 `{ error: 'parser_timeout' }`.
- **No retry** — Single attempt; user can re-press Enter to retry. Avoid runaway cost.
- **Logging** — Log `info` with input length + parsed output (no PII redaction needed — single-user app, logs are local).

### Client-side Wiring (NL-01, NL-03)

- **Existing assets** — `CommandPaletteShell` already mounted in App.tsx via Phase 5; `Cmd+K` already opens it via `useKeyboardShortcuts.onOpenCommandK`. Phase 11 fills the empty CommandList with NL behavior.
- **New mode** — Replace `<CommandEmpty>No suggestions yet</CommandEmpty>` with an inline "press Enter to parse" hint. On Enter:
  - Set local `isParsing` state → show inline spinner
  - `POST /api/deadlines/parse { text }` via TanStack Query `useMutation`
  - On success: close palette → lift `prefillValues` to App.tsx → open form prefilled
  - On error: show inline error inside the palette (e.g., "Couldn't parse — try rewording") + keep palette open
- **Reuse Phase 7 prefillValues** — `App.tsx` already has `duplicateSource` state from POLISH-04; Phase 11 adds a sibling `nlSource: Partial<DeadlineCreate> | null` and feeds it into the existing `prefillValues` pipeline (with same `clear on submit/cancel` lifecycle).
- **NL-03 (never auto-save)** — The form opens prefilled. User MUST click Save. No keyboard shortcut to auto-confirm. Document this in UI with a small "Review & save" hint above the form when nlSource is active.
- **Input UX** — cmdk `CommandInput` with placeholder `'e.g., "Smith deposition June 15"'`. Submit on Enter; Esc closes (Radix default). Allow multi-line via Shift+Enter? — NO, single line only; brevity is the use case.

### Documentation & Operability

- **PROJECT.md** — Update Key Decisions table with NL parser row (above) + add to Out of Scope rationale that "NL parsing is the one deliberate exception to the 'no third-party data' rule, and only fires on explicit user invocation."
- **DEPLOYMENT.md** — New "Phase 11: NL Quick-Add (optional)" section: install `@anthropic-ai/sdk`, set `ANTHROPIC_API_KEY` in `.env.local`, sample console.anthropic.com URL, cost estimate, "skip this if you don't want NL — Cmd+K palette still works but Enter shows 'parser unconfigured'".
- **.env.example** — Add `ANTHROPIC_API_KEY=` with comment explaining optional + privacy note.
- **README.md** — Link to DEPLOYMENT.md section.
- **`npm run parse:once`** — Optional debug CLI: `tsx src/server/scripts/parse-once.ts "Smith deposition June 15"` prints the JSON. Useful for tuning the system prompt.

### Claude's Discretion

- Whether to add a tiny in-palette character counter (max 500) — recommend YES
- Whether to log token usage from Anthropic response — recommend YES (operability cost tracking)
- Whether to add a "Parse" button alongside Enter as an explicit affordance — recommend NO, Enter only matches cmdk convention
- Whether to add prompt-injection protection (the user's free-text shouldn't be able to make the LLM change behavior) — Anthropic's tool_choice forcing already constrains output; system prompt is a separate context block; risk is low. Recommend a one-line note in code explaining this.
- Whether to allow custom Anthropic model via env var (`NL_MODEL=claude-opus-4-7`) — recommend NO, hardcode for v2 simplicity
- Whether to cache identical parses for 1 hour to save cost — recommend NO (low duplication; not worth the cache invalidation surface)

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/client/components/help/CommandPaletteShell.tsx` — Phase 5 scaffold; Phase 11 fills the empty CommandList
- `src/client/App.tsx` — `commandKOpen` state + `setCommandKOpen` handler already wired; add `nlSource` state alongside `duplicateSource` (mirror POLISH-04 pattern)
- `src/client/components/DeadlineForm.tsx` — POLISH-04's `prefillValues` prop is the entry point (no changes needed; NL feeds the same prop)
- `src/client/hooks/useKeyboardShortcuts.ts` — `onOpenCommandK` already maps to Cmd+K + Ctrl+K
- `src/server/routes/deadlines.ts` — existing router; Phase 11 adds `POST /deadlines/parse` here
- `src/server/queries.ts` — `getAllDeadlineTypes()` already exists; reuse for tool-schema enumeration
- `src/shared/lib/date.ts` — `parseLocalDate` + `toISODateString` for date validation
- `src/shared/schemas/deadline.ts` — `DeadlineCreate` type for prefillValues
- `src/client/lib/api.ts` — existing `apiPost` helper pattern; add `parseDeadline(text)`
- `.env.local` / `.env.example` — Phase 10 already established the env-var pattern; just add ANTHROPIC_API_KEY
- `docs/DEPLOYMENT.md` — Phase 10 established the per-phase deployment section pattern

### Established Patterns
- Hono routes return `c.json()` with shaped errors (`{ error: { code, message } }`)
- Zod-validated request bodies via `@hono/zod-validator`
- TanStack Query `useMutation` for client-side POSTs
- Pessimistic save UX: nothing happens until server confirms (NL-03 is naturally pessimistic)
- pino logger; structured `{ inputLength, parsed }` JSON
- Dependency injection seam for testing (mock the Anthropic SDK in tests)
- Tests live alongside source

### Integration Points

NEW:
- `src/server/lib/nl-parser.ts` — Anthropic SDK wrapper with DI seam; pure function `parseDeadline(text, types, today): Promise<ParsedDeadline>`
- `src/server/lib/nl-parser.test.ts` — mock @anthropic-ai/sdk; verify tool_choice, system prompt, type resolution, error paths
- `src/server/routes/deadlines.parse.test.ts` — integration test for the route
- `src/client/components/help/CommandPaletteShell.test.tsx` — NL behavior tests
- `src/server/scripts/parse-once.ts` (optional) — manual debug CLI

MODIFIED:
- `src/server/routes/deadlines.ts` — add POST /deadlines/parse handler
- `src/client/components/help/CommandPaletteShell.tsx` — add NL state + mutation + onEnter
- `src/client/App.tsx` — add `nlSource` state, on parse success: setNlSource + close palette; clear on form submit/cancel; feed into `prefillValues` alongside duplicateSource
- `src/client/lib/api.ts` — add `parseDeadline(text: string)` POST helper
- `package.json` — add `@anthropic-ai/sdk` to dependencies; add `parse:once` script (optional)
- `.env.example` — add `ANTHROPIC_API_KEY=`
- `.planning/PROJECT.md` — update Key Decisions table + Context section noting NL exception
- `docs/DEPLOYMENT.md` — new "Phase 11: NL Quick-Add (optional)" section
- `README.md` — link to DEPLOYMENT section
- `tests/docs-exist.test.ts` — anchors

</code_context>

<specifics>
## Specific Ideas

- The cmdk `CommandInput` should NOT compete with cmdk's built-in filtering — set `shouldFilter={false}` on the parent `Command` so typing doesn't try to filter empty CommandItems
- When NL parse returns, the form's case-label input should focus AFTER prefill (matches POLISH-04 behavior — Phase 7 already does this via prefillValues effect)
- The "Review & save" hint above the form when nlSource is active should be visually distinct — yellow/amber accent matching today-cell color
- Error states inside the palette: parse_failed → "Couldn't parse — try rewording"; parser_unconfigured → "NL parser disabled — see docs/DEPLOYMENT.md#phase-11"; network/timeout → "Parser unreachable, try again"
- The DI seam in nl-parser.ts: `let anthropicImpl: (input) => Promise<output> = realAnthropicCall; export function setAnthropicImpl(impl) { anthropicImpl = impl }` — mirrors Phase 9/10 pattern
- PROJECT.md update must explicitly say "NL parser is optional — disabled by default when ANTHROPIC_API_KEY unset; data stays local in that mode"

</specifics>

<deferred>
## Deferred Ideas

- **Local Ollama fallback** — user picked hosted; v3 if requested
- **OpenAI / multi-provider** — single Anthropic for v2 simplicity
- **Streaming response** — one-shot suffices for ~50-char inputs
- **Suggestions / autocomplete inside palette** — out of scope
- **Voice input** — out of scope
- **Bulk parse** — one deadline per call
- **Conversation context (refine previous parse)** — out of scope; user re-types if wrong
- **Confidence score in response** — Anthropic doesn't expose; can derive from `stop_reason` but not actionable in v2
- **Cost dashboard / quota UI** — log to console only in v2
- **Token cache / parse cache** — low duplication value
- **Prompt-injection defense** — tool_choice forcing already protects output shape; system prompt isolation protects against role hijack

</deferred>

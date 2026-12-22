/**
 * NL-02: Anthropic SDK wrapper with dependency-injection seam for testing.
 *
 * parseDeadline(text, typeNames, today) calls the Anthropic Messages API
 * with forced tool_use to guarantee structured JSON output. The DI seam
 * (setAnthropicImpl / __resetAnthropicImpl) allows tests to inject a mock
 * without requiring ANTHROPIC_API_KEY in the test environment.
 *
 * Security notes:
 * - API key is read lazily inside buildRealImpl() (NOT at module import time)
 *   so test imports do not require the env var.
 * - Prompt injection note: tool_choice forcing + strict schema constrains
 *   output shape regardless of user input content.
 * - maxRetries: 0 disables SDK retry amplification (default is 2 retries,
 *   causing 3x API calls on timeout — T-11-01-RUNAWAY mitigation).
 */
import Anthropic from '@anthropic-ai/sdk'
import { logger } from '../logger.js'
import { parseLocalDate } from '../../shared/lib/date.js'
import { z } from 'zod'
import { cloudFallbackProvider, LlmCallError, llmProvider, openaiModel, openaiParse } from './llm.js'
import { LocalLlmUnavailableError, localLlmParse } from './local-llm.js'

// ─────────────────────────────────────────────────────────────────────────────
// Exported types
// ─────────────────────────────────────────────────────────────────────────────

export interface ParsedDeadline {
  caseLabel: string
  typeName: string         // raw LLM output; route resolves to typeId
  date: string             // YYYY-MM-DD (regex-validated)
  description: string | null  // null when LLM returns empty/missing
}

export type AnthropicCreateFn = (
  params: Anthropic.MessageCreateParams,
  options?: { timeout?: number }
) => Promise<Anthropic.Message>

// ─────────────────────────────────────────────────────────────────────────────
// Typed error classes
// ─────────────────────────────────────────────────────────────────────────────

export class ParserUnconfiguredError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParserUnconfiguredError'
  }
}

export class ParserFailedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParserFailedError'
  }
}

export class ParserTimeoutError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParserTimeoutError'
  }
}

export class ParserUnreachableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParserUnreachableError'
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Dependency-injection seam (tests override via setAnthropicImpl)
// ─────────────────────────────────────────────────────────────────────────────

let anthropicImpl: AnthropicCreateFn | null = null

export function setAnthropicImpl(fn: AnthropicCreateFn): void {
  anthropicImpl = fn
}

export function __resetAnthropicImpl(): void {
  anthropicImpl = null
}

// ─────────────────────────────────────────────────────────────────────────────
// Private: tool schema builder
// ─────────────────────────────────────────────────────────────────────────────

function buildTool(typeNames: string[]): Anthropic.Tool {
  return {
    name: 'parse_deadline',
    description: 'Extract a legal deadline from free text.',
    strict: true,  // grammar-constrained sampling — guarantees required fields + correct types
    input_schema: {
      type: 'object' as const,
      properties: {
        caseLabel: {
          type: 'string',
          description: 'Short case name, e.g. "Smith v. Jones"',
        },
        typeName: {
          type: 'string',
          description: 'One of: ' + typeNames.join(', ') + ' — pick the closest match',
        },
        date: {
          type: 'string',
          pattern: '^\\d{4}-\\d{2}-\\d{2}$',  // simple regex, supported in strict mode
          description: 'ISO date YYYY-MM-DD',
        },
        description: {
          type: 'string',
          description: 'Optional brief note; empty string if none',
        },
      },
      required: ['caseLabel', 'typeName', 'date'],
      additionalProperties: false,  // required for strict: true
    },
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Private: real implementation builder (lazy — reads env at call time)
// ─────────────────────────────────────────────────────────────────────────────

function buildRealImpl(): AnthropicCreateFn {
  // T-11-01-AUTH: API key read lazily per-call; never logged; never read at import time.
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY!,
    maxRetries: 0,  // T-11-01-RUNAWAY: disable SDK retry amplification (default=2)
  })
  return (params, options) =>
    client.messages.create(params, options) as Promise<Anthropic.Message>
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export: parseDeadline
// ─────────────────────────────────────────────────────────────────────────────

const QuickAddSchema = z.object({
  caseLabel: z.string().describe('Short case name, e.g. "Smith v. Jones"'),
  typeName: z.string().describe('One of the allowed deadline types, closest match'),
  date: z.string().describe('ISO date YYYY-MM-DD'),
  description: z.string().describe('Optional brief note; empty string if none'),
})

function quickAddInstructions(typeNames: string[], today: string): string {
  return (
    `Today is ${today}. Extract a single legal-deadline record from the user's input. ` +
    'Use a date in the FUTURE unless the user clearly says past. ' +
    'If month/day is ambiguous, prefer US conventions. ' +
    'If no year given, infer the next occurrence (this year if upcoming, next year if past). ' +
    `typeName must be the closest of: ${typeNames.join(', ')}.`
  )
}

function validateParsedDeadline(parsed: z.infer<typeof QuickAddSchema>): ParsedDeadline {
  // T-11-01-HALLUCINATE: same defense-in-depth date validation across all providers (SAFE-03)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.date) || parseLocalDate(parsed.date) === null) {
    throw new ParserFailedError('Parser returned invalid date format')
  }
  return {
    caseLabel: parsed.caseLabel,
    typeName: parsed.typeName,
    date: parsed.date,
    description: parsed.description.trim() || null,
  }
}

/** Local/LAN OpenAI-compatible path (WSL primary -> LAN Ollama fallback). */
async function parseWithLocal(text: string, typeNames: string[], today: string): Promise<ParsedDeadline> {
  const parsed = await localLlmParse({
    instructions: quickAddInstructions(typeNames, today),
    input: text,
    schema: QuickAddSchema,
    schemaName: 'deadline',
    timeoutMs: 60_000,
  }, 'nl-parse')
  return validateParsedDeadline(parsed)
}

/** OpenAI path (LLM_PROVIDER / OPENAI_API_KEY, see lib/llm.ts). Same validation as the Claude path. */
async function parseWithOpenAI(text: string, typeNames: string[], today: string): Promise<ParsedDeadline> {
  if (!process.env.OPENAI_API_KEY) throw new ParserUnconfiguredError('OPENAI_API_KEY is not set')
  let parsed: z.infer<typeof QuickAddSchema>
  try {
    parsed = await openaiParse({
      model: openaiModel(),
      instructions: quickAddInstructions(typeNames, today),
      input: text,
      schema: QuickAddSchema,
      schemaName: 'deadline',
      effort: 'low',
      maxOutputTokens: 2000,  // includes reasoning tokens
      timeoutMs: 15_000,
    }, 'nl-parse')
  } catch (err) {
    if (err instanceof LlmCallError && err.kind === 'timeout') throw new ParserTimeoutError(err.message)
    throw new ParserFailedError(err instanceof Error ? err.message : 'Unknown error')
  }
  return validateParsedDeadline(parsed)
}

async function parseWithAnthropic(text: string, typeNames: string[], today: string): Promise<ParsedDeadline> {
  // Guard: if no mock is injected AND the env var is missing, fail fast before
  // buildRealImpl() tries to construct an Anthropic client with an undefined key.
  if (anthropicImpl === null && !process.env.ANTHROPIC_API_KEY) {
    throw new ParserUnconfiguredError('ANTHROPIC_API_KEY is not set')
  }

  const callFn = anthropicImpl ?? buildRealImpl()

  // System prompt per CONTEXT.md decisions
  const systemPrompt =
    `Today is ${today}. Extract a single legal-deadline record from the user's input. ` +
    'Use a date in the FUTURE unless the user clearly says past. ' +
    'If month/day is ambiguous, prefer US conventions. ' +
    'If no year given, infer the next occurrence (this year if upcoming, next year if past).'

  let response: Anthropic.Message
  try {
    response = await callFn(
      {
        model: 'claude-sonnet-4-6',
        max_tokens: 256,
        system: systemPrompt,
        messages: [{ role: 'user', content: text }],
        tools: [buildTool(typeNames)],
        tool_choice: { type: 'tool', name: 'parse_deadline' },
      },
      { timeout: 10_000 }
    )
  } catch (err: unknown) {
    const anyErr = err as { name?: string; message?: string }
    // T-11-01-RUNAWAY: timeout check — use name-check to avoid importing real SDK error class in tests
    if (anyErr.name === 'APIConnectionTimeoutError') {
      throw new ParserTimeoutError('Anthropic API timed out after 10s')
    }
    logger.error({ err }, 'nl-parser: SDK call failed')
    throw new ParserFailedError(anyErr.message ?? 'Unknown SDK error')
  }

  // Extract tool_use block from response
  const toolBlock = response.content.find((b) => b.type === 'tool_use')
  if (!toolBlock || toolBlock.type !== 'tool_use') {
    throw new ParserFailedError('No tool_use block in response')
  }

  const input = toolBlock.input as {
    caseLabel: string
    typeName: string
    date: string
    description?: string
  }

  // T-11-01-HALLUCINATE: defense-in-depth date validation (SAFE-03)
  // Regex check + parseLocalDate calendar round-trip (catches invalid dates like Feb 30)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || parseLocalDate(input.date) === null) {
    throw new ParserFailedError('Parser returned invalid date format')
  }

  // Coerce empty/missing description to null (T-11-01-LEAK: raw text NOT logged, only inputLength)
  const description = input.description?.trim() || null

  // Log structured success info for cost tracking (T-11-01-LEAK: raw text not logged)
  logger.info(
    {
      inputLength: text.length,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      caseLabel: input.caseLabel,
      typeName: input.typeName,
      date: input.date,
    },
    'nl-parse: success'
  )

  return {
    caseLabel: input.caseLabel,
    typeName: input.typeName,
    date: input.date,
    description,
  }
}

export async function parseDeadline(
  text: string,
  typeNames: string[],
  today: string  // YYYY-MM-DD, from toISODateString(new Date()) in route
): Promise<ParsedDeadline> {
  // Test DI seam: when an Anthropic mock is injected, exercise the Anthropic path directly
  if (anthropicImpl !== null) return parseWithAnthropic(text, typeNames, today)

  const provider = llmProvider()
  if (provider === 'openai') return parseWithOpenAI(text, typeNames, today)
  if (provider === 'anthropic') return parseWithAnthropic(text, typeNames, today)

  // Local-first ('local') or local-only ('local-only'): WSL primary -> LAN Ollama fallback
  try {
    return await parseWithLocal(text, typeNames, today)
  } catch (err) {
    if (err instanceof LocalLlmUnavailableError) {
      if (provider === 'local') {
        const cloud = cloudFallbackProvider()
        if (cloud === 'openai') {
          logger.warn({ err: err.message }, 'nl-parse: local/LAN LLM unreachable; falling back to OpenAI')
          return parseWithOpenAI(text, typeNames, today)
        }
        if (cloud === 'anthropic') {
          logger.warn({ err: err.message }, 'nl-parse: local/LAN LLM unreachable; falling back to Anthropic')
          return parseWithAnthropic(text, typeNames, today)
        }
      }
      throw new ParserUnreachableError(err.message)
    }
    throw err
  }
}

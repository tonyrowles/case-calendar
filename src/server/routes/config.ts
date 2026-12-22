// Settings > Setup: GET/PUT /api/config (values formerly only in .env.local) and service status.
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { CONFIG_KEYS, SYSTEM_TIME_ZONE, configView, isConfigKey, saveConfig, type ConfigKey } from '../lib/config.js'
import { applyConfigChanges } from '../services.js'
import { cloudFallbackProvider, llmConfigured, llmProvider } from '../lib/llm.js'
import {
  DEFAULT_LOCAL_LLM_FALLBACK_MODEL,
  DEFAULT_LOCAL_LLM_FALLBACK_URL,
  DEFAULT_LOCAL_LLM_MODEL,
  DEFAULT_LOCAL_LLM_REASONING_EFFORT,
  DEFAULT_LOCAL_LLM_URL,
  listLocalModels,
  validateLanBaseUrl,
} from '../lib/local-llm.js'
import { emailDigestStatus } from '../workers/email.js'
import { emailImportConfig, emailImportStatus } from '../workers/email-import.js'
import { wallpaperWorkerRunning } from '../workers/wallpaper.js'
import { checkForUpdate, downloadUpdate } from '../lib/updates.js'
import { type AppVariables } from '../middleware/user-context.js'
import { logger } from '../logger.js'

export const configRouter = new Hono<{ Variables: AppVariables }>()

function view() {
  return {
    fields: configView(),
    defaultTimeZone: SYSTEM_TIME_ZONE,
    status: {
      ai: {
        provider: llmProvider(),
        configured: llmConfigured(),
        cloudFallback: cloudFallbackProvider(),
        local: {
          primaryUrl: DEFAULT_LOCAL_LLM_URL,
          primaryModel: DEFAULT_LOCAL_LLM_MODEL,
          fallbackUrl: DEFAULT_LOCAL_LLM_FALLBACK_URL,
          fallbackModel: DEFAULT_LOCAL_LLM_FALLBACK_MODEL,
          reasoningEffort: DEFAULT_LOCAL_LLM_REASONING_EFFORT,
        },
      },
      digest: emailDigestStatus(),
      emailImport: { enabled: emailImportConfig() !== null, lastCheck: emailImportStatus() },
      wallpaper: { running: wallpaperWorkerRunning() },
    },
  }
}

configRouter.get('/config', (c) => c.json(view()))

const putSchema = z.object({
  values: z.record(z.string(), z.string().max(2000)).refine(v => Object.keys(v).length > 0, 'Nothing to save'),
})

// PUT /api/config { values: { NAME: "value" } }  ('' = not set)
configRouter.put(
  '/config',
  zValidator('json', putSchema, (result, c) => {
    if (!result.success) return c.json({ error: { code: 'validation_failed', message: 'Nothing to save.' } }, 422)
  }),
  async (c) => {
    const { values } = c.req.valid('json')
    const unknown = Object.keys(values).filter(k => !isConfigKey(k))
    if (unknown.length > 0) {
      return c.json({ error: { code: 'validation_failed', message: `Unknown setting: ${unknown.join(', ')}` } }, 422)
    }
    const result = saveConfig(values as Partial<Record<ConfigKey, string>>)
    if ('errors' in result) {
      return c.json({ error: { code: 'validation_failed', message: 'Some values are not valid.', fields: result.errors } }, 422)
    }
    try {
      await applyConfigChanges(result.changed)
    } catch (err) {
      logger.error({ err, changed: result.changed }, 'config: restarting services failed')
    }
    logger.info({ changed: result.changed }, 'config: saved')   // names only, never values
    return c.json(view())
  }
)

// POST /api/config/llm-models { baseUrl } -> { models: string[] }
const probeSchema = z.object({
  baseUrl: z.string().min(1).max(2000),
})

configRouter.post(
  '/config/llm-models',
  zValidator('json', probeSchema, (result, c) => {
    if (!result.success) return c.json({ error: { code: 'validation_failed', message: 'Endpoint URL is required.' } }, 422)
  }),
  async (c) => {
    const { baseUrl } = c.req.valid('json')
    let normalized: string
    try {
      normalized = validateLanBaseUrl(baseUrl)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid local/LAN URL.'
      return c.json({ error: { code: 'validation_failed', message } }, 422)
    }
    try {
      const models = await listLocalModels(normalized)
      return c.json({ models })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Endpoint unreachable.'
      logger.warn({ err: message, baseUrl: normalized }, 'config: local LLM model probe failed')
      return c.json({ error: { code: 'probe_failed', message } }, 502)
    }
  }
)

// GET /api/updates: installed copies compare their version with the newest GitHub Release
configRouter.get('/updates', async (c) => c.json(await checkForUpdate()))

// POST /api/updates/download -> { path, version }: the tray runs the downloaded installer
configRouter.post('/updates/download', async (c) => {
  try {
    return c.json(await downloadUpdate())
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Download failed.'
    logger.warn({ err }, 'updates: download failed')
    return c.json({ error: { code: 'update_failed', message } }, 502)
  }
})

export { CONFIG_KEYS }

import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ConfigSaveError, getConfig, getUpdateStatus, probeLocalLlmModels, saveConfig, type AppConfig, type ConfigKey } from '@/client/lib/api.js'
import { Button } from '@/client/components/ui/button.js'
import { Input } from '@/client/components/ui/input.js'
import { Switch } from '@/client/components/ui/switch.js'
import { cn } from '@/client/lib/utils.js'

type Values = Partial<Record<ConfigKey, string>>

interface FieldSpec {
  key: ConfigKey
  label: string
  kind?: 'text' | 'secret' | 'email' | 'select'
  placeholder?: string
  help?: React.ReactNode
  options?: Array<{ value: string; label: string }>
  advanced?: boolean
}

function useSave() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Values) => saveConfig(values),
    onSuccess: data => queryClient.setQueryData(['config'], data),
  })
}

function SourceNote({ cfg, k }: { cfg: AppConfig; k: ConfigKey }) {
  return cfg.fields[k].source === 'env'
    ? <span className="text-xs text-muted-foreground"> (from .env.local)</span>
    : null
}

function StatusLine({ tone, children }: { tone: 'ok' | 'off' | 'error'; children: React.ReactNode }) {
  return (
    <p className={cn('text-xs', tone === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
      <span aria-hidden="true" className={cn('inline-block size-2 rounded-full mr-1.5 align-middle', tone === 'ok' ? 'bg-green-600' : tone === 'error' ? 'bg-destructive' : 'bg-muted-foreground/40')} />
      {children}
    </p>
  )
}

/**
 * A card of fields saved together with one button. Only changed fields are sent; secret
 * fields start empty (blank = keep the saved value) and can be removed explicitly.
 * `configured`: the card starts collapsed to its title, switch and status line, with an
 * Edit button; it opens on its own while something needs attention (configured = false).
 */
function SetupCard({ title, intro, cfg, fields, toggle, status, configured = false }: {
  title: string
  intro?: React.ReactNode
  cfg: AppConfig
  fields: FieldSpec[]
  toggle?: { key: ConfigKey; label: string }
  status?: React.ReactNode
  configured?: boolean
}) {
  const save = useSave()
  const [editing, setEditing] = useState(false)
  const collapsible = configured && fields.length > 0
  const open = !collapsible || editing
  const [draft, setDraft] = useState<Values>({})
  const [errors, setErrors] = useState<Partial<Record<ConfigKey, string>>>({})
  const [message, setMessage] = useState<string | null>(null)
  const dirty = Object.keys(draft).length > 0
  const enabled = toggle ? cfg.fields[toggle.key].value === 'true' : true

  const submit = (values: Values) => {
    setMessage(null)
    save.mutate(values, {
      onSuccess: () => { setDraft({}); setErrors({}); setMessage('Saved.') },
      onError: err => {
        setErrors(err instanceof ConfigSaveError ? err.fields : {})
        setMessage(err.message)
      },
    })
  }

  const current = (f: FieldSpec) => draft[f.key] ?? (f.kind === 'secret' ? '' : cfg.fields[f.key].value ?? '')
  const set = (k: ConfigKey, v: string) => setDraft(d => ({ ...d, [k]: v }))

  const renderField = (f: FieldSpec) => {
    const id = `setup-${f.key}`
    const err = errors[f.key]
    const isSecretSet = f.kind === 'secret' && cfg.fields[f.key].set
    return (
      <div key={f.key} className="space-y-1">
        <label htmlFor={id} className="text-sm font-medium">{f.label}<SourceNote cfg={cfg} k={f.key} /></label>
        <div className="flex items-center gap-2">
          {f.kind === 'select' ? (
            <select
              id={id}
              className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm"
              value={current(f)}
              onChange={e => set(f.key, e.target.value)}
            >
              {f.options!.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <Input
              id={id}
              type={f.kind === 'secret' ? 'password' : f.kind === 'email' ? 'email' : 'text'}
              autoComplete="off"
              spellCheck={false}
              value={current(f)}
              placeholder={isSecretSet ? 'Saved (type to replace)' : f.placeholder}
              onChange={e => set(f.key, e.target.value)}
              aria-invalid={err ? true : undefined}
            />
          )}
          {isSecretSet && draft[f.key] === undefined && (
            <Button type="button" variant="ghost" size="sm" onClick={() => submit({ [f.key]: '' })} disabled={save.isPending}>
              Remove
            </Button>
          )}
        </div>
        {err && <p className="text-xs text-destructive">{err}</p>}
        {f.help && !err && <p className="text-xs text-muted-foreground">{f.help}</p>}
      </div>
    )
  }

  const basic = fields.filter(f => !f.advanced)
  const advanced = fields.filter(f => f.advanced)

  return (
    <div className="rounded-lg border bg-card p-4 space-y-3" data-testid={`setup-card-${title.toLowerCase().replace(/\s+/g, '-')}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold">{title}</h4>
          {/* The description is for setting up: hidden once the card is set up, until Edit */}
          {intro && (!configured || editing) && <p className="text-sm text-muted-foreground mt-0.5">{intro}</p>}
        </div>
        <div className="flex items-center gap-2">
          {collapsible && (
            <Button type="button" variant="ghost" size="sm" aria-expanded={open} aria-label={`${open ? 'Done editing' : 'Edit'} ${title}`}
              onClick={() => { setEditing(e => !e); setDraft({}); setErrors({}); setMessage(null) }}>
              {open ? 'Done' : 'Edit'}
            </Button>
          )}
          {toggle && (
            <Switch
              aria-label={toggle.label}
              checked={enabled}
              disabled={save.isPending}
              onCheckedChange={on => submit({ [toggle.key]: on ? 'true' : 'false' })}
            />
          )}
        </div>
      </div>
      {status}
      {!open && message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
      {open && basic.map(renderField)}
      {open && advanced.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Advanced</summary>
          <div className="space-y-3 mt-3">{advanced.map(renderField)}</div>
        </details>
      )}
      {open && fields.length > 0 && (
        <div className="flex items-center gap-3">
          <Button type="button" size="sm" disabled={!dirty || save.isPending} onClick={() => submit(draft)}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
          {dirty && <Button type="button" variant="ghost" size="sm" onClick={() => { setDraft({}); setErrors({}) }}>Cancel</Button>}
          {message && <span role="status" className={cn('text-xs', Object.keys(errors).length || save.isError ? 'text-destructive' : 'text-muted-foreground')}>{message}</span>}
        </div>
      )}
    </div>
  )
}

function TimeZoneCard({ cfg }: { cfg: AppConfig }) {
  const save = useSave()
  const zones = useMemo(() => {
    try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone') }
    catch { return [] }
  }, [])
  const saved = cfg.fields.TZ.source === 'app' ? cfg.fields.TZ.value ?? '' : ''
  const effective = cfg.fields.TZ.value || cfg.defaultTimeZone
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const options = zones.includes(saved) || saved === '' ? zones : [saved, ...zones]
  return (
    <div className="rounded-lg border bg-card p-4 space-y-2">
      <h4 className="font-semibold">Time zone</h4>
      <p className="text-sm text-muted-foreground">Decides what “today” is for the wallpaper, the list and the daily digest.</p>
      <select
        aria-label="Time zone"
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        value={saved}
        disabled={save.isPending}
        onChange={e => save.mutate({ TZ: e.target.value })}
      >
        <option value="">This computer’s time zone ({cfg.defaultTimeZone})</option>
        {options.map(z => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
      </select>
      {effective !== browserZone && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          This browser is set to {browserZone.replace(/_/g, ' ')}, so dates in this window may differ from the wallpaper.
        </p>
      )}
    </div>
  )
}

/**
 * Installed copies: version, newest release, and the optional GitHub token needed while
 * the repository is private. Developer checkouts update through git and say so.
 */
function UpdatesCard({ cfg }: { cfg: AppConfig }) {
  const updates = useQuery({
    queryKey: ['updates', cfg.fields.UPDATE_GITHUB_TOKEN.set],   // re-check after the token changes
    queryFn: getUpdateStatus,
    staleTime: 60_000,
  })
  const u = updates.data
  if (u && !u.installed) {
    return (
      <div className="rounded-lg border bg-card p-4 space-y-1">
        <h4 className="font-semibold">Updates</h4>
        <p className="text-sm text-muted-foreground">This copy runs from a git checkout and updates through git (tray menu &gt; Install update).</p>
      </div>
    )
  }
  const status = !u
    ? <StatusLine tone="off">{updates.isError ? 'Could not check for updates.' : 'Checking for updates…'}</StatusLine>
    : u.error
      ? <StatusLine tone="error">Version {u.current}. {u.error}</StatusLine>
      : u.available
        ? <StatusLine tone="ok">Version {u.latest} is available (you have {u.current}). Install it from the tray menu: Install update.</StatusLine>
        : <StatusLine tone="ok">Version {u.current} is up to date.</StatusLine>
  // The token only matters for a private repository: show it when the check says so (or
  // one is saved); otherwise it stays under Advanced
  const tokenNeeded = cfg.fields.UPDATE_GITHUB_TOKEN.set || /private|token/i.test(u?.error ?? '')
  return (
    <SetupCard
      title="Updates"
      intro="The tray checks GitHub for new versions every 6 hours."
      cfg={cfg}
      status={status}
      configured={!!u && !u.error}
      fields={[
        {
          advanced: !tokenNeeded,
          key: 'UPDATE_GITHUB_TOKEN',
          label: 'GitHub token (only for a private repository)',
          kind: 'secret',
          placeholder: 'github_pat_…',
          help: 'github.com/settings/personal-access-tokens → Fine-grained token → only this repository → Contents: Read-only. Leave empty for a public repository.',
        },
      ]}
    />
  )
}

interface ProbeState {
  busy: boolean
  models: string[]
  message: string | null
  error: boolean
}

const EMPTY_PROBE: ProbeState = { busy: false, models: [], message: null, error: false }

function AiProviderCard({ cfg }: { cfg: AppConfig }) {
  const save = useSave()
  const { ai } = cfg.status
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Values>({})
  const [errors, setErrors] = useState<Partial<Record<ConfigKey, string>>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [primaryProbe, setPrimaryProbe] = useState<ProbeState>(EMPTY_PROBE)
  const [fallbackProbe, setFallbackProbe] = useState<ProbeState>(EMPTY_PROBE)

  const collapsible = ai.configured
  const open = !collapsible || editing
  const dirty = Object.keys(draft).length > 0

  const current = (k: ConfigKey, isSecret = false) => draft[k] ?? (isSecret ? '' : cfg.fields[k]?.value ?? '')
  const set = (k: ConfigKey, v: string) => setDraft(d => ({ ...d, [k]: v }))

  const effectiveMode = (current('LLM_PROVIDER') || ai.provider || 'local') as 'local' | 'local-only' | 'openai' | 'anthropic'
  const showLocal = effectiveMode === 'local' || effectiveMode === 'local-only'
  const showCloudKeys = effectiveMode !== 'local-only'
  const defaults = ai.local

  const submit = (values: Values) => {
    setMessage(null)
    save.mutate(values, {
      onSuccess: () => { setDraft({}); setErrors({}); setMessage('Saved.') },
      onError: err => {
        setErrors(err instanceof ConfigSaveError ? err.fields : {})
        setMessage(err.message)
      },
    })
  }

  const probe = async (baseUrl: string, setProbe: (next: ProbeState) => void) => {
    const target = baseUrl.trim()
    if (!target || target.toLowerCase() === 'none' || target.toLowerCase() === 'off') {
      setProbe({ busy: false, models: [], message: 'Endpoint is disabled.', error: true })
      return
    }
    setProbe({ busy: true, models: [], message: 'Checking…', error: false })
    try {
      const { models } = await probeLocalLlmModels(target)
      setProbe({
        busy: false,
        models,
        message: models.length > 0
          ? `Online (${models.length} ${models.length === 1 ? 'model' : 'models'}: ${models.slice(0, 3).join(', ')}${models.length > 3 ? ', …' : ''})`
          : 'Online (no models loaded)',
        error: false,
      })
    } catch (err) {
      setProbe({
        busy: false,
        models: [],
        message: `Unreachable: ${err instanceof Error ? err.message : String(err)}`,
        error: true,
      })
    }
  }

  const cloudLabel = ai.cloudFallback === 'openai' ? 'OpenAI' : ai.cloudFallback === 'anthropic' ? 'Anthropic' : null
  const statusNode = !ai.configured
    ? <StatusLine tone="off">Not set up: add an API key or local endpoint to turn on AI features.</StatusLine>
    : ai.provider === 'local'
      ? <StatusLine tone="ok">Using local LLM (WSL → LAN Ollama{cloudLabel ? ` → ${cloudLabel} fallback` : ''}).</StatusLine>
      : ai.provider === 'local-only'
        ? <StatusLine tone="ok">Using local LLM only (WSL → LAN Ollama).</StatusLine>
        : <StatusLine tone="ok">Using {ai.provider === 'openai' ? 'OpenAI' : 'Anthropic'}.</StatusLine>

  const renderSecret = (key: ConfigKey, label: string, placeholder: string, help: React.ReactNode) => {
    const id = `setup-${key}`
    const err = errors[key]
    const isSet = cfg.fields[key]?.set
    return (
      <div key={key} className="space-y-1">
        <label htmlFor={id} className="text-sm font-medium">{label}<SourceNote cfg={cfg} k={key} /></label>
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={current(key, true)}
            placeholder={isSet ? 'Saved (type to replace)' : placeholder}
            onChange={e => set(key, e.target.value)}
            aria-invalid={err ? true : undefined}
          />
          {isSet && draft[key] === undefined && (
            <Button type="button" variant="ghost" size="sm" onClick={() => submit({ [key]: '' })} disabled={save.isPending}>
              Remove
            </Button>
          )}
        </div>
        {err && <p className="text-xs text-destructive">{err}</p>}
        {help && !err && <p className="text-xs text-muted-foreground">{help}</p>}
      </div>
    )
  }

  const anthropicInBasic = effectiveMode === 'anthropic' || !!cfg.fields.ANTHROPIC_API_KEY?.set
  const primaryEffectiveUrl = current('LOCAL_LLM_URL') || defaults?.primaryUrl || ''
  const fallbackEffectiveUrl = current('LOCAL_LLM_FALLBACK_URL') || defaults?.fallbackUrl || ''

  return (
    <div className="rounded-lg border bg-card p-4 space-y-3" data-testid="setup-card-ai-provider">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold">AI provider</h4>
          {(!ai.configured || editing) && (
            <p className="text-sm text-muted-foreground mt-0.5">
              Reads deadlines from typed text (Ctrl+K), pasted orders and emailed orders. Defaults to local WSL (Muse Glimmer) with LAN Ollama (gpt-oss) fallback.
            </p>
          )}
        </div>
        {collapsible && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-label={`${open ? 'Done editing' : 'Edit'} AI provider`}
            onClick={() => { setEditing(e => !e); setDraft({}); setErrors({}); setMessage(null) }}
          >
            {open ? 'Done' : 'Edit'}
          </Button>
        )}
      </div>
      {statusNode}
      {!open && message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}

      {open && (
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="setup-LLM_PROVIDER" className="text-sm font-medium">
              Provider<SourceNote cfg={cfg} k="LLM_PROVIDER" />
            </label>
            <select
              id="setup-LLM_PROVIDER"
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={current('LLM_PROVIDER')}
              onChange={e => set('LLM_PROVIDER', e.target.value)}
            >
              <option value="">Local first (WSL → LAN Ollama → optional Cloud)</option>
              <option value="local-only">Local only (WSL → LAN Ollama, never Cloud)</option>
              <option value="openai">OpenAI (cloud only)</option>
              <option value="anthropic">Anthropic (cloud only)</option>
            </select>
            {errors.LLM_PROVIDER && <p className="text-xs text-destructive">{errors.LLM_PROVIDER}</p>}
          </div>

          {showLocal && (
            <>
              <div className="border-t pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Primary endpoint (WSL / local)</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={primaryProbe.busy || !primaryEffectiveUrl}
                    onClick={() => void probe(primaryEffectiveUrl, setPrimaryProbe)}
                  >
                    {primaryProbe.busy ? 'Checking…' : 'Test & list models'}
                  </Button>
                </div>
                <div className="space-y-1">
                  <label htmlFor="setup-LOCAL_LLM_URL" className="text-xs text-muted-foreground">
                    Primary LLM URL<SourceNote cfg={cfg} k="LOCAL_LLM_URL" />
                  </label>
                  <Input
                    id="setup-LOCAL_LLM_URL"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={current('LOCAL_LLM_URL')}
                    placeholder={defaults?.primaryUrl}
                    onChange={e => set('LOCAL_LLM_URL', e.target.value)}
                    aria-invalid={errors.LOCAL_LLM_URL ? true : undefined}
                  />
                  {errors.LOCAL_LLM_URL && <p className="text-xs text-destructive">{errors.LOCAL_LLM_URL}</p>}
                </div>
                <div className="space-y-1">
                  <label htmlFor="setup-LOCAL_LLM_MODEL" className="text-xs text-muted-foreground">
                    Primary LLM model<SourceNote cfg={cfg} k="LOCAL_LLM_MODEL" />
                  </label>
                  <Input
                    id="setup-LOCAL_LLM_MODEL"
                    type="text"
                    list="primary-llm-models"
                    autoComplete="off"
                    spellCheck={false}
                    value={current('LOCAL_LLM_MODEL')}
                    placeholder={defaults?.primaryModel ? `${defaults.primaryModel} (detects loaded model)` : 'auto'}
                    onChange={e => set('LOCAL_LLM_MODEL', e.target.value)}
                  />
                  <datalist id="primary-llm-models">
                    <option value="auto" />
                    {primaryProbe.models.map(m => <option key={m} value={m} />)}
                  </datalist>
                </div>
                {primaryProbe.message && (
                  <p className={cn('text-xs', primaryProbe.error ? 'text-destructive' : 'text-green-700 dark:text-green-400')}>
                    {primaryProbe.message}
                  </p>
                )}
              </div>

              <div className="border-t pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Fallback endpoint (LAN Ollama)</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={fallbackProbe.busy || !fallbackEffectiveUrl}
                    onClick={() => void probe(fallbackEffectiveUrl, setFallbackProbe)}
                  >
                    {fallbackProbe.busy ? 'Checking…' : 'Test & list models'}
                  </Button>
                </div>
                <div className="space-y-1">
                  <label htmlFor="setup-LOCAL_LLM_FALLBACK_URL" className="text-xs text-muted-foreground">
                    Fallback LLM URL<SourceNote cfg={cfg} k="LOCAL_LLM_FALLBACK_URL" />
                  </label>
                  <Input
                    id="setup-LOCAL_LLM_FALLBACK_URL"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={current('LOCAL_LLM_FALLBACK_URL')}
                    placeholder={defaults?.fallbackUrl}
                    onChange={e => set('LOCAL_LLM_FALLBACK_URL', e.target.value)}
                    aria-invalid={errors.LOCAL_LLM_FALLBACK_URL ? true : undefined}
                  />
                  {errors.LOCAL_LLM_FALLBACK_URL
                    ? <p className="text-xs text-destructive">{errors.LOCAL_LLM_FALLBACK_URL}</p>
                    : <p className="text-xs text-muted-foreground">Used automatically if WSL is unreachable. Set to &ldquo;none&rdquo; to disable.</p>}
                </div>
                <div className="space-y-1">
                  <label htmlFor="setup-LOCAL_LLM_FALLBACK_MODEL" className="text-xs text-muted-foreground">
                    Fallback LLM model<SourceNote cfg={cfg} k="LOCAL_LLM_FALLBACK_MODEL" />
                  </label>
                  <Input
                    id="setup-LOCAL_LLM_FALLBACK_MODEL"
                    type="text"
                    list="fallback-llm-models"
                    autoComplete="off"
                    spellCheck={false}
                    value={current('LOCAL_LLM_FALLBACK_MODEL')}
                    placeholder={defaults?.fallbackModel || 'gpt-oss:20b'}
                    onChange={e => set('LOCAL_LLM_FALLBACK_MODEL', e.target.value)}
                  />
                  <datalist id="fallback-llm-models">
                    {fallbackProbe.models.map(m => <option key={m} value={m} />)}
                  </datalist>
                </div>
                {fallbackProbe.message && (
                  <p className={cn('text-xs', fallbackProbe.error ? 'text-destructive' : 'text-green-700 dark:text-green-400')}>
                    {fallbackProbe.message}
                  </p>
                )}
              </div>

              <div className="border-t pt-3 space-y-1">
                <label htmlFor="setup-LOCAL_LLM_REASONING_EFFORT" className="text-sm font-medium">
                  Reasoning effort<SourceNote cfg={cfg} k="LOCAL_LLM_REASONING_EFFORT" />
                </label>
                <select
                  id="setup-LOCAL_LLM_REASONING_EFFORT"
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  value={current('LOCAL_LLM_REASONING_EFFORT')}
                  onChange={e => set('LOCAL_LLM_REASONING_EFFORT', e.target.value)}
                >
                  <option value="">Low (fast — default)</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="none">Off (omit reasoning_effort)</option>
                </select>
                {errors.LOCAL_LLM_REASONING_EFFORT && <p className="text-xs text-destructive">{errors.LOCAL_LLM_REASONING_EFFORT}</p>}
              </div>
            </>
          )}

          {showCloudKeys && (
            <>
              <div className={showLocal ? 'border-t pt-3 space-y-3' : 'space-y-3'}>
                {renderSecret(
                  'OPENAI_API_KEY',
                  'OpenAI API key',
                  'sk-…',
                  <>Optional cloud {showLocal ? 'fallback' : 'provider'}: create one at platform.openai.com → API keys (separate from a ChatGPT subscription).</>
                )}
                {anthropicInBasic && renderSecret(
                  'ANTHROPIC_API_KEY',
                  'Anthropic API key',
                  'sk-ant-…',
                  'Optional alternative to OpenAI: console.anthropic.com → API keys.'
                )}
              </div>

              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Advanced</summary>
                <div className="space-y-3 mt-3">
                  {!anthropicInBasic && renderSecret(
                    'ANTHROPIC_API_KEY',
                    'Anthropic API key',
                    'sk-ant-…',
                    'Optional alternative to OpenAI: console.anthropic.com → API keys.'
                  )}
                  <div className="space-y-1">
                    <label htmlFor="setup-OPENAI_MODEL" className="text-sm font-medium">
                      OpenAI model<SourceNote cfg={cfg} k="OPENAI_MODEL" />
                    </label>
                    <Input
                      id="setup-OPENAI_MODEL"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={current('OPENAI_MODEL')}
                      placeholder="gpt-5.6"
                      onChange={e => set('OPENAI_MODEL', e.target.value)}
                    />
                  </div>
                </div>
              </details>
            </>
          )}

          <div className="flex items-center gap-3">
            <Button type="button" size="sm" disabled={!dirty || save.isPending} onClick={() => submit(draft)}>
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
            {dirty && <Button type="button" variant="ghost" size="sm" onClick={() => { setDraft({}); setErrors({}) }}>Cancel</Button>}
            {message && <span role="status" className={cn('text-xs', Object.keys(errors).length || save.isError ? 'text-destructive' : 'text-muted-foreground')}>{message}</span>}
          </div>
        </div>
      )}
    </div>
  )
}

/** Settings > Setup: everything that used to need .env.local. Changes apply immediately. */
export function SetupSettings(): React.JSX.Element {
  const configQuery = useQuery({ queryKey: ['config'], queryFn: getConfig })
  const cfg = configQuery.data

  if (configQuery.isError) return <p className="text-sm text-destructive">Couldn't load setup. Refresh the page.</p>
  if (!cfg) return <div className="h-24 animate-pulse rounded-lg bg-muted" />

  const { status } = cfg
  const account = cfg.fields.SMTP_USER.value || ''
  const lastCheck = status.emailImport.lastCheck

  return (
    <div className="space-y-3">
      <TimeZoneCard cfg={cfg} />

      <AiProviderCard cfg={cfg} />

      <SetupCard
        title="Email account"
        intro="Used to send the daily digest and to read emailed orders (read-only). Gmail needs an app password."
        cfg={cfg}
        status={account ? <StatusLine tone="ok">Account: {account}</StatusLine> : <StatusLine tone="off">No account set.</StatusLine>}
        configured={!!account && cfg.fields.SMTP_PASS.set}
        fields={[
          { key: 'SMTP_USER', label: 'Email address', kind: 'email', placeholder: 'you@gmail.com' },
          { key: 'SMTP_PASS', label: 'App password', kind: 'secret', placeholder: 'xxxx xxxx xxxx xxxx', help: 'Google Account → Security → 2-Step Verification → App passwords. Not your normal password.' },
          { key: 'SMTP_HOST', label: 'Outgoing server (SMTP)', advanced: true, placeholder: 'smtp.gmail.com' },
          { key: 'SMTP_PORT', label: 'Outgoing port', advanced: true, placeholder: '587' },
          { key: 'IMAP_HOST', label: 'Incoming server (IMAP)', advanced: true, placeholder: 'imap.gmail.com' },
          { key: 'IMAP_PORT', label: 'Incoming port', advanced: true, placeholder: '993' },
        ]}
      />

      <SetupCard
        title="Daily digest"
        intro="An email at 7:00 AM listing upcoming deadlines."
        cfg={cfg}
        toggle={{ key: 'EMAIL_DIGEST_ENABLED', label: 'Send the daily digest' }}
        status={status.digest.state === 'on'
          ? <StatusLine tone="ok">Scheduled for 7:00 AM every day.</StatusLine>
          : status.digest.state === 'error'
            ? <StatusLine tone="error">{status.digest.message}</StatusLine>
            : <StatusLine tone="off">Off.</StatusLine>}
        configured={status.digest.state !== 'error'}
        fields={[
          { key: 'SMTP_TO', label: 'Send to', kind: 'email', placeholder: account || 'you@gmail.com', help: 'Defaults to the account address.' },
        ]}
      />

      <SetupCard
        title="Email import"
        intro="Email an order to your import address and its deadlines wait in the Inbox for review."
        cfg={cfg}
        toggle={{ key: 'EMAIL_IMPORT_ENABLED', label: 'Check for emailed orders' }}
        status={!status.emailImport.enabled
          ? <StatusLine tone="off">{cfg.fields.EMAIL_IMPORT_ENABLED.value === 'true' ? 'Needs an email account and an import address.' : 'Off.'}</StatusLine>
          : lastCheck && !lastCheck.ok
            ? <StatusLine tone="error">{lastCheck.error}</StatusLine>
            : <StatusLine tone="ok">Checking every 5 minutes{lastCheck ? `; last checked ${new Date(lastCheck.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.</StatusLine>}
        configured={cfg.fields.EMAIL_IMPORT_ENABLED.value === 'true' ? status.emailImport.enabled && !(lastCheck && !lastCheck.ok) : true}
        fields={[
          { key: 'EMAIL_IMPORT_ADDRESS', label: 'Import address', kind: 'email', placeholder: account ? account.replace('@', '+calendar@') : 'you+calendar@gmail.com', help: 'A plus-address of the account works: mail to it lands in the same inbox.' },
          { key: 'EMAIL_IMPORT_ALLOWED_SENDERS', label: 'Accept orders from', placeholder: account || 'you@gmail.com, you@firm.com', help: 'Comma-separated. Defaults to the account address. Mail from anyone else is ignored.' },
        ]}
      />

      <SetupCard
        title="Desktop wallpaper"
        intro="Draws your deadlines as the Windows desktop background, updated every 30 minutes and after each change."
        cfg={cfg}
        toggle={{ key: 'WALLPAPER_ENABLED', label: 'Show deadlines on the desktop wallpaper' }}
        status={status.wallpaper.running ? <StatusLine tone="ok">On.</StatusLine> : <StatusLine tone="off">Off.</StatusLine>}
        configured={status.wallpaper.running}
        fields={[]}
      />

      <UpdatesCard cfg={cfg} />
    </div>
  )
}

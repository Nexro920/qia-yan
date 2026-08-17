import Database from 'better-sqlite3'
import type { AiReplySettingsInput, GlobalShortcutSettings, NetworkProxySettings } from '../../../shared/contracts'
import type { AiSettingsRepository, GlobalShortcutSettingsRepository, NetworkProxySettingsRepository } from '../../domain/ports'

const defaultSettings: AiReplySettingsInput = {
  model: 'gpt-5.6-terra',
  reasoningEffort: 'low',
  defaultTone: 'daily_humorous',
  defaultGoal: 'reply',
  defaultIntimacy: 3,
  defaultLength: 'normal',
  defaultExclusions: [],
  customInstructions: ''
}

const defaultGlobalShortcutSettings: GlobalShortcutSettings = {
  enabled: true,
  accelerator: 'Ctrl+Alt+A'
}

const defaultNetworkProxySettings: NetworkProxySettings = {
  mode: 'manual',
  manualUrl: 'http://127.0.0.1:7890'
}

function normalizeSettings(value: unknown): AiReplySettingsInput {
  const saved = value && typeof value === 'object' ? value as Partial<AiReplySettingsInput> : {}
  const models = new Set(['gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.6-luna'])
  const efforts = new Set(['none', 'low', 'medium', 'high'])
  const tones = new Set(['daily_humorous', 'natural_reserved', 'warm', 'playful', 'proactive'])
  const goals = new Set(['reply', 'opener', 'continue', 'care', 'invite', 'ease_tension', 'polish'])
  const lengths = new Set(['short', 'normal', 'detailed'])
  return {
    model: models.has(saved.model ?? '') ? saved.model! : defaultSettings.model,
    reasoningEffort: efforts.has(saved.reasoningEffort ?? '') ? saved.reasoningEffort! : defaultSettings.reasoningEffort,
    defaultTone: tones.has(saved.defaultTone ?? '') ? saved.defaultTone! : defaultSettings.defaultTone,
    defaultGoal: goals.has(saved.defaultGoal ?? '') ? saved.defaultGoal! : defaultSettings.defaultGoal,
    defaultIntimacy: [1, 2, 3, 4, 5].includes(saved.defaultIntimacy ?? 0) ? saved.defaultIntimacy! : defaultSettings.defaultIntimacy,
    defaultLength: lengths.has(saved.defaultLength ?? '') ? saved.defaultLength! : defaultSettings.defaultLength,
    defaultExclusions: Array.isArray(saved.defaultExclusions) ? [...new Set(saved.defaultExclusions.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter((item) => item.length > 0 && item.length <= 80))].slice(0, 8) : [],
    customInstructions: typeof saved.customInstructions === 'string' ? saved.customInstructions.trim().slice(0, 1600) : ''
  }
}

function normalizeGlobalShortcutSettings(value: unknown): GlobalShortcutSettings {
  const saved = value && typeof value === 'object' ? value as Partial<GlobalShortcutSettings> : {}
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : defaultGlobalShortcutSettings.enabled,
    accelerator: typeof saved.accelerator === 'string' && saved.accelerator.trim()
      ? saved.accelerator.trim().slice(0, 80)
      : defaultGlobalShortcutSettings.accelerator
  }
}

function normalizeNetworkProxySettings(value: unknown): NetworkProxySettings {
  const saved = value && typeof value === 'object' ? value as Partial<NetworkProxySettings> : {}
  const modes = new Set(['manual', 'system', 'direct'])
  return {
    mode: modes.has(saved.mode ?? '') ? saved.mode! : defaultNetworkProxySettings.mode,
    manualUrl: typeof saved.manualUrl === 'string'
      ? saved.manualUrl.trim().slice(0, 200)
      : defaultNetworkProxySettings.manualUrl
  }
}

export class SqliteAiSettingsRepository implements AiSettingsRepository, GlobalShortcutSettingsRepository, NetworkProxySettingsRepository {
  private readonly db: Database.Database

  constructor(filePath: string) {
    this.db = new Database(filePath)
    this.db.pragma('journal_mode = WAL')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
  }

  async getReplySettings(): Promise<AiReplySettingsInput> {
    const row = this.db.prepare(`SELECT value FROM app_settings WHERE key = 'ai_reply_settings'`).get() as { value: string } | undefined
    if (!row) return { ...defaultSettings }

    try {
      return normalizeSettings(JSON.parse(row.value))
    } catch {
      return { ...defaultSettings }
    }
  }

  async saveReplySettings(input: AiReplySettingsInput): Promise<AiReplySettingsInput> {
    const value = JSON.stringify(input)
    this.db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES ('ai_reply_settings', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(value, new Date().toISOString())
    return input
  }

  async getGlobalShortcutSettings(): Promise<GlobalShortcutSettings> {
    const row = this.db.prepare(`SELECT value FROM app_settings WHERE key = 'global_shortcut_settings'`).get() as { value: string } | undefined
    if (!row) return { ...defaultGlobalShortcutSettings }

    try {
      return normalizeGlobalShortcutSettings(JSON.parse(row.value))
    } catch {
      return { ...defaultGlobalShortcutSettings }
    }
  }

  async saveGlobalShortcutSettings(input: GlobalShortcutSettings): Promise<GlobalShortcutSettings> {
    const value = JSON.stringify(input)
    this.db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES ('global_shortcut_settings', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(value, new Date().toISOString())
    return input
  }

  async getNetworkProxySettings(): Promise<NetworkProxySettings> {
    const row = this.db.prepare(`SELECT value FROM app_settings WHERE key = 'network_proxy_settings'`).get() as { value: string } | undefined
    if (!row) return { ...defaultNetworkProxySettings }

    try {
      return normalizeNetworkProxySettings(JSON.parse(row.value))
    } catch {
      return { ...defaultNetworkProxySettings }
    }
  }

  async saveNetworkProxySettings(input: NetworkProxySettings): Promise<NetworkProxySettings> {
    const value = JSON.stringify(input)
    this.db.prepare(`
      INSERT INTO app_settings (key, value, updated_at) VALUES ('network_proxy_settings', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(value, new Date().toISOString())
    return input
  }
}

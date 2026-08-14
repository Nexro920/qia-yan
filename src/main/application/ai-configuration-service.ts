import { z } from 'zod'
import type { AiConnectionStatus, AiReplySettings, AiReplySettingsInput, OpenAiModel } from '../../shared/contracts'
import type { AiSettingsRepository, OpenAiConnectivity, SecureCredentialStore } from '../domain/ports'

const settingsSchema = z.object({
  model: z.enum(['gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.6-luna']),
  reasoningEffort: z.enum(['none', 'low', 'medium', 'high']),
  defaultTone: z.enum(['daily_humorous', 'natural_reserved', 'warm', 'playful', 'proactive']),
  defaultGoal: z.enum(['reply', 'opener', 'continue', 'care', 'invite', 'ease_tension', 'polish']),
  defaultIntimacy: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  defaultLength: z.enum(['short', 'normal', 'detailed']),
  defaultExclusions: z.array(z.string().trim().min(1).max(80)).max(8),
  customInstructions: z.string().trim().max(1600)
})

export class AiConfigurationService {
  constructor(
    private readonly settings: AiSettingsRepository,
    private readonly credentials: SecureCredentialStore,
    private readonly connectivity: OpenAiConnectivity
  ) {}

  async get(): Promise<AiReplySettings> {
    const [settings, apiKey] = await Promise.all([this.settings.getReplySettings(), this.credentials.getOpenAiApiKey()])
    return { ...settings, apiKeyConfigured: Boolean(apiKey) }
  }

  async save(raw: AiReplySettingsInput): Promise<AiReplySettings> {
    if (!raw || typeof raw !== 'object') throw new Error('回复配置格式无效，请重新填写后保存。')
    const exclusions = Array.isArray(raw.defaultExclusions) ? raw.defaultExclusions : []
    const parsed = settingsSchema.safeParse({ ...raw, defaultExclusions: [...new Set(exclusions.map((item) => typeof item === 'string' ? item.trim() : '').filter(Boolean))] })
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? '回复配置格式无效，请重新填写后保存。')
    const settings = parsed.data
    await this.settings.saveReplySettings(settings)
    return { ...settings, apiKeyConfigured: Boolean(await this.credentials.getOpenAiApiKey()) }
  }

  async saveApiKey(rawApiKey: string): Promise<AiReplySettings> {
    await this.credentials.setOpenAiApiKey(this.parseApiKey(rawApiKey))
    return this.get()
  }

  async removeApiKey(): Promise<AiReplySettings> {
    await this.credentials.removeOpenAiApiKey()
    return this.get()
  }

  async testConnection(rawApiKey?: string, rawModel?: OpenAiModel): Promise<AiConnectionStatus> {
    const [settings, savedApiKey] = await Promise.all([this.settings.getReplySettings(), this.credentials.getOpenAiApiKey()])
    const apiKey = typeof rawApiKey === 'string' && rawApiKey.trim() ? this.parseApiKey(rawApiKey) : savedApiKey
    const parsedModel = rawModel ? z.enum(['gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.6-luna']).safeParse(rawModel) : undefined
    if (parsedModel && !parsedModel.success) throw new Error('所选模型无效，请重新选择后检测。')
    const model = parsedModel?.data ?? settings.model
    if (!apiKey) throw new Error('请先输入 API Key，或保存已输入的 Key 后再检测。')

    try {
      await this.connectivity.verifyApiKey(apiKey, model)
    } catch (cause) {
      throw new Error(this.connectionErrorMessage(cause))
    }

    return { model, message: `连接成功：${model} 可以用于生成回复。` }
  }

  private parseApiKey(rawApiKey: string): string {
    if (typeof rawApiKey !== 'string') throw new Error('API Key 格式不正确，请重新粘贴。')
    const apiKey = rawApiKey.trim()
    if (!apiKey.startsWith('sk-')) throw new Error('API Key 应以 “sk-” 开头，请检查输入。')
    return z.string().min(20, 'API Key 过短，请检查是否完整粘贴。').max(500, 'API Key 格式不正确。').parse(apiKey)
  }

  private connectionErrorMessage(cause: unknown): string {
    const status = typeof cause === 'object' && cause && 'status' in cause ? (cause as { status?: number }).status : undefined
    if (status === 401) return 'API Key 无效或已失效，请重新复制完整的 Key。'
    if (status === 403) return '此 API Key 没有使用该模型的权限，请更换模型或检查项目权限。'
    if (status === 404) return '所选模型不可用或当前 API Key 没有访问权限。请在设置中更换模型后重试。'
    if (status === 400) return 'OpenAI 拒绝了检测请求。请确认 API Key、所选模型和账户状态后重试。'
    if (status === 429) return '请求过于频繁或账户额度不足，请稍后重试并检查 OpenAI 账户额度。'
    if (typeof status === 'number' && status >= 500) return 'OpenAI 服务暂时不可用，请稍后重新检测。'
    if (cause instanceof Error && /network|fetch|timeout|ECONN/i.test(cause.message)) return '无法连接到 OpenAI，请检查网络后重试。'
    return '无法验证此 API Key。请检查网络、模型权限和密钥是否正确。'
  }
}

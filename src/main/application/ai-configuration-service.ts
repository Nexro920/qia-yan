import { z } from 'zod'
import type { AiConnectionStatus, AiReplySettings, AiReplySettingsInput, NetworkProxySettings, NetworkProxyStatus, OpenAiModel } from '../../shared/contracts'
import type { AiSettingsRepository, NetworkProxySettingsRepository, OpenAiConnectivity, SecureCredentialStore, SystemProxyResolver } from '../domain/ports'
import { resolveEffectiveProxy } from '../infrastructure/network/proxy-url-resolver'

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

const proxySettingsSchema = z.object({
  mode: z.enum(['manual', 'system', 'direct']),
  manualUrl: z.string().trim().max(200)
}).superRefine((value, context) => {
  if (value.mode !== 'manual') return
  const manualUrl = value.manualUrl.trim()
  if (!manualUrl) {
    context.addIssue({ code: 'custom', message: '手动代理模式下请填写代理地址。' })
    return
  }
  if (!/^(https?|socks5):\/\//i.test(manualUrl)) {
    context.addIssue({ code: 'custom', message: '代理地址需以 http://、https:// 或 socks5:// 开头。' })
  }
})

export class AiConfigurationService {
  constructor(
    private readonly settings: AiSettingsRepository,
    private readonly credentials: SecureCredentialStore,
    private readonly connectivity: OpenAiConnectivity,
    private readonly proxySettings: NetworkProxySettingsRepository,
    private readonly resolveSystemProxy: SystemProxyResolver
  ) {}

  async get(): Promise<AiReplySettings> {
    const [settings, apiKey] = await Promise.all([this.settings.getReplySettings(), this.credentials.getOpenAiApiKey()])
    return { ...settings, apiKeyConfigured: Boolean(apiKey) }
  }

  async getNetworkProxy(): Promise<NetworkProxyStatus> {
    return resolveEffectiveProxy(await this.proxySettings.getNetworkProxySettings(), this.resolveSystemProxy)
  }

  async saveNetworkProxy(raw: NetworkProxySettings): Promise<NetworkProxyStatus> {
    if (!raw || typeof raw !== 'object') throw new Error('网络代理配置格式无效，请重新填写后保存。')
    const parsed = proxySettingsSchema.safeParse({
      mode: raw.mode,
      manualUrl: typeof raw.manualUrl === 'string' ? raw.manualUrl.trim() : ''
    })
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? '网络代理配置格式无效，请重新填写后保存。')
    await this.proxySettings.saveNetworkProxySettings(parsed.data)
    return this.getNetworkProxy()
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
    const [settings, savedApiKey, proxyStatus] = await Promise.all([
      this.settings.getReplySettings(),
      this.credentials.getOpenAiApiKey(),
      this.getNetworkProxy()
    ])
    const apiKey = typeof rawApiKey === 'string' && rawApiKey.trim() ? this.parseApiKey(rawApiKey) : savedApiKey
    const parsedModel = rawModel ? z.enum(['gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.6-luna']).safeParse(rawModel) : undefined
    if (parsedModel && !parsedModel.success) throw new Error('所选模型无效，请重新选择后检测。')
    const model = parsedModel?.data ?? settings.model
    if (!apiKey) throw new Error('请先输入 API Key，或保存已输入的 Key 后再检测。')
    if (proxyStatus.mode === 'manual' && !proxyStatus.manualUrl.trim()) {
      throw new Error('手动代理模式下请填写并保存代理地址后再检测。')
    }
    if (proxyStatus.mode === 'system' && !proxyStatus.effectiveProxy) {
      throw new Error('未检测到系统代理。请改用手动代理，或在 Windows 系统设置中配置代理。')
    }

    try {
      await this.connectivity.verifyApiKey(apiKey, model)
    } catch (cause) {
      throw new Error(this.connectionErrorMessage(cause, Boolean(proxyStatus.effectiveProxy)))
    }

    const proxyHint = proxyStatus.effectiveProxy ? `（经代理 ${proxyStatus.effectiveProxy}）` : ''
    return { model, message: `连接成功${proxyHint}：${model} 可以用于生成回复。` }
  }

  private parseApiKey(rawApiKey: string): string {
    if (typeof rawApiKey !== 'string') throw new Error('API Key 格式不正确，请重新粘贴。')
    const apiKey = rawApiKey.trim()
    if (!apiKey.startsWith('sk-')) throw new Error('API Key 应以 “sk-” 开头，请检查输入。')
    return z.string().min(20, 'API Key 过短，请检查是否完整粘贴。').max(500, 'API Key 格式不正确。').parse(apiKey)
  }

  private connectionErrorMessage(cause: unknown, usingProxy: boolean): string {
    const status = typeof cause === 'object' && cause && 'status' in cause ? (cause as { status?: number }).status : undefined
    if (status === 401) return 'API Key 无效或已失效，请重新复制完整的 Key。'
    if (status === 403) return '此 API Key 没有使用该模型的权限，请更换模型或检查项目权限。'
    if (status === 404) return '所选模型不可用或当前 API Key 没有访问权限。请在设置中更换模型后重试。'
    if (status === 400) return 'OpenAI 拒绝了检测请求。请确认 API Key、所选模型和账户状态后重试。'
    if (status === 429) return '请求过于频繁或账户额度不足，请稍后重试并检查 OpenAI 账户额度。'
    if (typeof status === 'number' && status >= 500) return 'OpenAI 服务暂时不可用，请稍后重新检测。'
    if (cause instanceof Error && /network|fetch|timeout|ECONN|UND_ERR/i.test(cause.message)) {
      return usingProxy
        ? '无法通过当前代理连接 OpenAI。请确认代理软件已启动、端口正确，或更换代理模式后重试。'
        : '无法连接到 OpenAI。若在中国大陆，请在设置中配置网络代理后再检测。'
    }
    return '无法验证此 API Key。请检查网络、模型权限和密钥是否正确。'
  }
}

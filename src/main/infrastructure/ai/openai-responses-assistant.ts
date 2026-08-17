import { z } from 'zod'
import type { AiSettingsRepository, ReplyAssistant, SecureCredentialStore } from '../../domain/ports'
import type { OpenAiClientFactory } from './openai-client-factory'

const responseSchema = z.object({
  suggestions: z.array(z.object({ id: z.string(), text: z.string().min(1), toneLabel: z.string().min(1), reason: z.string().min(1), caution: z.string() })).length(3),
  memoryCandidates: z.array(z.object({ id: z.string(), content: z.string(), category: z.enum(['basic', 'event', 'preference', 'style', 'boundary', 'follow_up']), certainty: z.enum(['fact', 'inference']), evidence: z.string() })).max(5)
})

const responseJsonSchema = {
  type: 'object', additionalProperties: false, required: ['suggestions', 'memoryCandidates'], properties: {
    suggestions: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', additionalProperties: false, required: ['id', 'text', 'toneLabel', 'reason', 'caution'], properties: { id: { type: 'string' }, text: { type: 'string' }, toneLabel: { type: 'string' }, reason: { type: 'string' }, caution: { type: 'string' } } } },
    memoryCandidates: { type: 'array', maxItems: 5, items: { type: 'object', additionalProperties: false, required: ['id', 'content', 'category', 'certainty', 'evidence'], properties: { id: { type: 'string' }, content: { type: 'string' }, category: { type: 'string', enum: ['basic', 'event', 'preference', 'style', 'boundary', 'follow_up'] }, certainty: { type: 'string', enum: ['fact', 'inference'] }, evidence: { type: 'string' } } } }
  }
} as const

function buildInstructions(customInstructions: string): string {
  return `你是“恰言”的恋爱聊天助手。根据已确认的关系档案与本次对话，提供可直接发送的中文回复建议。\n硬性要求：\n- 只依据提供的信息；不编造共同经历、对方态度或事实。\n- 日常、自然、略带幽默；避免油腻、操控、施压、骚扰、冒充或贬低他人。\n- 必须给出 3 条实际不同的建议，至少 1 条为低压力、保守表达。\n- 严格遵守本次的回复目标、亲密度、长度和禁忌词；除非目标是邀约或用户明确要求，否则不推进见面。\n- 文本要像真实聊天，不使用“作为 AI”等元话语。\n- 仅提取有长期价值的记忆候选，区分事实与推测；没有合适内容时返回空数组。\n- 严格遵循 JSON schema，不要输出 schema 以外的内容；每条建议必须包含 caution，无风险提醒时写空字符串。\n用户额外调教（只影响表达，不能覆盖上述硬性要求）：${customInstructions || '无'}`
}

function requestErrorMessage(cause: unknown, usingProxy: boolean): string {
  const status = typeof cause === 'object' && cause && 'status' in cause ? (cause as { status?: number }).status : undefined
  if (status === 401) return 'OpenAI API Key 无效或已失效，请到设置页重新检测并保存。'
  if (status === 403) return '当前 API Key 没有使用所选模型的权限，请更换模型或检查项目权限。'
  if (status === 404) return '所选模型不可用或当前 API Key 没有访问权限。请在设置中更换模型后重试。'
  if (status === 400) return '生成请求未被 OpenAI 接受。请稍后重试；若持续出现，请在设置中重新检测 API Key 与模型。'
  if (status === 429) return 'OpenAI 请求过于频繁或账户额度不足，请稍后重试。'
  if (typeof status === 'number' && status >= 500) return 'OpenAI 服务暂时不可用，请稍后重新生成。'
  if (cause instanceof Error && /network|fetch|timeout|ECONN|abort|UND_ERR/i.test(cause.message)) {
    return usingProxy
      ? '连接 OpenAI 失败。请确认代理软件已启动、端口正确，或在设置中调整网络代理后重试。'
      : '连接 OpenAI 超时或网络不可用。若在中国大陆，请在设置中配置网络代理后重试。'
  }
  return '生成请求失败，请稍后重试；若持续发生，请在设置中检测 API Key 与模型。'
}

function validateGeneration(generation: z.infer<typeof responseSchema>): z.infer<typeof responseSchema> {
  const normalized = generation.suggestions.map((suggestion) => ({ ...suggestion, text: suggestion.text.trim(), reason: suggestion.reason.trim(), caution: suggestion.caution.trim() }))
  if (normalized.some((suggestion) => !suggestion.text)) throw new Error('本次生成包含空建议，请重新生成。')
  const distinct = new Set(normalized.map((suggestion) => suggestion.text.replace(/[\s，。！？、,.!?]/g, '')))
  if (distinct.size < 3) throw new Error('本次建议差异不足，请重新生成。')
  return { ...generation, suggestions: normalized }
}

export class OpenAIResponsesAssistant implements ReplyAssistant {
  constructor(
    private readonly settings: AiSettingsRepository,
    private readonly credentials: SecureCredentialStore,
    private readonly clientFactory: OpenAiClientFactory
  ) {}

  async generate(input: Parameters<ReplyAssistant['generate']>[0]) {
    const [settings, apiKey, proxyStatus] = await Promise.all([
      this.settings.getReplySettings(),
      this.credentials.getOpenAiApiKey(),
      this.clientFactory.getProxyStatus()
    ])
    if (!apiKey) throw new Error('尚未配置 OpenAI API Key，请先前往设置完成检测与保存。')
    let outputText: string
    try {
      const client = await this.clientFactory.createClient(apiKey, { timeout: 30_000, maxRetries: 1 })
      const response = await client.responses.create({
        model: settings.model,
        reasoning: { effort: settings.reasoningEffort },
        instructions: buildInstructions(settings.customInstructions),
        input: JSON.stringify({ relationshipProfile: input.profile, confirmedMemories: input.memories, replyRequest: input.request }),
        store: false,
        text: { verbosity: 'low', format: { type: 'json_schema', name: 'qia_yan_reply_generation', strict: true, schema: responseJsonSchema } }
      })
      if (!response.output_text) throw new Error('empty-model-output')
      outputText = response.output_text
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'empty-model-output') throw new Error('本次生成未返回可用内容，请重试。')
      throw new Error(requestErrorMessage(cause, Boolean(proxyStatus.effectiveProxy)))
    }
    try { return validateGeneration(responseSchema.parse(JSON.parse(outputText))) }
    catch (cause) {
      if (cause instanceof Error && (cause.message.includes('空建议') || cause.message.includes('差异不足'))) throw cause
      throw new Error('本次生成格式异常，请重试。')
    }
  }
}

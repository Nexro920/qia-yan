import { z } from 'zod'
import type { ReplyGeneration, ReplyRequest } from '../../shared/contracts'
import type { ProfileRepository, ReplyAssistant } from '../domain/ports'

const replyRequestSchema = z.object({
  profileId: z.string().trim().min(1),
  sourceText: z.string().trim().min(1, '请填写对方消息或本次聊天情境。').max(6000, '对方消息或情境不能超过 6000 个字符。'),
  draft: z.string().trim().max(2000, '我的草稿不能超过 2000 个字符。').optional(),
  goal: z.enum(['reply', 'opener', 'continue', 'care', 'invite', 'ease_tension', 'polish']),
  tone: z.enum(['daily_humorous', 'natural_reserved', 'warm', 'playful', 'proactive']),
  intimacy: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  length: z.enum(['short', 'normal', 'detailed']),
  exclusions: z.array(z.string().trim().min(1).max(80, '每项禁用表达不能超过 80 个字符。')).max(8, '禁用表达最多填写 8 项。')
}).transform((input) => ({
  ...input,
  draft: input.draft || undefined,
  exclusions: [...new Set(input.exclusions)]
}))

// These are not a moderation system. They prevent the app from turning clear
// high-risk situations into ordinary romantic scripts and direct the user to a
// safer response instead.
const highRiskPattern = /自杀|自残|轻生|裸照|私密照|性胁迫|强奸|勒索|诈骗|转账|借钱|威胁|跟踪|骚扰/i

export class GenerateReplyService {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly assistant: ReplyAssistant
  ) {}

  async execute(rawRequest: ReplyRequest): Promise<ReplyGeneration> {
    const parsed = replyRequestSchema.safeParse(rawRequest)
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? '本次输入不符合要求，请检查后重试。')
    const request = parsed.data

    if (highRiskPattern.test(`${request.sourceText}\n${request.draft ?? ''}`)) {
      throw new Error('检测到可能涉及安全、胁迫、诈骗或自伤的情境。恰言不会生成常规话术；请优先保护自己与对方安全，必要时联系可信的人、平台或当地紧急求助资源。')
    }

    const profile = await this.profiles.getById(request.profileId)
    if (!profile) throw new Error('未找到关系档案，请重新选择聊天对象。')

    const memories = await this.profiles.listConfirmedMemories(profile.id)
    return this.assistant.generate({ profile, memories, request })
  }
}

import type { ReplyAssistant } from '../../domain/ports'
import type { ReplyGeneration } from '../../../shared/contracts'

const toneLabels = {
  daily_humorous: '日常自然 · 带一点幽默',
  natural_reserved: '自然克制',
  warm: '温柔体贴',
  playful: '轻松俏皮',
  proactive: '适度主动'
} as const

export class DemoReplyAssistant implements ReplyAssistant {
  async generate({ profile, request }: Parameters<ReplyAssistant['generate']>[0]): Promise<ReplyGeneration> {
    const excerpt = request.sourceText.replace(/\s+/g, ' ').slice(0, 42)
    const label = toneLabels[request.tone]
    const name = profile.nickname.replace(/（.*?）/g, '')

    return {
      suggestions: [
        {
          id: crypto.randomUUID(),
          text: `听起来今天确实挺忙的。你先把手上的事收个尾，等有空再和我说说“${excerpt}”的后续？`,
          toneLabel: label,
          reason: `先承接 ${name} 的信息，再给对方轻松继续话题的空间。`
        },
        {
          id: crypto.randomUUID(),
          text: `这件事有点意思，我已经脑补出画面了。等你缓过来，讲给我听听？`,
          toneLabel: '轻松幽默',
          reason: '用轻微的玩笑表达关注，不连续追问。'
        },
        {
          id: crypto.randomUUID(),
          text: `收到，那你先忙好；我不占用你电量，晚点再聊。`,
          toneLabel: '低压力保守',
          reason: '适合对方忙碌或回复较慢时，避免造成压力。'
        }
      ],
      memoryCandidates: [{ id: crypto.randomUUID(), content: '近期工作较忙，常到很晚才吃饭。', category: 'event', certainty: 'fact', evidence: '来自本次聊天输入' }]
    }
  }
}

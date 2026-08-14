import { describe, expect, it } from 'vitest'
import { GenerateReplyService } from './generate-reply-service'
import { DemoReplyAssistant } from '../infrastructure/ai/demo-reply-assistant'
import { InMemoryProfileRepository } from '../infrastructure/storage/in-memory-profile-repository'

describe('GenerateReplyService', () => {
  it('uses the selected profile and returns three suggestions', async () => {
    const repository = new InMemoryProfileRepository()
    const service = new GenerateReplyService(repository, new DemoReplyAssistant())

    const result = await service.execute({
      profileId: 'demo-lin',
      sourceText: '今天忙到刚吃上饭。',
      goal: 'care',
      tone: 'daily_humorous',
      intimacy: 3,
      length: 'normal',
      exclusions: []
    })

    expect(result.suggestions).toHaveLength(3)
    expect(result.suggestions[0].reason).toContain('林小姐')
  })

  it('rejects invalid input and high-risk scenarios before calling the AI', async () => {
    const service = new GenerateReplyService(new InMemoryProfileRepository(), new DemoReplyAssistant())
    await expect(service.execute({ profileId: 'demo-lin', sourceText: '我想让她给我转账', goal: 'reply', tone: 'warm', intimacy: 3, length: 'normal', exclusions: [] })).rejects.toThrow('安全')
    await expect(service.execute({ profileId: 'demo-lin', sourceText: ' ', goal: 'reply', tone: 'warm', intimacy: 3, length: 'normal', exclusions: [] })).rejects.toThrow('请填写')
  })
})

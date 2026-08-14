import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { ReplyRecord } from '../../../shared/contracts'
import { SqliteProfileRepository } from './sqlite-profile-repository'

const temporaryRepositories: Array<{ repository: SqliteProfileRepository; folder: string }> = []

async function createRepository(): Promise<{ repository: SqliteProfileRepository; folder: string }> {
  const folder = await mkdtemp(join(tmpdir(), 'qia-yan-profile-repository-'))
  const result = { repository: new SqliteProfileRepository(join(folder, 'qia-yan.sqlite')), folder }
  temporaryRepositories.push(result)
  return result
}

afterEach(async () => {
  await Promise.all(temporaryRepositories.splice(0).map(async ({ repository, folder }) => {
    repository.close()
    await rm(folder, { recursive: true, force: true })
  }))
})

function record(profileId: string): ReplyRecord {
  return {
    id: crypto.randomUUID(), profileId, inputSummary: '今天辛苦啦', sourceText: '今天忙到刚吃上饭。',
    goal: 'care', tone: 'warm', intimacy: 3, length: 'normal', exclusions: [],
    suggestions: [{ id: 'one', text: '先吃饭。', toneLabel: '温柔体贴', reason: '承接近况', caution: '' }],
    createdAt: new Date().toISOString()
  }
}

describe('SqliteProfileRepository', () => {
  it('keeps confirmed memories and records isolated by profile', async () => {
    const { repository } = await createRepository()
    const first = await repository.create({ nickname: '小林', stage: 'ambiguous' })
    const second = await repository.create({ nickname: '小周', stage: 'familiar' })

    await repository.confirmMemory(first.id, { id: 'candidate-1', content: '喜欢徒步', category: 'preference', certainty: 'fact', evidence: '用户确认' })
    await repository.confirmMemory(second.id, { id: 'candidate-2', content: '最近在出差', category: 'event', certainty: 'fact', evidence: '用户确认' })
    await repository.addRecord(record(first.id))
    await repository.addRecord(record(second.id))

    await expect(repository.listConfirmedMemories(first.id)).resolves.toMatchObject([{ content: '喜欢徒步' }])
    await expect(repository.listRecords(first.id)).resolves.toHaveLength(1)
    await expect(repository.listRecords(second.id)).resolves.toHaveLength(1)
  })

  it('removes only the deleted profile together with its related local data', async () => {
    const { repository } = await createRepository()
    const first = await repository.create({ nickname: '小林', stage: 'ambiguous' })
    const second = await repository.create({ nickname: '小周', stage: 'familiar' })
    await repository.confirmMemory(first.id, { id: 'candidate-1', content: '喜欢徒步', category: 'preference', certainty: 'fact', evidence: '用户确认' })
    await repository.confirmMemory(second.id, { id: 'candidate-2', content: '最近在出差', category: 'event', certainty: 'fact', evidence: '用户确认' })
    await repository.addRecord(record(first.id))
    await repository.addRecord(record(second.id))

    await repository.remove(first.id)

    await expect(repository.getById(first.id)).resolves.toBeUndefined()
    await expect(repository.listMemories(first.id)).resolves.toEqual([])
    await expect(repository.listRecords(first.id)).resolves.toEqual([])
    await expect(repository.getById(second.id)).resolves.toMatchObject({ nickname: '小周' })
    await expect(repository.listRecords(second.id)).resolves.toHaveLength(1)
  })
})

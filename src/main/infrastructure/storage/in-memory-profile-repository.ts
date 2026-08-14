import type { ProfileRepository } from '../../domain/ports'
import type { ReplyRecord, RelationshipMemory, RelationshipProfile } from '../../../shared/contracts'

const now = () => new Date().toISOString()

export class InMemoryProfileRepository implements ProfileRepository {
  private readonly records: ReplyRecord[] = []
  private readonly profiles: RelationshipProfile[] = [
    {
      id: 'demo-lin',
      nickname: '林小姐（示例）',
      stage: 'ambiguous',
      goals: '自然了解彼此，合适时推进线下见面',
      notes: '喜欢轻松、真诚的聊天节奏。',
      createdAt: now(),
      updatedAt: now()
    }
  ]

  private readonly memories: RelationshipMemory[] = [
    {
      id: 'memory-demo-1',
      profileId: 'demo-lin',
      category: 'preference',
      content: '喜欢周末徒步和手冲咖啡。',
      certainty: 'fact',
      status: 'confirmed',
      evidence: '用户已确认',
      updatedAt: now()
    }
  ]

  async list(): Promise<RelationshipProfile[]> {
    return [...this.profiles].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async getById(id: string): Promise<RelationshipProfile | undefined> {
    return this.profiles.find((profile) => profile.id === id)
  }

  async create(input: Pick<RelationshipProfile, 'nickname' | 'stage'>): Promise<RelationshipProfile> {
    const profile: RelationshipProfile = {
      id: crypto.randomUUID(),
      nickname: input.nickname.trim(),
      stage: input.stage,
      createdAt: now(),
      updatedAt: now()
    }
    this.profiles.push(profile)
    return profile
  }
  async update(id: string, input: Pick<RelationshipProfile, 'nickname' | 'stage' | 'goals' | 'notes'>): Promise<RelationshipProfile> {
    const profile = this.profiles.find((item) => item.id === id)
    if (!profile) throw new Error('未找到要更新的关系档案。')
    profile.nickname = input.nickname.trim(); profile.stage = input.stage; profile.goals = input.goals; profile.notes = input.notes; profile.updatedAt = now()
    return profile
  }
  async remove(id: string): Promise<void> {
    const index = this.profiles.findIndex((item) => item.id === id)
    if (index < 0) throw new Error('未找到要删除的关系档案。')
    this.profiles.splice(index, 1)
  }

  async listConfirmedMemories(profileId: string): Promise<RelationshipMemory[]> {
    return this.memories.filter((memory) => memory.profileId === profileId && memory.status === 'confirmed')
  }
  async listMemories(profileId: string): Promise<RelationshipMemory[]> { return this.memories.filter((memory) => memory.profileId === profileId) }
  async confirmMemory(profileId: string, candidate: import('../../../shared/contracts').MemoryCandidate): Promise<RelationshipMemory> {
    const memory: RelationshipMemory = { id: crypto.randomUUID(), profileId, category: candidate.category, content: candidate.content, certainty: candidate.certainty, status: 'confirmed', evidence: candidate.evidence, updatedAt: now() }
    this.memories.push(memory); return memory
  }
  async updateMemory(id: string, input: Pick<RelationshipMemory, 'category' | 'content' | 'certainty' | 'status' | 'evidence'>): Promise<RelationshipMemory> {
    const memory = this.memories.find((item) => item.id === id)
    if (!memory) throw new Error('Memory not found.')
    Object.assign(memory, { ...input, content: input.content.trim(), updatedAt: now() })
    return memory
  }
  async removeMemory(id: string): Promise<void> {
    const index = this.memories.findIndex((item) => item.id === id)
    if (index < 0) throw new Error('Memory not found.')
    this.memories.splice(index, 1)
  }
  async addRecord(record: ReplyRecord): Promise<void> { this.records.unshift(record) }
  async listRecords(profileId?: string): Promise<ReplyRecord[]> { return profileId ? this.records.filter((record) => record.profileId === profileId) : [...this.records] }
}

import Database from 'better-sqlite3'
import type { ProfileRepository } from '../../domain/ports'
import type { ReplyRecord, RelationshipMemory, RelationshipProfile } from '../../../shared/contracts'

const iso = () => new Date().toISOString()
const stages = new Set(['initial', 'familiar', 'ambiguous', 'dating'])
const memoryCategories = new Set(['basic', 'event', 'preference', 'style', 'boundary', 'follow_up'])
const certaintyValues = new Set(['fact', 'inference'])
const memoryStatusValues = new Set(['confirmed', 'pending'])

export class SqliteProfileRepository implements ProfileRepository {
  private readonly db: Database.Database

  constructor(filePath: string) {
    this.db = new Database(filePath)
    this.db.pragma('journal_mode = WAL')
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS relationship_profiles (
        id TEXT PRIMARY KEY, nickname TEXT NOT NULL, stage TEXT NOT NULL,
        goals TEXT, notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS profile_memories (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, category TEXT NOT NULL,
        content TEXT NOT NULL, certainty TEXT NOT NULL, status TEXT NOT NULL,
        evidence TEXT, updated_at TEXT NOT NULL,
        FOREIGN KEY(profile_id) REFERENCES relationship_profiles(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS generation_records (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, input_summary TEXT NOT NULL,
        source_text TEXT, draft TEXT, goal TEXT NOT NULL, tone TEXT NOT NULL,
        intimacy INTEGER, reply_length TEXT, exclusions TEXT, suggestions TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY(profile_id) REFERENCES relationship_profiles(id) ON DELETE CASCADE
      );
    `)
    this.ensureColumn('generation_records', 'source_text', 'TEXT')
    this.ensureColumn('generation_records', 'draft', 'TEXT')
    this.ensureColumn('generation_records', 'intimacy', 'INTEGER')
    this.ensureColumn('generation_records', 'reply_length', 'TEXT')
    this.ensureColumn('generation_records', 'exclusions', 'TEXT')
    this.db.prepare("DELETE FROM generation_records WHERE julianday(created_at) < julianday('now', '-90 days')").run()
  }

  close(): void {
    this.db.close()
  }

  async list(): Promise<RelationshipProfile[]> {
    return this.db.prepare('SELECT id, nickname, stage, goals, notes, created_at AS createdAt, updated_at AS updatedAt FROM relationship_profiles ORDER BY updated_at DESC').all() as RelationshipProfile[]
  }
  async getById(id: string): Promise<RelationshipProfile | undefined> {
    return this.db.prepare('SELECT id, nickname, stage, goals, notes, created_at AS createdAt, updated_at AS updatedAt FROM relationship_profiles WHERE id = ?').get(id) as RelationshipProfile | undefined
  }
  async create(input: Pick<RelationshipProfile, 'nickname' | 'stage'>): Promise<RelationshipProfile> {
    const createdAt = iso()
    const nickname = input.nickname.trim()
    if (!nickname) throw new Error('档案昵称不能为空。')
    if (nickname.length > 80) throw new Error('档案昵称不能超过 80 个字符。')
    if (!stages.has(input.stage)) throw new Error('关系阶段无效，请重新选择。')
    const profile: RelationshipProfile = { id: crypto.randomUUID(), nickname, stage: input.stage, createdAt, updatedAt: createdAt }
    this.db.prepare('INSERT INTO relationship_profiles (id,nickname,stage,created_at,updated_at) VALUES (@id,@nickname,@stage,@createdAt,@updatedAt)').run(profile)
    return profile
  }
  async update(id: string, input: Pick<RelationshipProfile, 'nickname' | 'stage' | 'goals' | 'notes'>): Promise<RelationshipProfile> {
    const nickname = input.nickname.trim()
    if (!nickname) throw new Error('档案昵称不能为空。')
    if (nickname.length > 80) throw new Error('档案昵称不能超过 80 个字符。')
    if (!stages.has(input.stage)) throw new Error('关系阶段无效，请重新选择。')
    if ((input.goals?.length ?? 0) > 1200) throw new Error('当前目标不能超过 1200 个字符。')
    if ((input.notes?.length ?? 0) > 3000) throw new Error('备注不能超过 3000 个字符。')
    const changed = this.db.prepare('UPDATE relationship_profiles SET nickname = ?, stage = ?, goals = ?, notes = ?, updated_at = ? WHERE id = ?').run(nickname, input.stage, input.goals?.trim() || null, input.notes?.trim() || null, iso(), id)
    if (changed.changes === 0) throw new Error('未找到要更新的关系档案。')
    return (await this.getById(id))!
  }
  async remove(id: string): Promise<void> {
    const remove = this.db.transaction(() => {
      this.db.prepare('DELETE FROM generation_records WHERE profile_id = ?').run(id)
      this.db.prepare('DELETE FROM profile_memories WHERE profile_id = ?').run(id)
      return this.db.prepare('DELETE FROM relationship_profiles WHERE id = ?').run(id)
    })
    const changed = remove()
    if (changed.changes === 0) throw new Error('未找到要删除的关系档案。')
  }
  async listConfirmedMemories(profileId: string): Promise<RelationshipMemory[]> {
    return this.db.prepare("SELECT id, profile_id AS profileId, category, content, certainty, status, evidence, updated_at AS updatedAt FROM profile_memories WHERE profile_id = ? AND status = 'confirmed' ORDER BY updated_at DESC").all(profileId) as RelationshipMemory[]
  }
  async listMemories(profileId: string): Promise<RelationshipMemory[]> {
    return this.db.prepare('SELECT id, profile_id AS profileId, category, content, certainty, status, evidence, updated_at AS updatedAt FROM profile_memories WHERE profile_id = ? ORDER BY updated_at DESC').all(profileId) as RelationshipMemory[]
  }
  async confirmMemory(profileId: string, candidate: import('../../../shared/contracts').MemoryCandidate): Promise<RelationshipMemory> {
    const memory: RelationshipMemory = { id: crypto.randomUUID(), profileId, category: candidate.category, content: candidate.content.trim(), certainty: candidate.certainty, status: 'confirmed', evidence: candidate.evidence.trim(), updatedAt: iso() }
    this.validateMemory(memory)
    if (!await this.getById(profileId)) throw new Error('未找到关系档案，无法保存记忆。')
    this.db.prepare('INSERT INTO profile_memories (id,profile_id,category,content,certainty,status,evidence,updated_at) VALUES (@id,@profileId,@category,@content,@certainty,@status,@evidence,@updatedAt)').run(memory)
    return memory
  }
  async updateMemory(id: string, input: Pick<RelationshipMemory, 'category' | 'content' | 'certainty' | 'status' | 'evidence'>): Promise<RelationshipMemory> {
    const content = input.content.trim()
    this.validateMemory({ id, profileId: '', ...input, content, updatedAt: iso() })
    const changed = this.db.prepare('UPDATE profile_memories SET category = ?, content = ?, certainty = ?, status = ?, evidence = ?, updated_at = ? WHERE id = ?').run(input.category, content, input.certainty, input.status, input.evidence?.trim() || null, iso(), id)
    if (changed.changes === 0) throw new Error('未找到要更新的记忆。')
    return this.db.prepare('SELECT id, profile_id AS profileId, category, content, certainty, status, evidence, updated_at AS updatedAt FROM profile_memories WHERE id = ?').get(id) as RelationshipMemory
  }
  async removeMemory(id: string): Promise<void> {
    const changed = this.db.prepare('DELETE FROM profile_memories WHERE id = ?').run(id)
    if (changed.changes === 0) throw new Error('未找到要删除的记忆。')
  }
  async addRecord(record: ReplyRecord): Promise<void> {
    this.db.prepare('INSERT INTO generation_records (id,profile_id,input_summary,source_text,draft,goal,tone,intimacy,reply_length,exclusions,suggestions,created_at) VALUES (@id,@profileId,@inputSummary,@sourceText,@draft,@goal,@tone,@intimacy,@length,@exclusions,@suggestions,@createdAt)').run({
      ...record,
      draft: record.draft ?? null,
      exclusions: JSON.stringify(record.exclusions),
      suggestions: JSON.stringify(record.suggestions)
    })
  }
  async listRecords(profileId?: string): Promise<ReplyRecord[]> {
    const rows = profileId
      ? this.db.prepare('SELECT * FROM generation_records WHERE profile_id = ? ORDER BY created_at DESC').all(profileId)
      : this.db.prepare('SELECT * FROM generation_records ORDER BY created_at DESC').all()
    return (rows as Array<Record<string, unknown>>).flatMap((row) => {
      try {
        const suggestions = JSON.parse(row.suggestions as string)
        if (!Array.isArray(suggestions)) return []
        return [{
          id: row.id as string, profileId: row.profile_id as string, inputSummary: row.input_summary as string,
          sourceText: (row.source_text as string | null) || (row.input_summary as string), draft: (row.draft as string | null) || undefined,
          goal: row.goal as ReplyRecord['goal'], tone: row.tone as ReplyRecord['tone'],
          intimacy: (row.intimacy as ReplyRecord['intimacy'] | null) || 3,
          length: (row.reply_length as ReplyRecord['length'] | null) || 'normal',
          exclusions: this.parseArray(row.exclusions), suggestions, createdAt: row.created_at as string
        }]
      } catch { return [] }
    })
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const columns = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
    if (!columns.some((item) => item.name === column)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
  private parseArray(value: unknown): string[] {
    try {
      const parsed = typeof value === 'string' ? JSON.parse(value) : []
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    } catch { return [] }
  }
  private validateMemory(memory: RelationshipMemory): void {
    if (!memory.content) throw new Error('记忆内容不能为空。')
    if (memory.content.length > 600) throw new Error('记忆内容不能超过 600 个字符。')
    if ((memory.evidence?.length ?? 0) > 600) throw new Error('记忆依据不能超过 600 个字符。')
    if (!memoryCategories.has(memory.category)) throw new Error('记忆分类无效，请重新选择。')
    if (!certaintyValues.has(memory.certainty)) throw new Error('记忆可信状态无效，请重新选择。')
    if (!memoryStatusValues.has(memory.status)) throw new Error('记忆保存状态无效，请重新选择。')
  }
}

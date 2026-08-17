import type { AiReplySettingsInput, GlobalShortcutSettings, LocalOcrResult, NetworkProxySettings, NetworkProxyStatus, OpenAiModel, ReplyGeneration, ReplyRecord, ReplyRequest, RelationshipMemory, RelationshipProfile } from '../../shared/contracts'

export interface ProfileRepository {
  list(): Promise<RelationshipProfile[]>
  getById(id: string): Promise<RelationshipProfile | undefined>
  create(input: Pick<RelationshipProfile, 'nickname' | 'stage'>): Promise<RelationshipProfile>
  update(id: string, input: Pick<RelationshipProfile, 'nickname' | 'stage' | 'goals' | 'notes'>): Promise<RelationshipProfile>
  remove(id: string): Promise<void>
  listConfirmedMemories(profileId: string): Promise<RelationshipMemory[]>
  listMemories(profileId: string): Promise<RelationshipMemory[]>
  confirmMemory(profileId: string, candidate: import('../../shared/contracts').MemoryCandidate): Promise<RelationshipMemory>
  updateMemory(id: string, input: Pick<RelationshipMemory, 'category' | 'content' | 'certainty' | 'status' | 'evidence'>): Promise<RelationshipMemory>
  removeMemory(id: string): Promise<void>
  addRecord(record: ReplyRecord): Promise<void>
  listRecords(profileId?: string): Promise<ReplyRecord[]>
}

export interface ReplyAssistant {
  generate(input: {
    profile: RelationshipProfile
    memories: RelationshipMemory[]
    request: ReplyRequest
  }): Promise<ReplyGeneration>
}

export interface AiSettingsRepository {
  getReplySettings(): Promise<AiReplySettingsInput>
  saveReplySettings(input: AiReplySettingsInput): Promise<AiReplySettingsInput>
}

export interface GlobalShortcutSettingsRepository {
  getGlobalShortcutSettings(): Promise<GlobalShortcutSettings>
  saveGlobalShortcutSettings(input: GlobalShortcutSettings): Promise<GlobalShortcutSettings>
}

export interface NetworkProxySettingsRepository {
  getNetworkProxySettings(): Promise<NetworkProxySettings>
  saveNetworkProxySettings(input: NetworkProxySettings): Promise<NetworkProxySettings>
}

export type SystemProxyResolver = (targetUrl: string) => Promise<string>

export interface SecureCredentialStore {
  getOpenAiApiKey(): Promise<string | null>
  setOpenAiApiKey(apiKey: string): Promise<void>
  removeOpenAiApiKey(): Promise<void>
}

export interface OpenAiConnectivity {
  verifyApiKey(apiKey: string, model: OpenAiModel): Promise<void>
}

export interface LocalScreenshotOcr {
  recognize(imagePath: string): Promise<LocalOcrResult>
}

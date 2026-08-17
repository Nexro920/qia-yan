export const relationshipStages = ['initial', 'familiar', 'ambiguous', 'dating'] as const
export type RelationshipStage = (typeof relationshipStages)[number]

export const replyGoals = [
  'reply',
  'opener',
  'continue',
  'care',
  'invite',
  'ease_tension',
  'polish'
] as const
export type ReplyGoal = (typeof replyGoals)[number]

export const tones = ['daily_humorous', 'natural_reserved', 'warm', 'playful', 'proactive'] as const
export type Tone = (typeof tones)[number]

export const openAiModels = ['gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.6-luna'] as const
export type OpenAiModel = (typeof openAiModels)[number]

export const reasoningEfforts = ['none', 'low', 'medium', 'high'] as const
export type ReasoningEffort = (typeof reasoningEfforts)[number]

export interface AiReplySettings {
  model: OpenAiModel
  reasoningEffort: ReasoningEffort
  defaultTone: Tone
  defaultGoal: ReplyGoal
  defaultIntimacy: 1 | 2 | 3 | 4 | 5
  defaultLength: 'short' | 'normal' | 'detailed'
  defaultExclusions: string[]
  customInstructions: string
  apiKeyConfigured: boolean
}

export type AiReplySettingsInput = Omit<AiReplySettings, 'apiKeyConfigured'>

export interface AiConnectionStatus {
  model: OpenAiModel
  message: string
}

export interface LocalStorageInfo {
  databasePath: string
  credentialLocation: string
  recordRetentionDays: number
}

export interface LocalOcrResult {
  text: string
  language: string
  truncated: boolean
}

export interface GlobalShortcutSettings {
  enabled: boolean
  accelerator: string
}

export interface GlobalShortcutStatus extends GlobalShortcutSettings {
  registered: boolean
  error?: string
}

export type NetworkProxyMode = 'manual' | 'system' | 'direct'

export interface NetworkProxySettings {
  mode: NetworkProxyMode
  /** 例如 http://127.0.0.1:7890 或 socks5://127.0.0.1:7891 */
  manualUrl: string
}

export interface NetworkProxyStatus extends NetworkProxySettings {
  /** 实际生效的代理地址，不含认证信息 */
  effectiveProxy?: string
  source: NetworkProxyMode
}

export interface RelationshipProfile {
  id: string
  nickname: string
  stage: RelationshipStage
  goals?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface RelationshipMemory {
  id: string
  profileId: string
  category: 'basic' | 'event' | 'preference' | 'style' | 'boundary' | 'follow_up'
  content: string
  certainty: 'fact' | 'inference'
  status: 'confirmed' | 'pending'
  evidence?: string
  updatedAt: string
}

export interface ReplyRequest {
  profileId: string
  sourceText: string
  draft?: string
  goal: ReplyGoal
  tone: Tone
  intimacy: 1 | 2 | 3 | 4 | 5
  length: 'short' | 'normal' | 'detailed'
  exclusions: string[]
}

export interface ReplySuggestion {
  id: string
  text: string
  toneLabel: string
  reason: string
  caution?: string
}

export interface MemoryCandidate {
  id: string
  content: string
  category: RelationshipMemory['category']
  certainty: RelationshipMemory['certainty']
  evidence: string
}

export interface ReplyGeneration {
  suggestions: ReplySuggestion[]
  memoryCandidates: MemoryCandidate[]
}
export interface ReplyRecord {
  id: string
  profileId: string
  inputSummary: string
  sourceText: string
  draft?: string
  goal: ReplyGoal
  tone: Tone
  intimacy: 1 | 2 | 3 | 4 | 5
  length: 'short' | 'normal' | 'detailed'
  exclusions: string[]
  suggestions: ReplySuggestion[]
  createdAt: string
}

export interface DesktopApi {
  profiles: {
    list(): Promise<RelationshipProfile[]>
    create(input: Pick<RelationshipProfile, 'nickname' | 'stage'>): Promise<RelationshipProfile>
    update(id: string, input: Pick<RelationshipProfile, 'nickname' | 'stage' | 'goals' | 'notes'>): Promise<RelationshipProfile>
    remove(id: string): Promise<void>
  }
  memories: {
    list(profileId: string): Promise<RelationshipMemory[]>
    confirm(profileId: string, candidate: MemoryCandidate): Promise<RelationshipMemory>
    update(id: string, input: Pick<RelationshipMemory, 'category' | 'content' | 'certainty' | 'status' | 'evidence'>): Promise<RelationshipMemory>
    remove(id: string): Promise<void>
  }
  records: { list(profileId?: string): Promise<ReplyRecord[]> }
  ocr: {
    chooseAndRecognizeScreenshot(): Promise<LocalOcrResult | null>
    captureAndRecognizeScreenshot(): Promise<LocalOcrResult | null>
  }
  shortcuts: {
    getGlobalShortcut(): Promise<GlobalShortcutStatus>
    saveGlobalShortcut(input: GlobalShortcutSettings): Promise<GlobalShortcutStatus>
    onClipboardText(handler: (text: string) => void): () => void
    onClipboardError(handler: (message: string) => void): () => void
  }
  settings: {
    getAiReplySettings(): Promise<AiReplySettings>
    saveAiReplySettings(input: AiReplySettingsInput): Promise<AiReplySettings>
    saveOpenAiApiKey(apiKey: string): Promise<AiReplySettings>
    removeOpenAiApiKey(): Promise<AiReplySettings>
    testOpenAiConnection(apiKey?: string, model?: OpenAiModel): Promise<AiConnectionStatus>
    getLocalStorageInfo(): Promise<LocalStorageInfo>
    getNetworkProxy(): Promise<NetworkProxyStatus>
    saveNetworkProxy(input: NetworkProxySettings): Promise<NetworkProxyStatus>
  }
  replies: {
    generate(input: ReplyRequest): Promise<ReplyGeneration>
  }
}

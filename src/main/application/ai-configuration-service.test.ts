import { describe, expect, it } from 'vitest'
import { AiConfigurationService } from './ai-configuration-service'
import type { AiSettingsRepository, OpenAiConnectivity, SecureCredentialStore } from '../domain/ports'
import type { AiReplySettingsInput, OpenAiModel } from '../../shared/contracts'

class FakeSettings implements AiSettingsRepository {
  value: AiReplySettingsInput = { model: 'gpt-5.6-terra', reasoningEffort: 'low', defaultTone: 'daily_humorous', defaultGoal: 'reply', defaultIntimacy: 3, defaultLength: 'normal', defaultExclusions: [], customInstructions: '' }
  async getReplySettings() { return this.value }
  async saveReplySettings(input: AiReplySettingsInput) { this.value = input; return input }
}
class FakeCredentials implements SecureCredentialStore {
  value: string | null = null
  async getOpenAiApiKey() { return this.value }
  async setOpenAiApiKey(apiKey: string) { this.value = apiKey }
  async removeOpenAiApiKey() { this.value = null }
}
class FakeConnectivity implements OpenAiConnectivity {
  calls: Array<{ apiKey: string; model: string }> = []
  async verifyApiKey(apiKey: string, model: OpenAiModel) { this.calls.push({ apiKey, model }) }
}

describe('AiConfigurationService', () => {
  it('saves non-secret configuration and reports credential state', async () => {
    const credentials = new FakeCredentials()
    const service = new AiConfigurationService(new FakeSettings(), credentials, new FakeConnectivity())
    const result = await service.save({ model: 'gpt-5.6-luna', reasoningEffort: 'none', defaultTone: 'warm', defaultGoal: 'care', defaultIntimacy: 2, defaultLength: 'short', defaultExclusions: ['宝贝'], customInstructions: '语气克制。' })
    expect(result).toMatchObject({ model: 'gpt-5.6-luna', defaultGoal: 'care', defaultExclusions: ['宝贝'], apiKeyConfigured: false })
    await service.saveApiKey('sk-this-is-a-valid-length-test-key')
    expect((await service.get()).apiKeyConfigured).toBe(true)
  })

  it('tests a newly entered key without saving it', async () => {
    const credentials = new FakeCredentials()
    const connectivity = new FakeConnectivity()
    const service = new AiConfigurationService(new FakeSettings(), credentials, connectivity)
    await expect(service.testConnection('sk-this-is-a-valid-length-test-key')).resolves.toMatchObject({ model: 'gpt-5.6-terra' })
    expect(credentials.value).toBeNull()
    expect(connectivity.calls[0]?.apiKey).toBe('sk-this-is-a-valid-length-test-key')
  })

  it('validates key input and removes a saved key', async () => {
    const credentials = new FakeCredentials()
    const service = new AiConfigurationService(new FakeSettings(), credentials, new FakeConnectivity())
    await expect(service.saveApiKey('not-a-key')).rejects.toThrow('sk-')
    await service.saveApiKey('sk-this-is-a-valid-length-test-key')
    expect((await service.removeApiKey()).apiKeyConfigured).toBe(false)
  })
})

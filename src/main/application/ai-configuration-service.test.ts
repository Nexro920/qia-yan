import { describe, expect, it } from 'vitest'
import { AiConfigurationService } from './ai-configuration-service'
import type { AiSettingsRepository, NetworkProxySettingsRepository, OpenAiConnectivity, SecureCredentialStore, SystemProxyResolver } from '../domain/ports'
import type { AiReplySettingsInput, NetworkProxySettings, OpenAiModel } from '../../shared/contracts'

class FakeSettings implements AiSettingsRepository {
  value: AiReplySettingsInput = { model: 'gpt-5.6-terra', reasoningEffort: 'low', defaultTone: 'daily_humorous', defaultGoal: 'reply', defaultIntimacy: 3, defaultLength: 'normal', defaultExclusions: [], customInstructions: '' }
  async getReplySettings() { return this.value }
  async saveReplySettings(input: AiReplySettingsInput) { this.value = input; return input }
}
class FakeProxySettings implements NetworkProxySettingsRepository {
  value: NetworkProxySettings = { mode: 'manual', manualUrl: 'http://127.0.0.1:7890' }
  async getNetworkProxySettings() { return this.value }
  async saveNetworkProxySettings(input: NetworkProxySettings) { this.value = input; return input }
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
const resolveSystemProxy: SystemProxyResolver = async () => 'DIRECT'

function createService(overrides?: {
  credentials?: FakeCredentials
  connectivity?: FakeConnectivity
  proxySettings?: FakeProxySettings
}) {
  return new AiConfigurationService(
    new FakeSettings(),
    overrides?.credentials ?? new FakeCredentials(),
    overrides?.connectivity ?? new FakeConnectivity(),
    overrides?.proxySettings ?? new FakeProxySettings(),
    resolveSystemProxy
  )
}

describe('AiConfigurationService', () => {
  it('saves non-secret configuration and reports credential state', async () => {
    const credentials = new FakeCredentials()
    const service = createService({ credentials })
    const result = await service.save({ model: 'gpt-5.6-luna', reasoningEffort: 'none', defaultTone: 'warm', defaultGoal: 'care', defaultIntimacy: 2, defaultLength: 'short', defaultExclusions: ['宝贝'], customInstructions: '语气克制。' })
    expect(result).toMatchObject({ model: 'gpt-5.6-luna', defaultGoal: 'care', defaultExclusions: ['宝贝'], apiKeyConfigured: false })
    await service.saveApiKey('sk-this-is-a-valid-length-test-key')
    expect((await service.get()).apiKeyConfigured).toBe(true)
  })

  it('tests a newly entered key without saving it', async () => {
    const credentials = new FakeCredentials()
    const connectivity = new FakeConnectivity()
    const service = createService({ credentials, connectivity })
    await expect(service.testConnection('sk-this-is-a-valid-length-test-key')).resolves.toMatchObject({ model: 'gpt-5.6-terra' })
    expect(credentials.value).toBeNull()
    expect(connectivity.calls[0]?.apiKey).toBe('sk-this-is-a-valid-length-test-key')
  })

  it('validates key input and removes a saved key', async () => {
    const credentials = new FakeCredentials()
    const service = createService({ credentials })
    await expect(service.saveApiKey('not-a-key')).rejects.toThrow('sk-')
    await service.saveApiKey('sk-this-is-a-valid-length-test-key')
    expect((await service.removeApiKey()).apiKeyConfigured).toBe(false)
  })

  it('saves and reports network proxy settings', async () => {
    const proxySettings = new FakeProxySettings()
    const service = createService({ proxySettings })
    await expect(service.saveNetworkProxy({ mode: 'direct', manualUrl: '' })).resolves.toMatchObject({ mode: 'direct', source: 'direct' })
    await expect(service.saveNetworkProxy({ mode: 'manual', manualUrl: 'not-a-url' })).rejects.toThrow('代理地址')
  })
})

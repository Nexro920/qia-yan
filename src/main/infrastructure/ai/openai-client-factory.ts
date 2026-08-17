import OpenAI from 'openai'
import { fetch as undiciFetch, ProxyAgent } from 'undici'
import type { NetworkProxySettingsRepository, SystemProxyResolver } from '../../domain/ports'
import { resolveEffectiveProxy, resolveProxyUrlForRequest } from '../network/proxy-url-resolver'

export interface OpenAiClientOptions {
  timeout: number
  maxRetries: number
}

export class OpenAiClientFactory {
  constructor(
    private readonly proxySettings: NetworkProxySettingsRepository,
    private readonly resolveSystemProxy: SystemProxyResolver
  ) {}

  async getProxyStatus() {
    return resolveEffectiveProxy(await this.proxySettings.getNetworkProxySettings(), this.resolveSystemProxy)
  }

  async createClient(apiKey: string, options: OpenAiClientOptions): Promise<OpenAI> {
    const proxyUrl = await resolveProxyUrlForRequest(
      await this.proxySettings.getNetworkProxySettings(),
      this.resolveSystemProxy
    )

    if (!proxyUrl) {
      return new OpenAI({ apiKey, timeout: options.timeout, maxRetries: options.maxRetries })
    }

    const dispatcher = new ProxyAgent(proxyUrl)
    return new OpenAI({
      apiKey,
      timeout: options.timeout,
      maxRetries: options.maxRetries,
      fetch: undiciFetch,
      fetchOptions: { dispatcher }
    })
  }
}

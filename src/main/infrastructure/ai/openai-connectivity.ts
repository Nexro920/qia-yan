import type { OpenAiModel } from '../../../shared/contracts'
import type { OpenAiConnectivity } from '../../domain/ports'
import type { OpenAiClientFactory } from './openai-client-factory'

export class OpenAiSdkConnectivity implements OpenAiConnectivity {
  constructor(private readonly clientFactory: OpenAiClientFactory) {}

  async verifyApiKey(apiKey: string, model: OpenAiModel): Promise<void> {
    const client = await this.clientFactory.createClient(apiKey, { timeout: 15_000, maxRetries: 1 })
    // This verifies both the credential and access to the selected model without
    // creating a billable generation. The actual Responses API is exercised when
    // the user asks QiaYan to generate suggestions.
    await client.models.retrieve(model)
  }
}

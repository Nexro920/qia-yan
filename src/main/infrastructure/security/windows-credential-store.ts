// keytar is CommonJS. A default import is required when the Electron main
// bundle runs as ESM; `import * as keytar` exposes only the CJS namespace's
// default member and makes setPassword undefined at runtime.
import keytar from 'keytar'
import type { SecureCredentialStore } from '../../domain/ports'

const serviceName = 'com.qiayan.desktop'
const accountName = 'openai-api-key'

export class WindowsCredentialStore implements SecureCredentialStore {
  async getOpenAiApiKey(): Promise<string | null> {
    try {
      return await keytar.getPassword(serviceName, accountName)
    } catch (cause) {
      throw this.vaultError(cause)
    }
  }

  async setOpenAiApiKey(apiKey: string): Promise<void> {
    try {
      await keytar.setPassword(serviceName, accountName, apiKey)
    } catch (cause) {
      throw this.vaultError(cause)
    }
  }

  async removeOpenAiApiKey(): Promise<void> {
    try {
      await keytar.deletePassword(serviceName, accountName)
    } catch (cause) {
      throw this.vaultError(cause)
    }
  }

  private vaultError(cause: unknown): Error {
    if (cause instanceof Error && /not a function/i.test(cause.message)) {
      return new Error('Windows 凭据库组件加载失败。请停止开发服务后重新执行 pnpm dev。')
    }
    return new Error('无法访问 Windows 凭据库。请确认 Windows 凭据管理器可用后重试。')
  }
}

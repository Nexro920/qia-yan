import type { GlobalShortcutSettings, GlobalShortcutStatus } from '../../shared/contracts'
import type { GlobalShortcutSettingsRepository } from '../domain/ports'

const defaultSettings: GlobalShortcutSettings = { enabled: true, accelerator: 'Ctrl+Alt+A' }

export interface GlobalShortcutRegistrar {
  register(accelerator: string, callback: () => void): boolean
  unregister(accelerator: string): void
}

export class GlobalShortcutService {
  private settings: GlobalShortcutSettings = { ...defaultSettings }
  private registered = false
  private error = ''

  constructor(
    private readonly repository: GlobalShortcutSettingsRepository,
    private readonly registrar: GlobalShortcutRegistrar,
    private readonly onTriggered: () => void
  ) {}

  async initialize(): Promise<GlobalShortcutStatus> {
    const saved = await this.repository.getGlobalShortcutSettings()
    this.settings = { enabled: saved.enabled, accelerator: this.parseAccelerator(saved.accelerator) }
    if (this.settings.enabled) this.registerCurrent()
    return this.status()
  }

  async get(): Promise<GlobalShortcutStatus> {
    return this.status()
  }

  async save(input: GlobalShortcutSettings): Promise<GlobalShortcutStatus> {
    if (!input || typeof input !== 'object' || typeof input.enabled !== 'boolean') {
      throw new Error('快捷键设置格式无效，请重新填写后保存。')
    }
    const next: GlobalShortcutSettings = { enabled: input.enabled, accelerator: this.parseAccelerator(input.accelerator) }

    if (!next.enabled) {
      this.unregisterCurrent()
      this.settings = next
      this.error = ''
      await this.repository.saveGlobalShortcutSettings(next)
      return this.status()
    }

    if (this.registered && this.settings.accelerator === next.accelerator) {
      this.settings = next
      this.error = ''
      await this.repository.saveGlobalShortcutSettings(next)
      return this.status()
    }

    const previous = { ...this.settings }
    const wasRegistered = this.registered
    this.unregisterCurrent()
    this.settings = next
    if (this.registerCurrent()) {
      await this.repository.saveGlobalShortcutSettings(next)
      return this.status()
    }

    const registrationError = this.error
    this.settings = previous
    if (wasRegistered) this.registerCurrent()
    this.error = registrationError
    return this.status()
  }

  dispose(): void {
    this.unregisterCurrent()
  }

  private registerCurrent(): boolean {
    try {
      this.registered = this.registrar.register(this.settings.accelerator, this.onTriggered)
    } catch {
      this.registered = false
    }
    this.error = this.registered ? '' : `无法注册“${this.settings.accelerator}”。它可能已被其他应用占用，请更换快捷键后重试。`
    return this.registered
  }

  private unregisterCurrent(): void {
    if (this.registered) this.registrar.unregister(this.settings.accelerator)
    this.registered = false
  }

  private status(): GlobalShortcutStatus {
    return { ...this.settings, registered: this.registered, ...(this.error ? { error: this.error } : {}) }
  }

  private parseAccelerator(raw: unknown): string {
    if (typeof raw !== 'string') throw new Error('请输入快捷键，例如 Ctrl + Alt + A。')
    const parts = raw.split('+').map((part) => part.trim()).filter(Boolean)
    if (parts.length < 2) throw new Error('快捷键至少需要一个修饰键和一个按键，例如 Ctrl + Alt + A。')

    const modifiers = new Set<string>()
    let key = ''
    for (const part of parts) {
      const normalized = part.toLowerCase()
      if (normalized === 'ctrl' || normalized === 'control') modifiers.add('Ctrl')
      else if (normalized === 'alt') modifiers.add('Alt')
      else if (normalized === 'shift') modifiers.add('Shift')
      else if (normalized === 'meta' || normalized === 'super' || normalized === 'commandorcontrol') modifiers.add('CommandOrControl')
      else if (!key && (/^[a-z]$/i.test(part) || /^\d$/.test(part) || /^f(?:[1-9]|1\d|2[0-4])$/i.test(part))) key = part.toUpperCase()
      else throw new Error('快捷键格式无效。请使用 Ctrl、Alt、Shift 加字母、数字或 F1–F24。')
    }
    if (!modifiers.size || !key) throw new Error('快捷键至少需要一个修饰键和一个按键，例如 Ctrl + Alt + A。')
    return [...['Ctrl', 'Alt', 'Shift', 'CommandOrControl'].filter((modifier) => modifiers.has(modifier)), key].join('+')
  }
}

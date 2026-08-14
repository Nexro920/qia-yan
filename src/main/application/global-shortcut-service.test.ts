import { describe, expect, it } from 'vitest'
import { GlobalShortcutService, type GlobalShortcutRegistrar } from './global-shortcut-service'
import type { GlobalShortcutSettings } from '../../shared/contracts'
import type { GlobalShortcutSettingsRepository } from '../domain/ports'

class FakeSettingsRepository implements GlobalShortcutSettingsRepository {
  constructor(public value: GlobalShortcutSettings) {}
  async getGlobalShortcutSettings(): Promise<GlobalShortcutSettings> { return this.value }
  async saveGlobalShortcutSettings(input: GlobalShortcutSettings): Promise<GlobalShortcutSettings> { this.value = input; return input }
}

class FakeRegistrar implements GlobalShortcutRegistrar {
  calls: string[] = []
  unregistered: string[] = []
  constructor(private readonly results: boolean[]) {}
  register(accelerator: string, _callback: () => void): boolean {
    this.calls.push(accelerator)
    return this.results.shift() ?? true
  }
  unregister(accelerator: string): void { this.unregistered.push(accelerator) }
}

describe('GlobalShortcutService', () => {
  it('registers the enabled shortcut and persists its normalized value', async () => {
    const repository = new FakeSettingsRepository({ enabled: false, accelerator: 'Ctrl+Alt+A' })
    const registrar = new FakeRegistrar([true])
    const service = new GlobalShortcutService(repository, registrar, () => undefined)
    await service.initialize()

    await expect(service.save({ enabled: true, accelerator: 'Ctrl + Alt + A' })).resolves.toMatchObject({ enabled: true, accelerator: 'Ctrl+Alt+A', registered: true })
    expect(registrar.calls).toEqual(['Ctrl+Alt+A'])
    expect(repository.value).toEqual({ enabled: true, accelerator: 'Ctrl+Alt+A' })
  })

  it('keeps the existing shortcut active and reports a conflict when replacement registration fails', async () => {
    const repository = new FakeSettingsRepository({ enabled: true, accelerator: 'Ctrl+Alt+A' })
    const registrar = new FakeRegistrar([true, false, true])
    const service = new GlobalShortcutService(repository, registrar, () => undefined)
    await service.initialize()

    const status = await service.save({ enabled: true, accelerator: 'Ctrl+Alt+B' })
    expect(status).toMatchObject({ accelerator: 'Ctrl+Alt+A', registered: true })
    expect(status.error).toContain('无法注册')
    expect(repository.value).toEqual({ enabled: true, accelerator: 'Ctrl+Alt+A' })
    expect(registrar.unregistered).toEqual(['Ctrl+Alt+A'])
  })
})

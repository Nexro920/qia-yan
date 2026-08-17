import { BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { GenerateReplyService } from '../application/generate-reply-service'
import type { GlobalShortcutService } from '../application/global-shortcut-service'
import type { LocalScreenshotOcr, ProfileRepository } from '../domain/ports'
import type { GlobalShortcutSettings, ReplyRequest, RelationshipProfile } from '../../shared/contracts'
import { ipcChannels } from './channels'
import type { AiConfigurationService } from '../application/ai-configuration-service'
import type { LocalStorageInfo } from '../../shared/contracts'

const screenshotTimeoutMs = 45_000
const maxScreenshotBytes = 25 * 1024 * 1024
const delay = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))
const imageHash = (image: Buffer) => image.length ? createHash('sha256').update(image).digest('hex') : ''

async function waitForNewClipboardImage(previousHash: string): Promise<Buffer> {
  const startedAt = Date.now()
  while (Date.now() - startedAt < screenshotTimeoutMs) {
    const image = clipboard.readImage()
    const png = image.isEmpty() ? Buffer.alloc(0) : image.toPNG()
    if (png.length && imageHash(png) !== previousHash) return png
    await delay(250)
  }
  throw new Error('未检测到新的截图。你可以重试截图，或使用“选择聊天截图”。')
}

async function recognizeTransientPng(png: Buffer, ocr: LocalScreenshotOcr): Promise<import('../../shared/contracts').LocalOcrResult> {
  if (png.length > maxScreenshotBytes) throw new Error('截图文件过大，请缩小截图范围后重试。')
  const folder = await mkdtemp(join(tmpdir(), 'qia-yan-ocr-'))
  const imagePath = join(folder, 'capture.png')
  try {
    await writeFile(imagePath, png)
    return await ocr.recognize(imagePath)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

export function registerIpc(dependencies: {
  profiles: ProfileRepository
  generateReply: GenerateReplyService
  aiConfiguration: AiConfigurationService
  globalShortcut: GlobalShortcutService
  storageInfo: LocalStorageInfo
  localOcr: LocalScreenshotOcr
}): void {
  ipcMain.handle(ipcChannels.profileList, () => dependencies.profiles.list())
  ipcMain.handle(
    ipcChannels.profileCreate,
    (_event, input: Pick<RelationshipProfile, 'nickname' | 'stage'>) => dependencies.profiles.create(input)
  )
  ipcMain.handle(ipcChannels.profileUpdate, (_event, id: string, input: Pick<RelationshipProfile, 'nickname' | 'stage' | 'goals' | 'notes'>) => dependencies.profiles.update(id, input))
  ipcMain.handle(ipcChannels.profileRemove, (_event, id: string) => dependencies.profiles.remove(id))
  ipcMain.handle(ipcChannels.memoryList, (_event, id: string) => dependencies.profiles.listMemories(id))
  ipcMain.handle(ipcChannels.memoryConfirm, (_event, id: string, candidate) => dependencies.profiles.confirmMemory(id, candidate))
  ipcMain.handle(ipcChannels.memoryUpdate, (_event, id: string, input) => dependencies.profiles.updateMemory(id, input))
  ipcMain.handle(ipcChannels.memoryRemove, (_event, id: string) => dependencies.profiles.removeMemory(id))
  ipcMain.handle(ipcChannels.recordList, (_event, profileId?: string) => dependencies.profiles.listRecords(profileId))
  ipcMain.handle(ipcChannels.aiSettingsGet, () => dependencies.aiConfiguration.get())
  ipcMain.handle(ipcChannels.aiSettingsSave, (_event, input) => dependencies.aiConfiguration.save(input))
  ipcMain.handle(ipcChannels.openAiApiKeySave, (_event, apiKey: string) => dependencies.aiConfiguration.saveApiKey(apiKey))
  ipcMain.handle(ipcChannels.openAiApiKeyRemove, () => dependencies.aiConfiguration.removeApiKey())
  ipcMain.handle(ipcChannels.openAiConnectionTest, (_event, apiKey?: string, model?) => dependencies.aiConfiguration.testConnection(apiKey, model))
  ipcMain.handle(ipcChannels.networkProxyGet, () => dependencies.aiConfiguration.getNetworkProxy())
  ipcMain.handle(ipcChannels.networkProxySave, (_event, input) => dependencies.aiConfiguration.saveNetworkProxy(input))
  ipcMain.handle(ipcChannels.localStorageInfo, () => dependencies.storageInfo)
  ipcMain.handle(ipcChannels.globalShortcutGet, () => dependencies.globalShortcut.get())
  ipcMain.handle(ipcChannels.globalShortcutSave, (_event, input: GlobalShortcutSettings) => dependencies.globalShortcut.save(input))
  ipcMain.handle(ipcChannels.screenshotOcr, async () => {
    const selected = await dialog.showOpenDialog({
      title: '选择聊天截图（仅本地识别）',
      properties: ['openFile'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'bmp'] }]
    })
    if (selected.canceled || !selected.filePaths[0]) return null
    return dependencies.localOcr.recognize(selected.filePaths[0])
  })
  ipcMain.handle(ipcChannels.screenCaptureOcr, async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const previous = clipboard.readImage()
    const previousPng = previous.isEmpty() ? Buffer.alloc(0) : previous.toPNG()
    const wasVisible = window?.isVisible() ?? false
    window?.hide()
    try {
      // Windows Snipping Tool owns the area-selection UX and places only the
      // selected image in the clipboard. QiaYan never reads a chat window.
      await delay(250)
      await shell.openExternal('ms-screenclip:')
      const png = await waitForNewClipboardImage(imageHash(previousPng))
      return await recognizeTransientPng(png, dependencies.localOcr)
    } finally {
      if (window && !window.isDestroyed() && wasVisible) { window.show(); window.focus() }
    }
  })
  ipcMain.handle(ipcChannels.replyGenerate, async (_event, input: ReplyRequest) => {
    const result = await dependencies.generateReply.execute(input)
    // A successful AI response should remain usable even if local history cannot
    // be written (for example, a transient SQLite lock).
    try {
      await dependencies.profiles.addRecord({ id: crypto.randomUUID(), profileId: input.profileId, inputSummary: input.sourceText.trim().slice(0, 160), sourceText: input.sourceText.trim(), draft: input.draft?.trim() || undefined, goal: input.goal, tone: input.tone, intimacy: input.intimacy, length: input.length, exclusions: input.exclusions, suggestions: result.suggestions, createdAt: new Date().toISOString() })
    } catch {
      // History is best-effort and must not discard a generated reply.
    }
    return result
  })
}

import { app, BrowserWindow, clipboard, globalShortcut, shell } from 'electron'
import { join } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { GenerateReplyService } from './application/generate-reply-service'
import { AiConfigurationService } from './application/ai-configuration-service'
import { OpenAIResponsesAssistant } from './infrastructure/ai/openai-responses-assistant'
import { OpenAiSdkConnectivity } from './infrastructure/ai/openai-connectivity'
import { OpenAiClientFactory } from './infrastructure/ai/openai-client-factory'
import { createElectronSystemProxyResolver } from './infrastructure/network/electron-system-proxy-resolver'
import { SqliteProfileRepository } from './infrastructure/storage/sqlite-profile-repository'
import { SqliteAiSettingsRepository } from './infrastructure/storage/sqlite-ai-settings-repository'
import { WindowsCredentialStore } from './infrastructure/security/windows-credential-store'
import { WindowsLocalScreenshotOcr } from './infrastructure/ocr/windows-local-screenshot-ocr'
import { readCurrentClipboardPlainText } from './infrastructure/clipboard/windows-clipboard-text'
import { registerIpc } from './ipc/register-ipc'
import { ipcChannels } from './ipc/channels'
import { GlobalShortcutService } from './application/global-shortcut-service'

let mainWindow: BrowserWindow | null = null

function createWindow(): BrowserWindow {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1040,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      // electron-vite emits the preload bundle as ESM (`.mjs`). It must stay
      // unsandboxed so contextBridge can expose the narrow, typed desktop API.
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => { mainWindow = null })
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return mainWindow
}

function showWorkbench(): BrowserWindow {
  const window = mainWindow && !mainWindow.isDestroyed() ? mainWindow : createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
  return window
}

function sendToWorkbench(channel: string, payload: string): void {
  const window = showWorkbench()
  const send = () => window.webContents.send(channel, payload)
  if (window.webContents.isLoading()) window.webContents.once('did-finish-load', send)
  else send()
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.qiayan.desktop')
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))
  const databasePath = join(app.getPath('userData'), 'qia-yan.sqlite')
  const profiles = new SqliteProfileRepository(databasePath)
  const settings = new SqliteAiSettingsRepository(databasePath)
  const credentials = new WindowsCredentialStore()
  const resolveSystemProxy = createElectronSystemProxyResolver()
  const clientFactory = new OpenAiClientFactory(settings, resolveSystemProxy)
  const generateReply = new GenerateReplyService(profiles, new OpenAIResponsesAssistant(settings, credentials, clientFactory))
  const aiConfiguration = new AiConfigurationService(settings, credentials, new OpenAiSdkConnectivity(clientFactory), settings, resolveSystemProxy)
  const shortcutService = new GlobalShortcutService(settings, globalShortcut, () => {
    try {
      sendToWorkbench(ipcChannels.clipboardTextReceived, readCurrentClipboardPlainText(clipboard))
    } catch (cause) {
      sendToWorkbench(ipcChannels.clipboardError, cause instanceof Error ? cause.message : '读取剪贴板文本失败，请重试。')
    }
  })
  await shortcutService.initialize()
  registerIpc({ profiles, generateReply, aiConfiguration, globalShortcut: shortcutService, localOcr: new WindowsLocalScreenshotOcr(), storageInfo: { databasePath, credentialLocation: 'Windows 凭据管理器（服务：com.qiayan.desktop）', recordRetentionDays: 90 } })
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  app.on('will-quit', () => shortcutService.dispose())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

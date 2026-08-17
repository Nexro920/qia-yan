import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi, ReplyRequest, RelationshipProfile } from '../shared/contracts'
import { ipcChannels } from '../main/ipc/channels'

const api: DesktopApi = {
  profiles: {
    list: () => ipcRenderer.invoke(ipcChannels.profileList),
    create: (input: Pick<RelationshipProfile, 'nickname' | 'stage'>) =>
      ipcRenderer.invoke(ipcChannels.profileCreate, input),
    update: (id, input) => ipcRenderer.invoke(ipcChannels.profileUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(ipcChannels.profileRemove, id)
  },
  replies: {
    generate: (input: ReplyRequest) => ipcRenderer.invoke(ipcChannels.replyGenerate, input)
  }
  ,memories: {
    list: (profileId) => ipcRenderer.invoke(ipcChannels.memoryList, profileId),
    confirm: (profileId, candidate) => ipcRenderer.invoke(ipcChannels.memoryConfirm, profileId, candidate),
    update: (id, input) => ipcRenderer.invoke(ipcChannels.memoryUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(ipcChannels.memoryRemove, id)
  }
  ,records: { list: (profileId) => ipcRenderer.invoke(ipcChannels.recordList, profileId) }
  ,ocr: {
    chooseAndRecognizeScreenshot: () => ipcRenderer.invoke(ipcChannels.screenshotOcr),
    captureAndRecognizeScreenshot: () => ipcRenderer.invoke(ipcChannels.screenCaptureOcr)
  }
  ,shortcuts: {
    getGlobalShortcut: () => ipcRenderer.invoke(ipcChannels.globalShortcutGet),
    saveGlobalShortcut: (input) => ipcRenderer.invoke(ipcChannels.globalShortcutSave, input),
    onClipboardText: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, text: string) => handler(text)
      ipcRenderer.on(ipcChannels.clipboardTextReceived, listener)
      return () => ipcRenderer.removeListener(ipcChannels.clipboardTextReceived, listener)
    },
    onClipboardError: (handler) => {
      const listener = (_event: Electron.IpcRendererEvent, message: string) => handler(message)
      ipcRenderer.on(ipcChannels.clipboardError, listener)
      return () => ipcRenderer.removeListener(ipcChannels.clipboardError, listener)
    }
  }
  ,settings: {
    getAiReplySettings: () => ipcRenderer.invoke(ipcChannels.aiSettingsGet),
    saveAiReplySettings: (input) => ipcRenderer.invoke(ipcChannels.aiSettingsSave, input),
    saveOpenAiApiKey: (apiKey) => ipcRenderer.invoke(ipcChannels.openAiApiKeySave, apiKey),
    removeOpenAiApiKey: () => ipcRenderer.invoke(ipcChannels.openAiApiKeyRemove),
    testOpenAiConnection: (apiKey, model) => ipcRenderer.invoke(ipcChannels.openAiConnectionTest, apiKey, model),
    getLocalStorageInfo: () => ipcRenderer.invoke(ipcChannels.localStorageInfo),
    getNetworkProxy: () => ipcRenderer.invoke(ipcChannels.networkProxyGet),
    saveNetworkProxy: (input) => ipcRenderer.invoke(ipcChannels.networkProxySave, input)
  }
}

contextBridge.exposeInMainWorld('qiaYan', api)

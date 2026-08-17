import { useEffect, useState, type JSX } from 'react'
import type { AiReplySettings, AiReplySettingsInput, GlobalShortcutStatus, LocalStorageInfo, NetworkProxyMode, NetworkProxyStatus, OpenAiModel, ReasoningEffort, ReplyGoal, Tone } from '../../../shared/contracts'

const models: Array<{ value: OpenAiModel; label: string; description: string }> = [
  { value: 'gpt-5.6-terra', label: 'GPT-5.6 Terra（推荐）', description: '聊天回复的质量、速度与成本平衡。' },
  { value: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', description: '更重视质量，速度和成本更高。' },
  { value: 'gpt-5.6-luna', label: 'GPT-5.6 Luna', description: '适合高频、成本敏感的快速建议。' }
]
const tones: Array<{ value: Tone; label: string }> = [
  { value: 'daily_humorous', label: '日常自然，带一点幽默' }, { value: 'natural_reserved', label: '自然克制' }, { value: 'warm', label: '温柔体贴' }, { value: 'playful', label: '轻松俏皮' }, { value: 'proactive', label: '适度主动' }
]
const efforts: Array<{ value: ReasoningEffort; label: string }> = [
  { value: 'none', label: '不启用推理 · 最快' }, { value: 'low', label: '低 · 推荐日常聊天' }, { value: 'medium', label: '中 · 更细致' }, { value: 'high', label: '高 · 复杂语境' }
]
const goals: Array<{ value: ReplyGoal; label: string }> = [{ value: 'reply', label: '回复对方' }, { value: 'opener', label: '主动开场' }, { value: 'continue', label: '延续话题' }, { value: 'care', label: '表达关心' }, { value: 'invite', label: '自然邀约' }, { value: 'ease_tension', label: '化解尴尬' }, { value: 'polish', label: '润色草稿' }]
const proxyModes: Array<{ value: NetworkProxyMode; label: string; description: string }> = [
  { value: 'manual', label: '手动代理（推荐）', description: '填写 Clash / V2Ray 等本地代理地址，避免直连 OpenAI。' },
  { value: 'system', label: '跟随系统代理', description: '使用 Windows 系统代理设置；未检测到时需改用手动代理。' },
  { value: 'direct', label: '直连（不使用代理）', description: '仅在可直接访问 OpenAI 的网络环境下使用。' }
]

function proxyStatusText(status: NetworkProxyStatus): string {
  if (status.mode === 'direct') return '当前为直连模式，不会经过代理。'
  if (status.effectiveProxy) return `当前生效：${status.effectiveProxy}`
  if (status.mode === 'manual') return '手动代理已启用，但尚未填写或保存代理地址。'
  return '未检测到可用系统代理，请改用手动代理。'
}

export function SettingsPage({ onSaved }: { onSaved(settings: AiReplySettings): void }): JSX.Element {
  const [settings, setSettings] = useState<AiReplySettings | null>(null)
  const [storageInfo, setStorageInfo] = useState<LocalStorageInfo | null>(null)
  const [shortcut, setShortcut] = useState<GlobalShortcutStatus | null>(null)
  const [networkProxy, setNetworkProxy] = useState<NetworkProxyStatus | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [defaultExclusionsText, setDefaultExclusionsText] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busyAction, setBusyAction] = useState<'save-key' | 'test' | 'remove' | 'preferences' | 'shortcut' | 'proxy' | null>(null)

  async function load(): Promise<void> {
    if (!window.qiaYan) return
    try {
      const [loaded, storage, globalShortcut, proxy] = await Promise.all([
        window.qiaYan.settings.getAiReplySettings(),
        window.qiaYan.settings.getLocalStorageInfo(),
        window.qiaYan.shortcuts.getGlobalShortcut(),
        window.qiaYan.settings.getNetworkProxy()
      ])
      setSettings(loaded)
      setStorageInfo(storage)
      setShortcut(globalShortcut)
      setNetworkProxy(proxy)
      setDefaultExclusionsText(loaded.defaultExclusions.join('、'))
    }
    catch { setError('无法读取 AI 设置，请重启恰言后重试。') }
  }
  useEffect(() => { void load() }, [])
  function update<K extends keyof AiReplySettingsInput>(key: K, value: AiReplySettingsInput[K]): void {
    setSettings((current) => current ? { ...current, [key]: value } : current)
  }
  function resetNotice(): void { setError(''); setMessage('') }
  function apiKeyInputError(): string | null {
    const value = apiKey.trim()
    if (!value) return '请输入 API Key。'
    if (!value.startsWith('sk-')) return 'API Key 应以 “sk-” 开头，请检查输入。'
    if (value.length < 20) return 'API Key 过短，请检查是否完整粘贴。'
    return null
  }

  async function savePreferences(): Promise<void> {
    if (!settings || !window.qiaYan) return
    setBusyAction('preferences'); resetNotice()
    try {
      const defaultExclusions = [...new Set(defaultExclusionsText.split(/[、,，\n]/).map((item) => item.trim()).filter(Boolean))]
      if (defaultExclusions.length > 8) { setError('默认禁用表达最多填写 8 项。'); return }
      if (defaultExclusions.some((item) => item.length > 80)) { setError('每项默认禁用表达最多 80 个字符。'); return }
      const saved = await window.qiaYan.settings.saveAiReplySettings({ model: settings.model, reasoningEffort: settings.reasoningEffort, defaultTone: settings.defaultTone, defaultGoal: settings.defaultGoal, defaultIntimacy: settings.defaultIntimacy, defaultLength: settings.defaultLength, defaultExclusions, customInstructions: settings.customInstructions })
      setSettings(saved); setDefaultExclusionsText(saved.defaultExclusions.join('、')); onSaved(saved); setMessage('回复默认值与调教已保存。')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败，请检查输入。') }
    finally { setBusyAction(null) }
  }
  async function saveApiKey(): Promise<void> {
    if (!window.qiaYan) return
    const validationError = apiKeyInputError()
    if (validationError) { setError(validationError); setMessage(''); return }
    setBusyAction('save-key'); resetNotice()
    try {
      const saved = await window.qiaYan.settings.saveOpenAiApiKey(apiKey)
      setSettings(saved); onSaved(saved); setApiKey(''); setMessage('API Key 已安全保存到 Windows 凭据库。')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存 API Key 失败。') }
    finally { setBusyAction(null) }
  }
  async function testConnection(): Promise<void> {
    if (!window.qiaYan) return
    const validationError = apiKey.trim() ? apiKeyInputError() : null
    if (validationError) { setError(validationError); setMessage(''); return }
    if (!apiKey.trim() && !settings?.apiKeyConfigured) { setError('请先输入 API Key，再点击检测连接。'); setMessage(''); return }
    setBusyAction('test'); resetNotice()
    try { setMessage((await window.qiaYan.settings.testOpenAiConnection(apiKey.trim() || undefined, settings?.model)).message) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '连接检测失败，请稍后重试。') }
    finally { setBusyAction(null) }
  }
  async function removeApiKey(): Promise<void> {
    if (!window.qiaYan || !window.confirm('确认删除本机保存的 OpenAI API Key 吗？删除后将无法生成回复。')) return
    setBusyAction('remove'); resetNotice()
    try {
      const saved = await window.qiaYan.settings.removeOpenAiApiKey()
      setSettings(saved); onSaved(saved); setApiKey(''); setMessage('API Key 已从 Windows 凭据库删除。')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '删除 API Key 失败，请重试。') }
    finally { setBusyAction(null) }
  }
  async function saveNetworkProxy(): Promise<void> {
    if (!window.qiaYan || !networkProxy) return
    setBusyAction('proxy'); resetNotice()
    try {
      const saved = await window.qiaYan.settings.saveNetworkProxy({ mode: networkProxy.mode, manualUrl: networkProxy.manualUrl })
      setNetworkProxy(saved)
      setMessage('网络代理设置已保存。')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存网络代理失败，请重试。') }
    finally { setBusyAction(null) }
  }
  async function saveShortcut(): Promise<void> {
    if (!window.qiaYan || !shortcut) return
    setBusyAction('shortcut'); resetNotice()
    try {
      const saved = await window.qiaYan.shortcuts.saveGlobalShortcut({ enabled: shortcut.enabled, accelerator: shortcut.accelerator })
      setShortcut(saved)
      if (saved.error) setError(saved.error)
      else setMessage(saved.enabled ? `全局快捷键已启用：${saved.accelerator}` : '全局快捷键已停用。')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存全局快捷键失败，请重试。') }
    finally { setBusyAction(null) }
  }

  if (!settings) return <div className="empty-state">正在加载设置…</div>
  const busy = busyAction !== null
  return <><header><div><p className="eyebrow">本地优先 · 可替换 AI 服务</p><h1>AI 设置</h1></div><span className="status">{settings.apiKeyConfigured ? 'OpenAI 已配置' : '尚未配置 API Key'}</span></header><div className="settings-grid"><section className="card settings"><h2>OpenAI API</h2><p className="setting-copy">密钥仅保存到当前 Windows 用户的系统凭据库，不会写入数据库、日志或项目文件，也不会在这里回显。</p><label>新的 API Key<input type="password" value={apiKey} autoComplete="off" spellCheck={false} placeholder={settings.apiKeyConfigured ? '已保存；输入新 Key 可替换' : '粘贴 sk-…'} onChange={(event) => { setApiKey(event.target.value); setError('') }} /></label><p className="setting-copy">可直接检测刚输入的 Key；检测不会保存它。验证成功后再保存即可。</p><div className="inline-actions"><button className="primary compact" disabled={busy || !apiKey.trim()} onClick={() => void saveApiKey()}>{busyAction === 'save-key' ? '正在保存…' : '保存 API Key'}</button><button className="secondary" disabled={busy || (!apiKey.trim() && !settings.apiKeyConfigured)} onClick={() => void testConnection()}>{busyAction === 'test' ? '正在检测…' : '检测连接'}</button><button className="danger" disabled={busy || !settings.apiKeyConfigured} onClick={() => void removeApiKey()}>{busyAction === 'remove' ? '正在删除…' : '删除 Key'}</button></div></section>{networkProxy && <section className="card settings"><h2>网络代理</h2><p className="setting-copy">OpenAI 请求仅在主进程发出，并会按此处设置走代理，避免从中国大陆 IP 直连导致连接失败或账号风控。</p><label>代理模式<select value={networkProxy.mode} onChange={(event) => setNetworkProxy({ ...networkProxy, mode: event.target.value as NetworkProxyMode })}>{proxyModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></label><p className="setting-copy">{proxyModes.find((mode) => mode.value === networkProxy.mode)?.description}</p>{networkProxy.mode === 'manual' && <label>代理地址<input value={networkProxy.manualUrl} maxLength={200} placeholder="http://127.0.0.1:7890" onChange={(event) => setNetworkProxy({ ...networkProxy, manualUrl: event.target.value })} /></label>}<p className="setting-copy">{proxyStatusText(networkProxy)}</p><button className="primary" disabled={busy} onClick={() => void saveNetworkProxy()}>{busyAction === 'proxy' ? '正在保存…' : '保存代理设置'}</button></section>}<section className="card settings"><h2>回复模型</h2><label>模型<select value={settings.model} onChange={(event) => update('model', event.target.value as OpenAiModel)}>{models.map((model) => <option key={model.value} value={model.value}>{model.label}</option>)}</select></label><p className="setting-copy">{models.find((model) => model.value === settings.model)?.description}</p><label>思考强度<select value={settings.reasoningEffort} onChange={(event) => update('reasoningEffort', event.target.value as ReasoningEffort)}>{efforts.map((effort) => <option key={effort.value} value={effort.value}>{effort.label}</option>)}</select></label></section><section className="card settings settings-wide"><h2>回复默认值与调教</h2><div className="controls"><label>默认目标<select value={settings.defaultGoal} onChange={(event) => update('defaultGoal', event.target.value as ReplyGoal)}>{goals.map((goal) => <option key={goal.value} value={goal.value}>{goal.label}</option>)}</select></label><label>默认表达方式<select value={settings.defaultTone} onChange={(event) => update('defaultTone', event.target.value as Tone)}>{tones.map((tone) => <option key={tone.value} value={tone.value}>{tone.label}</option>)}</select></label><label>默认亲密度<select value={settings.defaultIntimacy} onChange={(event) => update('defaultIntimacy', Number(event.target.value) as 1 | 2 | 3 | 4 | 5)}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} 级</option>)}</select></label><label>默认长度<select value={settings.defaultLength} onChange={(event) => update('defaultLength', event.target.value as 'short' | 'normal' | 'detailed')}><option value="short">短句</option><option value="normal">正常</option><option value="detailed">稍详细</option></select></label></div><label>默认禁用表达（可选）<input value={defaultExclusionsText} maxLength={640} placeholder="例如：宝贝、邀约、表情；最多 8 项，用顿号或逗号分隔" onChange={(event) => setDefaultExclusionsText(event.target.value)} /></label><label>额外偏好（可选）<textarea rows={6} maxLength={1600} value={settings.customInstructions} placeholder="例如：更像朋友自然聊天，少用表情；不急着邀约；避免过度夸赞外貌。" onChange={(event) => update('customInstructions', event.target.value)} /></label><p className="setting-copy">默认值只用于新的工作台会话；复用历史记录时会保留原记录的设置。调教只影响表达方式，不会覆盖安全与真实性规则。</p><button className="primary" disabled={busy} onClick={() => void savePreferences()}>{busyAction === 'preferences' ? '正在保存…' : '保存回复配置'}</button></section>{shortcut && <section className="card settings"><h2>Windows 全局快捷键</h2><p className="setting-copy">只在你按下快捷键时读取当前剪贴板的纯文本；不会读取聊天窗口、历史剪贴板，也不会自动发送内容。</p><label className="toggle-label"><input type="checkbox" checked={shortcut.enabled} onChange={(event) => setShortcut({ ...shortcut, enabled: event.target.checked })} />启用全局快捷键</label><label>快捷键<input value={shortcut.accelerator} maxLength={80} placeholder="Ctrl + Alt + A" onChange={(event) => setShortcut({ ...shortcut, accelerator: event.target.value })} disabled={!shortcut.enabled} /></label><p className={shortcut.error ? 'error shortcut-status' : 'setting-copy shortcut-status'}>{shortcut.error ?? (shortcut.enabled ? (shortcut.registered ? '已注册，可随时按下以打开回复工作台。' : '尚未注册。请保存后重试。') : '已停用。')}</p><button className="primary" disabled={busy} onClick={() => void saveShortcut()}>{busyAction === 'shortcut' ? '正在保存…' : '保存快捷键设置'}</button></section>}{storageInfo && <section className="card settings"><h2>本地保存位置</h2><p className="setting-copy">档案、确认记忆、回复记录和非密钥设置保存在：</p><code className="storage-path">{storageInfo.databasePath}</code><p className="setting-copy">API Key 保存在：{storageInfo.credentialLocation}。回复记录保留 {storageInfo.recordRetentionDays} 天后自动清理；数据库和记录中不包含 API Key。</p></section>}</div>{message && <p className="success" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}</>
}

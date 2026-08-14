import { useEffect, useState, type JSX } from 'react'
import type { AiReplySettingsInput, LocalOcrResult, ReplyGeneration, ReplyGoal, ReplyRecord, RelationshipProfile, Tone } from '../../../shared/contracts'

const goals: Record<ReplyGoal, string> = { reply: '回复对方', opener: '主动开场', continue: '延续话题', care: '表达关心', invite: '自然邀约', ease_tension: '化解尴尬', polish: '润色草稿' }
const tones: Array<{ value: Tone; label: string }> = [{ value: 'daily_humorous', label: '日常自然，带一点幽默' }, { value: 'natural_reserved', label: '自然克制' }, { value: 'warm', label: '温柔体贴' }, { value: 'playful', label: '轻松俏皮' }, { value: 'proactive', label: '适度主动' }]

export function ReplyWorkbench({ profiles, profileId, defaults, reuseRecord, pendingClipboardText, onPendingClipboardHandled, onProfileChange }: { profiles: RelationshipProfile[]; profileId: string; defaults?: AiReplySettingsInput; reuseRecord?: ReplyRecord; pendingClipboardText?: string; onPendingClipboardHandled(): void; onProfileChange(id: string): void }): JSX.Element {
  const [text, setText] = useState('')
  const [draft, setDraft] = useState('')
  const [goal, setGoal] = useState<ReplyGoal>(defaults?.defaultGoal ?? 'reply')
  const [tone, setTone] = useState<Tone>(defaults?.defaultTone ?? 'daily_humorous')
  const [intimacy, setIntimacy] = useState<1 | 2 | 3 | 4 | 5>(defaults?.defaultIntimacy ?? 3)
  const [length, setLength] = useState<'short' | 'normal' | 'detailed'>(defaults?.defaultLength ?? 'normal')
  const [exclusionsText, setExclusionsText] = useState(defaults?.defaultExclusions.join('、') ?? '')
  const [result, setResult] = useState<ReplyGeneration | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const [ocrState, setOcrState] = useState<'idle' | 'recognizing' | 'needs-confirmation' | 'confirmed'>('idle')
  const [ocrResult, setOcrResult] = useState<LocalOcrResult | null>(null)
  const [clipboardDraft, setClipboardDraft] = useState<string | null>(null)

  useEffect(() => {
    if (!defaults || reuseRecord) return
    setGoal(defaults.defaultGoal); setTone(defaults.defaultTone); setIntimacy(defaults.defaultIntimacy); setLength(defaults.defaultLength); setExclusionsText(defaults.defaultExclusions.join('、'))
  }, [defaults, reuseRecord])
  useEffect(() => {
    if (!reuseRecord) return
    setText(reuseRecord.sourceText); setDraft(reuseRecord.draft ?? ''); setGoal(reuseRecord.goal); setTone(reuseRecord.tone)
    setIntimacy(reuseRecord.intimacy); setLength(reuseRecord.length); setExclusionsText(reuseRecord.exclusions.join('、')); setResult(null); setError(''); setOcrState('idle'); setOcrResult(null)
  }, [reuseRecord])
  useEffect(() => {
    if (pendingClipboardText === undefined) return
    setClipboardDraft(pendingClipboardText)
    setError('')
    setResult(null)
  }, [pendingClipboardText])

  async function generate(): Promise<void> {
    if (!window.qiaYan) return
    if (!profileId) { setError('请先选择一个关系档案。'); return }
    if (!text.trim()) { setError('请填写对方消息或本次聊天情境。'); return }
    if (ocrState === 'needs-confirmation') { setError('请先检查 OCR 识别文本，并点击“确认可用于生成”。'); return }
    setLoading(true); setError(''); setCopiedId('')
    try {
      const exclusions = [...new Set(exclusionsText.split(/[、,，\n]/).map((item) => item.trim()).filter(Boolean))]
      if (exclusions.length > 8) { setError('禁忌词或禁用表达最多填写 8 项。'); return }
      if (exclusions.some((item) => item.length > 80)) { setError('每项禁忌词或禁用表达最多 80 个字符。'); return }
      setResult(await window.qiaYan.replies.generate({ profileId, sourceText: text.trim(), draft: draft.trim() || undefined, goal, tone, intimacy, length, exclusions }))
    } catch (cause) { setError(cause instanceof Error ? cause.message : '生成失败，请检查网络和 API 设置后重试。') }
    finally { setLoading(false) }
  }
  async function recognizeScreenshot(source: 'file' | 'capture'): Promise<void> {
    if (!window.qiaYan) return
    setOcrState('recognizing'); setError(''); setResult(null)
    try {
      const recognized = source === 'capture' ? await window.qiaYan.ocr.captureAndRecognizeScreenshot() : await window.qiaYan.ocr.chooseAndRecognizeScreenshot()
      if (!recognized) { setOcrState('idle'); return }
      setText(recognized.text); setOcrResult(recognized); setOcrState('needs-confirmation')
    } catch (cause) {
      setOcrState('idle'); setOcrResult(null); setError(cause instanceof Error ? cause.message : '本地 OCR 识别失败，请重试或改为粘贴文本。')
    }
  }
  async function copySuggestion(id: string, content: string): Promise<void> {
    try { await navigator.clipboard.writeText(content); setCopiedId(id) }
    catch { setError('复制失败，请手动选中文本复制。') }
  }
  async function confirmMemory(id: string): Promise<void> {
    const memory = result?.memoryCandidates.find((item) => item.id === id)
    if (!memory || !profileId || !window.qiaYan) return
    try {
      await window.qiaYan.memories.confirm(profileId, memory)
      setResult((current) => current ? { ...current, memoryCandidates: current.memoryCandidates.filter((item) => item.id !== id) } : current)
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存记忆失败，请重试。') }
  }
  function confirmClipboardText(): void {
    if (clipboardDraft === null) return
    if (!clipboardDraft.trim()) { setError('待确认的剪贴板文本为空，请重新复制后再试。'); return }
    if (clipboardDraft.length > 6000) { setError('待确认的剪贴板文本超过 6000 字，请删减后再使用。'); return }
    setText(clipboardDraft)
    setClipboardDraft(null)
    onPendingClipboardHandled()
    setError('')
  }
  function cancelClipboardText(): void {
    setClipboardDraft(null)
    onPendingClipboardHandled()
  }

  return <><header><div><p className="eyebrow">V0.0.1 · 本地优先</p><h1>这句话，怎么回才刚好？</h1></div></header><div className="content-grid"><section className="card input-card"><label>正在聊天的对象<select value={profileId} onChange={(event) => { onProfileChange(event.target.value); setResult(null); setError('') }}><option value="">请选择关系档案</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.nickname}</option>)}</select></label>{clipboardDraft !== null && <div className="clipboard-confirm"><strong>待确认的剪贴板文本</strong><p>这是按下全局快捷键时读取的当前纯文本。确认前不会填入工作台，也不会发送给 OpenAI。</p><textarea rows={6} maxLength={6000} value={clipboardDraft} onChange={(event) => setClipboardDraft(event.target.value)} /><div className="inline-actions"><button className="primary compact" onClick={confirmClipboardText}>确认并填入输入框</button><button className="secondary" onClick={cancelClipboardText}>取消，不使用</button></div></div>}<label>对方消息或本次情境（1–6000 字）<textarea rows={7} maxLength={6000} value={text} placeholder="粘贴聊天内容，或描述你想回应的情境。不会读取其他聊天窗口。" onChange={(event) => { setText(event.target.value); if (ocrState !== 'idle') setOcrState('needs-confirmation') }} /></label><div className="ocr-actions"><div><strong>本地截图 OCR</strong><small>截图与图片仅在当前电脑识别，不会上传到 OpenAI。</small></div><div className="inline-actions"><button className="secondary" disabled={ocrState === 'recognizing'} onClick={() => void recognizeScreenshot('capture')}>{ocrState === 'recognizing' ? '正在识别…' : '截图识别'}</button><button className="secondary" disabled={ocrState === 'recognizing'} onClick={() => void recognizeScreenshot('file')}>选择图片</button></div></div>{ocrState === 'needs-confirmation' && <div className="ocr-confirm"><p>{ocrResult?.truncated ? '识别文本超过 6000 字，已截取前 6000 字。请检查并按需编辑。' : '请检查上方 OCR 识别文本；确认后才会发送给 OpenAI。'}</p><div className="inline-actions"><button className="primary compact" onClick={() => setOcrState('confirmed')}>确认可用于生成</button><button className="secondary" onClick={() => { setOcrState('idle'); setOcrResult(null) }}>改为手动输入</button></div></div>}{ocrState === 'confirmed' && <p className="success">OCR 文本已确认，可用于生成。</p>}<label>我的草稿（可选，最多 2000 字）<textarea rows={3} maxLength={2000} value={draft} placeholder="填入后可选择“润色草稿”。" onChange={(event) => setDraft(event.target.value)} /></label><div className="controls"><label>本次目标<select value={goal} onChange={(event) => setGoal(event.target.value as ReplyGoal)}>{Object.entries(goals).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>表达方式<select value={tone} onChange={(event) => setTone(event.target.value as Tone)}>{tones.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>亲密度<select value={intimacy} onChange={(event) => setIntimacy(Number(event.target.value) as 1 | 2 | 3 | 4 | 5)}>{[1, 2, 3, 4, 5].map((item) => <option key={item} value={item}>{item} 级</option>)}</select></label><label>回复长度<select value={length} onChange={(event) => setLength(event.target.value as 'short' | 'normal' | 'detailed')}><option value="short">短句</option><option value="normal">正常</option><option value="detailed">稍详细</option></select></label></div><label>禁忌词 / 禁用表达（可选）<input value={exclusionsText} maxLength={640} placeholder="例如：宝贝、邀约、表情；最多 8 项，用顿号或逗号分隔" onChange={(event) => setExclusionsText(event.target.value)} /></label><button className="primary" disabled={loading || !profileId || !text.trim() || ocrState === 'recognizing'} onClick={() => void generate()}>{loading ? '正在生成…' : '生成 3 条建议'}</button>{error && <p className="error" role="alert">{error}</p>}</section><section className="card output-card"><p className="eyebrow">回复建议</p>{result?.suggestions.map((suggestion, index) => <article className="suggestion" key={suggestion.id}><div className="suggestion-meta"><span>建议 {index + 1} · {suggestion.toneLabel}</span></div><p>{suggestion.text}</p><footer><span>{suggestion.reason}{suggestion.caution ? ` · 提醒：${suggestion.caution}` : ''}</span><button onClick={() => void copySuggestion(suggestion.id, suggestion.text)}>{copiedId === suggestion.id ? '已复制' : '复制'}</button></footer></article>)}{result?.memoryCandidates.length ? <div className="memory-candidates"><p className="eyebrow">待确认记忆（不会自动写入档案）</p>{result.memoryCandidates.map((memory) => <article className="memory-candidate" key={memory.id}><strong>{memory.content}</strong><small>{memory.category} · {memory.certainty === 'fact' ? '事实' : '推测'} · {memory.evidence}</small><button onClick={() => void confirmMemory(memory.id)}>确认保存</button></article>)}</div> : null}{!result && <div className="empty-state">选择对象、填写情境并设置回复目标后，3 条差异明确的建议会显示在这里。</div>}</section></div></>
}

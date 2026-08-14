import { useEffect, useMemo, useState, type JSX } from 'react'
import type { ReplyRecord, RelationshipProfile } from '../../../shared/contracts'

const goalLabels: Record<ReplyRecord['goal'], string> = { reply: '回复对方', opener: '主动开场', continue: '延续话题', care: '表达关心', invite: '自然邀约', ease_tension: '化解尴尬', polish: '润色草稿' }

export function ReplyRecords({ profiles, onReuse }: { profiles: RelationshipProfile[]; onReuse(record: ReplyRecord): void }): JSX.Element {
  const [records, setRecords] = useState<ReplyRecord[]>([])
  const [profileFilter, setProfileFilter] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  async function load(filter = profileFilter): Promise<void> {
    try { setRecords(await window.qiaYan?.records.list(filter || undefined) ?? []); setSelectedId('') }
    catch { setError('无法读取回复记录，请重试。') }
  }
  useEffect(() => { void load() }, [profileFilter])
  const selected = useMemo(() => records.find((record) => record.id === selectedId) ?? records[0], [records, selectedId])
  return <><header><div><p className="eyebrow">仅本地保存 · 最近 90 天</p><h1>回复记录</h1></div></header><label className="record-filter">按对象筛选<select value={profileFilter} onChange={(event) => setProfileFilter(event.target.value)}><option value="">全部对象</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.nickname}</option>)}</select></label><section className="records card">{records.length ? <div className="record-layout"><div className="record-list">{records.map((record) => <button className={record.id === selected?.id ? 'record selected-record' : 'record'} key={record.id} onClick={() => setSelectedId(record.id)}><strong>{profiles.find((profile) => profile.id === record.profileId)?.nickname ?? '已删除对象'}</strong><small>{new Date(record.createdAt).toLocaleString()}</small><p>{record.inputSummary}</p><span>{goalLabels[record.goal]}</span></button>)}</div>{selected && <article className="record-detail"><p className="eyebrow">生成详情</p><h2>{profiles.find((profile) => profile.id === selected.profileId)?.nickname ?? '已删除对象'}</h2><p className="record-meta">{new Date(selected.createdAt).toLocaleString()} · {goalLabels[selected.goal]} · 亲密度 {selected.intimacy} · {selected.length === 'short' ? '短句' : selected.length === 'normal' ? '正常长度' : '稍详细'}</p><h3>当时输入</h3><p className="record-source">{selected.sourceText}</p>{selected.draft && <><h3>我的草稿</h3><p className="record-source">{selected.draft}</p></>}<h3>生成建议</h3>{selected.suggestions.map((suggestion, index) => <div className="record-suggestion" key={suggestion.id}><strong>建议 {index + 1} · {suggestion.toneLabel}</strong><p>{suggestion.text}</p><small>{suggestion.reason}</small></div>)}<button className="primary" onClick={() => onReuse(selected)}>复用到回复工作台</button></article>}</div> : <div className="empty-state">尚无回复记录。成功生成后会自动保存到本机，90 天后自动清理。</div>}</section>{error && <p className="error" role="alert">{error}</p>}</>
}

import { useEffect, useState, type JSX } from 'react'
import type { RelationshipMemory, RelationshipProfile, RelationshipStage } from '../../../shared/contracts'

const stages: Record<RelationshipStage, string> = { initial: '初识', familiar: '熟悉', ambiguous: '暧昧', dating: '恋爱中' }
const categories: Array<{ value: RelationshipMemory['category']; label: string }> = [{ value: 'basic', label: '基本信息' }, { value: 'event', label: '事件' }, { value: 'preference', label: '偏好' }, { value: 'style', label: '沟通风格' }, { value: 'boundary', label: '边界' }, { value: 'follow_up', label: '待跟进' }]

export function ProfileArchive({ profiles, profileId, onProfileChange, onChanged }: { profiles: RelationshipProfile[]; profileId: string; onProfileChange(id: string): void; onChanged(id?: string): Promise<void> }): JSX.Element {
  const profile = profiles.find((p) => p.id === profileId)
  const [draft, setDraft] = useState({ nickname: '', stage: 'initial' as RelationshipStage, goals: '', notes: '' })
  const [memories, setMemories] = useState<RelationshipMemory[]>([])
  const [editingMemory, setEditingMemory] = useState<RelationshipMemory | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { if (profile) setDraft({ nickname: profile.nickname, stage: profile.stage, goals: profile.goals ?? '', notes: profile.notes ?? '' }) }, [profile])
  async function loadMemories(id = profileId): Promise<void> {
    if (!id || !window.qiaYan) { setMemories([]); return }
    try { setMemories(await window.qiaYan.memories.list(id)) } catch { setError('无法读取档案记忆，请重试。') }
  }
  useEffect(() => { void loadMemories() }, [profileId])
  async function save(): Promise<void> {
    if (!profile || !draft.nickname.trim()) { setError('请填写档案昵称。'); return }
    try { await window.qiaYan?.profiles.update(profile.id, { ...draft, nickname: draft.nickname.trim() }); await onChanged(profile.id) } catch (cause) { setError(cause instanceof Error ? cause.message : '保存档案失败。') }
  }
  async function add(): Promise<void> {
    try { const created = await window.qiaYan?.profiles.create({ nickname: '新对象', stage: 'initial' }); if (created) await onChanged(created.id) } catch (cause) { setError(cause instanceof Error ? cause.message : '新建档案失败。') }
  }
  async function remove(): Promise<void> {
    if (!profile || !window.confirm(`删除“${profile.nickname}”及其关联记忆和回复记录吗？`)) return
    try { await window.qiaYan?.profiles.remove(profile.id); await onChanged() } catch (cause) { setError(cause instanceof Error ? cause.message : '删除档案失败。') }
  }
  async function saveMemory(): Promise<void> {
    if (!editingMemory || !window.qiaYan) return
    try { await window.qiaYan.memories.update(editingMemory.id, { category: editingMemory.category, content: editingMemory.content, certainty: editingMemory.certainty, status: editingMemory.status, evidence: editingMemory.evidence }); setEditingMemory(null); await loadMemories() } catch (cause) { setError(cause instanceof Error ? cause.message : '保存记忆失败。') }
  }
  async function removeMemory(id: string): Promise<void> {
    if (!window.qiaYan || !window.confirm('删除这条记忆吗？')) return
    try { await window.qiaYan.memories.remove(id); if (editingMemory?.id === id) setEditingMemory(null); await loadMemories() } catch (cause) { setError(cause instanceof Error ? cause.message : '删除记忆失败。') }
  }

  return <><header><div><p className="eyebrow">关系资料</p><h1>关系档案</h1></div><div className="profile-actions"><button onClick={() => void add()}>+ 新建对象</button><button disabled={!profile} onClick={() => void remove()}>删除</button></div></header><section className="archive card"><div className="archive-list">{profiles.map((p) => <button key={p.id} className={p.id === profileId ? 'profile-row selected' : 'profile-row'} onClick={() => onProfileChange(p.id)}><strong>{p.nickname}</strong><span>{stages[p.stage]}</span></button>)}</div><div className="archive-detail">{profile ? <form onSubmit={(event) => { event.preventDefault(); void save() }}><label>昵称或代号（最多 80 字）<input maxLength={80} value={draft.nickname} onChange={(event) => setDraft({ ...draft, nickname: event.target.value })} /></label><label>关系阶段<select value={draft.stage} onChange={(event) => setDraft({ ...draft, stage: event.target.value as RelationshipStage })}>{Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>当前目标（可选，最多 1200 字）<textarea rows={3} maxLength={1200} value={draft.goals} onChange={(event) => setDraft({ ...draft, goals: event.target.value })} /></label><label>备注（可选，最多 3000 字）<textarea rows={4} maxLength={3000} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label><button className="primary">保存档案</button></form> : <div className="empty-state">新建或选择一个关系档案后，在这里完善资料。</div>} {profile && <section className="memory-section"><div className="section-heading"><div><p className="eyebrow">档案记忆</p><h2>已确认的信息会用于生成</h2></div></div>{memories.length ? <div className="memory-list">{memories.map((memory) => <article className="memory-item" key={memory.id}><div><strong>{memory.content}</strong><small>{categories.find((item) => item.value === memory.category)?.label} · {memory.certainty === 'fact' ? '事实' : '推测'} · {memory.status === 'confirmed' ? '已确认' : '待确认'}</small>{memory.evidence && <small>依据：{memory.evidence}</small>}</div><div className="memory-actions"><button type="button" onClick={() => setEditingMemory({ ...memory })}>编辑</button><button type="button" onClick={() => void removeMemory(memory.id)}>删除</button></div></article>)}</div> : <p className="muted-detail">还没有已保存的记忆。生成后，只有你确认的候选信息才会出现在这里。</p>}{editingMemory && <form className="memory-editor" onSubmit={(event) => { event.preventDefault(); void saveMemory() }}><h3>编辑记忆</h3><label>分类<select value={editingMemory.category} onChange={(event) => setEditingMemory({ ...editingMemory, category: event.target.value as RelationshipMemory['category'] })}>{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>内容（最多 600 字）<textarea rows={3} maxLength={600} value={editingMemory.content} onChange={(event) => setEditingMemory({ ...editingMemory, content: event.target.value })} /></label><div className="controls"><label>可信状态<select value={editingMemory.certainty} onChange={(event) => setEditingMemory({ ...editingMemory, certainty: event.target.value as RelationshipMemory['certainty'] })}><option value="fact">事实</option><option value="inference">推测</option></select></label><label>保存状态<select value={editingMemory.status} onChange={(event) => setEditingMemory({ ...editingMemory, status: event.target.value as RelationshipMemory['status'] })}><option value="confirmed">已确认（参与生成）</option><option value="pending">待确认（不参与生成）</option></select></label></div><label>来源依据（可选，最多 600 字）<input maxLength={600} value={editingMemory.evidence ?? ''} onChange={(event) => setEditingMemory({ ...editingMemory, evidence: event.target.value })} /></label><div className="inline-actions"><button className="primary compact">保存记忆</button><button className="secondary" type="button" onClick={() => setEditingMemory(null)}>取消</button></div></form>}</section>}</div></section>{error && <p className="error" role="alert">{error}</p>}</>
}

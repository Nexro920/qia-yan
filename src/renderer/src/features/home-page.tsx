import type { JSX } from 'react'
import type { RelationshipProfile, RelationshipStage } from '../../../shared/contracts'

const stages: Record<RelationshipStage, string> = {
  initial: '初识',
  familiar: '熟悉',
  ambiguous: '暧昧',
  dating: '恋爱中'
}

function updatedLabel(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '最近更新'
  return `更新于 ${new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(date)}`
}

export function selectRecentProfiles(profiles: RelationshipProfile[]): RelationshipProfile[] {
  const timestamp = (value: string) => {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return [...profiles].sort((left, right) => timestamp(right.updatedAt) - timestamp(left.updatedAt)).slice(0, 6)
}

export function HomePage({ profiles, onQuickReply, onCreateProfile }: {
  profiles: RelationshipProfile[]
  onQuickReply(profileId: string): void
  onCreateProfile(): void
}): JSX.Element {
  const recentProfiles = selectRecentProfiles(profiles)

  return <><header className="home-header"><div><p className="eyebrow">恰言 · 本地优先</p><h1>把想说的话，说得刚刚好。</h1><p className="home-lead">选择一个对象，带着关系背景生成更自然、有分寸的回复建议。</p></div><div className="inline-actions"><button className="secondary" onClick={onCreateProfile}>新建关系档案</button><button className="primary compact" disabled={!profiles.length} onClick={() => onQuickReply(recentProfiles[0]!.id)}>快速回复</button></div></header>{recentProfiles.length ? <section><div className="section-heading home-section-heading"><div><p className="eyebrow">最近对象</p><h2>继续上次的对话</h2></div><span className="home-count">共 {profiles.length} 个档案</span></div><div className="recent-profile-grid">{recentProfiles.map((profile) => <button className="recent-profile" key={profile.id} onClick={() => onQuickReply(profile.id)}><span className="profile-avatar">{profile.nickname.trim().slice(0, 1)}</span><span className="recent-profile-main"><strong>{profile.nickname}</strong><small>{stages[profile.stage]} · {updatedLabel(profile.updatedAt)}</small><em>{profile.goals?.trim() || '还没有填写当前关系目标'}</em></span><span className="recent-profile-arrow">→</span></button>)}</div></section> : <section className="card first-use"><p className="eyebrow">首次使用</p><h2>先创建一个关系档案</h2><p>档案只保存在本机。填写昵称和关系阶段后，就能让回复更贴合具体对象。</p><button className="primary compact" onClick={onCreateProfile}>创建第一个对象</button><small>不会自动创建示例档案，也不会读取任何聊天窗口。</small></section>}<section className="home-privacy"><strong>你的内容由你确认</strong><span>快捷键只读取当前剪贴板纯文本；截图和剪贴板文本都要确认后才能用于生成。</span></section></>
}

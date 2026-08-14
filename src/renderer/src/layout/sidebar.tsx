import type { JSX } from 'react'
export type AppPage = 'home' | 'reply' | 'profiles' | 'records' | 'settings'
export function Sidebar({ page, onChange }: { page: AppPage; onChange(page: AppPage): void }): JSX.Element {
  const items: Array<[AppPage, string]> = [['home', '首页'], ['reply', '回复工作台'], ['profiles', '关系档案'], ['records', '回复记录'], ['settings', '设置']]
  return <aside className="sidebar"><div className="brand"><span>恰</span><strong>恰言</strong></div><p className="muted">更像你自己的恋爱聊天助手</p><nav>{items.map(([id, label]) => <button key={id} className={page === id ? 'nav-active' : ''} onClick={() => onChange(id)}>{label}</button>)}</nav><div className="privacy-note">本地优先保存<br />聊天截图不会上传</div></aside>
}

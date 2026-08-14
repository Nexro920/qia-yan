import { useEffect, useMemo, useState, type JSX } from 'react'
import type { AiReplySettings, RelationshipProfile, ReplyRecord } from '../../shared/contracts'
import { Sidebar, type AppPage } from './layout/sidebar'
import { ReplyWorkbench } from './features/reply-workbench'
import { ProfileArchive } from './features/profile-archive'
import { ReplyRecords } from './features/reply-records'
import { SettingsPage } from './features/settings-page'
import { HomePage } from './features/home-page'

export function App(): JSX.Element {
  const [page, setPage] = useState<AppPage>('home')
  const [profiles, setProfiles] = useState<RelationshipProfile[]>([])
  const [profileId, setProfileId] = useState('')
  const [error, setError] = useState('')
  const [aiSettings, setAiSettings] = useState<AiReplySettings | null>(null)
  const [reuseRecord, setReuseRecord] = useState<ReplyRecord | undefined>()
  const [pendingClipboardText, setPendingClipboardText] = useState<string | undefined>()
  const currentProfile = useMemo(() => profiles.find((item) => item.id === profileId), [profiles, profileId])

  async function reloadProfiles(selectId?: string): Promise<void> {
    if (!window.qiaYan) { setError('桌面安全桥未连接，请重启恰言。'); return }
    const [items, settings] = await Promise.all([window.qiaYan.profiles.list(), window.qiaYan.settings.getAiReplySettings()])
    setProfiles(items)
    setAiSettings(settings)
    setProfileId(selectId && items.some((item) => item.id === selectId) ? selectId : items[0]?.id ?? '')
  }
  useEffect(() => { void reloadProfiles().catch(() => setError('关系档案加载失败，请重启恰言后重试。')) }, [])
  useEffect(() => {
    if (!window.qiaYan) return
    const removeTextListener = window.qiaYan.shortcuts.onClipboardText((text) => {
      setReuseRecord(undefined)
      setPendingClipboardText(text)
      setPage('reply')
      setError('')
    })
    const removeErrorListener = window.qiaYan.shortcuts.onClipboardError((message) => {
      setPage('reply')
      setError(message)
    })
    return () => { removeTextListener(); removeErrorListener() }
  }, [])
  async function createProfile(): Promise<void> {
    if (!window.qiaYan) return
    try {
      const created = await window.qiaYan.profiles.create({ nickname: '新对象', stage: 'initial' })
      await reloadProfiles(created.id)
      setPage('profiles')
      setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '新建关系档案失败，请重试。') }
  }
  function openQuickReply(id: string): void {
    setProfileId(id)
    setReuseRecord(undefined)
    setPendingClipboardText(undefined)
    setPage('reply')
  }

  return <main className="app-shell"><Sidebar page={page} onChange={setPage} />
    <section className="workspace">
      {error && <p className="error">{error}</p>}
      {page === 'home' && <HomePage profiles={profiles} onQuickReply={openQuickReply} onCreateProfile={() => void createProfile()} />}
      {page === 'reply' && <ReplyWorkbench profiles={profiles} profileId={profileId} defaults={aiSettings ?? undefined} reuseRecord={reuseRecord} pendingClipboardText={pendingClipboardText} onPendingClipboardHandled={() => setPendingClipboardText(undefined)} onProfileChange={setProfileId} />}
      {page === 'profiles' && <ProfileArchive profiles={profiles} profileId={profileId} onProfileChange={setProfileId} onChanged={reloadProfiles} />}
      {page === 'records' && <ReplyRecords profiles={profiles} onReuse={(record) => { setProfileId(record.profileId); setReuseRecord(record); setPage('reply') }} />}
      {page === 'settings' && <SettingsPage onSaved={setAiSettings} />}
    </section>
  </main>
}

import { lazy, Suspense } from 'react'
import { Compass } from 'lucide-react'
import { useCloud } from './context'
import { trackerWaiting } from './store'
import type { TrackerState } from '../tracker/model'

const CuratedAdmin = lazy(() => import('./curated').then(module => ({ default: module.CuratedAdmin })))
const statusLabels = {
  guest: '訪客模式', connecting: '正在連線', ready: '雲端已同步', pending: '等待同步',
  offline: '離線 · 進度留在這台裝置', conflict: '兩台裝置都有變更', error: '雲端連線待確認',
}

function exportTracker(state: TrackerState) {
  const file = new Blob([JSON.stringify({ schemaVersion: 1, tracker: state }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `artale-tracker-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function CloudSettings() {
  const { view, store } = useCloud()
  const { account, cloud, conflict, hasPending } = view
  return <>
    <section className="atlas-card settings-card tracker" aria-label="儲存與帳號">
      <div className="section-icon"><Compass size={20} /></div>
      <h2>儲存與帳號</h2>
      <p className="settings-status" aria-live="polite">{statusLabels[view.status]}</p>
      {account ? <p>{account.email || 'Google 帳號'} · 角色、任務、活動及兌換紀錄同步到此帳號。攻略工具的試算及記事保存在此瀏覽器。</p> :
        <p>角色、任務與兌換紀錄保存在目前的瀏覽器。清除瀏覽器資料會一併移除進度。</p>}
      {!view.enabled && <p>Google 登入及跨裝置同步待啟用。</p>}
      {!view.trackerEditable && view.problem !== trackerWaiting && <p>{trackerWaiting}</p>}
      {view.problem && <p className="tracker-warning" role="alert">{view.problem}</p>}
      {view.persistenceError && <p className="tracker-warning" role="alert">瀏覽器未能保存這次進度。離開前可先匯出。</p>}
      {conflict && <div className="tracker-warning">
        <p>雲端版本 {conflict.revision} 有其他裝置的變更。請選擇整份保留的存檔，另一份可先匯出備份。</p>
        <div className="tracker-actions">
          <button type="button" onClick={() => exportTracker(conflict.tracker)}>匯出雲端存檔</button>
          <button type="button" onClick={() => { if (window.confirm('使用雲端存檔，捨棄此裝置待同步的變更？')) store.resolve('cloud') }}>使用雲端</button>
          <button type="button" onClick={() => { if (window.confirm('以此裝置存檔覆蓋目前這個雲端版本？')) store.resolve('device') }}>以此裝置覆蓋雲端</button>
        </div>
      </div>}
      {view.guestImportAvailable && <div>
        <p>可將此瀏覽器的訪客進度匯入目前的 Google 帳號。已存在的角色和任務保留帳號版本，匯入後訪客副本仍留在此瀏覽器。</p>
        <div className="tracker-actions">
          <button type="button" onClick={() => { if (window.confirm(`將訪客進度匯入 ${account?.email || '目前帳號'}？每份訪客存檔只能匯入一個帳號。`)) store.importGuest() }}>匯入訪客進度</button>
        </div>
      </div>}
      {account && !hasPending && view.otherDrafts.length > 0 && <div>
        <p>此帳號在瀏覽器的其他分頁有尚未同步的存檔。關閉編輯中的分頁後可在這裡接續。</p>
        <div className="tracker-actions">
          {view.otherDrafts.map((draft, index) => draft.recoverable ? <button type="button" key={draft.key} onClick={() => store.restoreDraft(draft.key)}>
            接續存檔 {index + 1}（版本 {draft.pending.base.revision}）
          </button> : <button type="button" key={draft.key} onClick={() => exportTracker(draft.pending.tracker)}>
            匯出舊版存檔 {index + 1}（雲端版本待確認）
          </button>)}
        </div>
      </div>}
      <div className="tracker-actions">
        <button type="button" disabled={!view.trackerEditable} onClick={() => exportTracker(view.tracker)}>匯出此裝置存檔</button>
        {cloud && !account && <button type="button" disabled={view.authBusy} onClick={store.login}>使用 Google 登入</button>}
        {account && !conflict && <button type="button" onClick={store.resume}>重新同步</button>}
        {account && <button type="button" disabled={view.authBusy} onClick={store.refreshClaim}>更新帳號權限</button>}
        {account && <button type="button" disabled={view.authBusy} onClick={() => {
          const pendingMessage = view.persistenceError ? '瀏覽器尚未保存待同步變更。仍要登出？' : '此裝置有待同步的變更。登出後可用同一帳號繼續同步。仍要登出？'
          if (!hasPending || window.confirm(pendingMessage)) void store.logout()
        }}>登出</button>}
      </div>
    </section>
    {account?.admin && cloud && <Suspense fallback={<p>正在載入攻略管理。</p>}><CuratedAdmin cloud={cloud} /></Suspense>}
  </>
}

export function CloudStateLabel() {
  const { view } = useCloud()
  if (!view.account) return '訪客 · 本機儲存'
  return statusLabels[view.status]
}

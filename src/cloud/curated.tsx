import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { collection, doc, getDocFromServer, getDocsFromServer, limit, orderBy, query, runTransaction, serverTimestamp, where } from 'firebase/firestore'
import type { DocumentData, Firestore } from 'firebase/firestore'
import type { Cloud } from './firebase'
import type { Page } from '../navigation'

const titles = {
  taskTemplates: '任務範本', events: '限時活動', redeemCodes: '免費序號', classes: '職業', skills: '技能', monsters: '怪物',
  maps: '地圖', equipment: '裝備', guides: '攻略', announcements: '公告', updateLogs: '更新紀錄',
} as const
const sourceTypes = { official: '官方確認', community: '玩家攻略', unverified: '待確認' } as const
type Dataset = keyof typeof titles
type Curated = {
  title: string, summary: string, body: string, sourceUrl: string, sourceType: keyof typeof sourceTypes,
  gameVersion: string, reviewedOn: string, published: boolean,
}
interface Article extends Curated { id: string, revision: number }

const pageDatasets: Partial<Record<Page, Dataset>> = {
  home: 'announcements', daily: 'taskTemplates', weekly: 'taskTemplates', events: 'events', codes: 'redeemCodes',
  classes: 'classes', skills: 'skills', monsters: 'monsters', leveling: 'maps', equipment: 'equipment', parties: 'guides',
}
const blank: Curated = {
  title: '', summary: '', body: '', sourceUrl: '', sourceType: 'unverified', gameVersion: '', reviewedOn: '', published: false,
}
const validId = (id: string) => /^[a-z0-9][a-z0-9_-]{0,79}$/.test(id)
const safeSource = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
  } catch { return undefined }
}
function fromDoc(id: string, data: DocumentData): Article {
  const { title, summary, body, sourceUrl, sourceType, gameVersion, reviewedOn, published, revision } = data
  if (![title, summary, body, sourceUrl, gameVersion, reviewedOn].every(value => typeof value === 'string')
    || !Object.hasOwn(sourceTypes, sourceType) || typeof published !== 'boolean' || !Number.isInteger(revision)) {
    throw new Error('攻略資料欄位無法辨識。')
  }
  return { id, title, summary, body, sourceUrl, sourceType, gameVersion, reviewedOn, published, revision }
}

async function loadList(db: Firestore, dataset: Dataset, publishedOnly: boolean) {
  const records = collection(db, dataset)
  const recent = orderBy('updatedAt', 'desc')
  const target = publishedOnly ? query(records, where('published', '==', true), recent, limit(24)) : query(records, recent, limit(30))
  const result = await getDocsFromServer(target)
  return result.docs.map(document => fromDoc(document.id, document.data()))
}

async function loadArticle(db: Firestore, dataset: Dataset, id: string) {
  const record = await getDocFromServer(doc(db, dataset, id))
  return record.exists() ? fromDoc(record.id, record.data()) : undefined
}

async function saveArticle(db: Firestore, set: Dataset, id: string, draft: Curated, expected: number) {
  const ref = doc(db, set, id)
  await runTransaction(db, async transaction => {
    const current = await transaction.get(ref)
    if ((current.data()?.revision ?? 0) !== expected) throw new Error('攻略已由另一分頁更新。請重新讀取後再儲存。')
    transaction.set(ref, { ...draft, revision: expected + 1, updatedAt: serverTimestamp() })
  })
  return expected + 1
}

function PublishedContent({ db, dataset }: { db: Firestore, dataset: Dataset }) {
  const [articles, setArticles] = useState<Article[]>([])
  useEffect(() => {
    let active = true
    void loadList(db, dataset, true).then(value => { if (active) setArticles(value) }, () => undefined)
    return () => { active = false }
  }, [db, dataset])
  if (!articles.length) return null
  return <section className="atlas-card settings-card tracker" aria-label={`已發布${titles[dataset]}`}>
    <h2>已發布{titles[dataset]}</h2>
    {articles.map(article => <details key={article.id}>
      <summary>{article.title}</summary>
      <p>{article.summary}</p>
      {article.body && <p className="tracker-notes">{article.body}</p>}
      <p>{sourceTypes[article.sourceType]} · {article.gameVersion} · {article.reviewedOn}</p>
      {safeSource(article.sourceUrl) && <a href={safeSource(article.sourceUrl)} target="_blank" rel="noreferrer">資料來源</a>}
    </details>)}
  </section>
}

export function CuratedContent({ page, cloud }: { page: Page, cloud: Cloud }) {
  const dataset = pageDatasets[page]
  return dataset ? <PublishedContent key={dataset} db={cloud.db} dataset={dataset} /> : null
}

export function CuratedAdmin({ cloud }: { cloud: Cloud }) {
  const [dataset, setDataset] = useState<Dataset>('guides')
  const [id, setId] = useState('')
  const [draft, setDraft] = useState<Curated>(blank)
  const [revision, setRevision] = useState(0)
  const [articles, setArticles] = useState<Article[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const setField = <Key extends keyof Curated>(key: Key, value: Curated[Key]) => setDraft(previous => ({ ...previous, [key]: value }))
  function newRecord() { setId(''); setRevision(0); setDraft(blank); setMessage('') }
  function begin(article: Article) {
    const { id, revision, ...fields } = article
    setId(id); setRevision(revision); setDraft(fields); setMessage('')
  }
  function describe(error: unknown) {
    return error instanceof Error && /[\u3400-\u9fff]/.test(error.message) ? error.message : '存取失敗。請確認網路和管理員權限。'
  }
  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try { await action() } catch (error) { setMessage(describe(error)) }
    finally { setBusy(false) }
  }
  async function save(event: FormEvent<HTMLFormElement>, publish: boolean) {
    event.preventDefault()
    if (!validId(id) || !draft.title.trim()) { setMessage('請輸入有效的資料 ID 和標題。'); return }
    const sourceUrl = draft.sourceUrl.trim()
    if (sourceUrl && !safeSource(sourceUrl)) { setMessage('來源請填 HTTPS 網址。'); return }
    if (publish && (!draft.summary.trim() || !sourceUrl || draft.sourceType === 'unverified' || !draft.gameVersion.trim() || !draft.reviewedOn)) {
      setMessage('發布前請核對摘要、來源、適用版本與查證日期。'); return
    }
    if ((publish || draft.published) && !window.confirm(publish ? '將目前版本發布給訪客？' : '將目前版本撤下並儲存草稿？')) return
    const next = { ...draft, title: draft.title.trim(), summary: draft.summary.trim(), gameVersion: draft.gameVersion.trim(), sourceUrl, published: publish }
    await perform(async () => {
      const nextRevision = await saveArticle(cloud.db, dataset, id, next, revision)
      setRevision(nextRevision)
      setDraft(next)
      setArticles(previous => previous.map(article => article.id === id ? { ...next, id, revision: nextRevision } : article))
      setMessage(publish ? '攻略已發布。' : '草稿已儲存。')
    })
  }
  return <section className="atlas-card settings-card tracker" aria-label="攻略管理">
    <h2>攻略管理</h2>
    <p>草稿限管理員讀取。發布前請核對來源和適用版本。</p>
    <form className="tracker-editor" onSubmit={event => {
      const submitter = (event.nativeEvent as SubmitEvent).submitter
      void save(event, submitter instanceof HTMLButtonElement && submitter.value === 'publish')
    }}>
      <fieldset disabled={busy} className="tracker-fields" style={{ border: 0, padding: 0, margin: 0 }}>
        <label>資料類型<select value={dataset} onChange={event => { setDataset(event.target.value as Dataset); setArticles([]); newRecord() }}>
          {Object.entries(titles).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select></label>
        <label>資料 ID<input value={id} minLength={1} maxLength={80} pattern="[a-z0-9][a-z0-9_-]*" disabled={revision > 0} onChange={event => setId(event.target.value)} /></label>
        <div className="tracker-actions tracker-wide">
          <button type="button" onClick={newRecord}>新增草稿</button>
          <button type="button" onClick={() => void perform(async () => { setArticles(await loadList(cloud.db, dataset, false)) })}>載入最近 30 筆</button>
          <button type="button" disabled={!validId(id)} onClick={() => void perform(async () => {
            const record = await loadArticle(cloud.db, dataset, id)
            if (record) begin(record)
            else setMessage('查無此 ID。')
          })}>依 ID 讀取</button>
        </div>
        {articles.length > 0 && <label className="tracker-wide">既有資料<select value={id} onChange={event => {
          const article = articles.find(item => item.id === event.target.value)
          if (article) begin(article)
        }}><option value="">選一筆資料</option>{articles.map(article => <option key={article.id} value={article.id}>{article.title}（{article.published ? '已發布' : '草稿'}）</option>)}</select></label>}
        <label className="tracker-wide">標題<input required maxLength={160} value={draft.title} onChange={event => setField('title', event.target.value)} /></label>
        <label className="tracker-wide">摘要<textarea maxLength={1200} rows={2} value={draft.summary} onChange={event => setField('summary', event.target.value)} /></label>
        <label className="tracker-wide">內文<textarea maxLength={12000} rows={4} value={draft.body} onChange={event => setField('body', event.target.value)} /></label>
        <label className="tracker-wide">來源網址<input type="url" maxLength={600} value={draft.sourceUrl} onChange={event => setField('sourceUrl', event.target.value)} /></label>
        <label>來源分類<select value={draft.sourceType} onChange={event => setField('sourceType', event.target.value as Curated['sourceType'])}>
          {Object.entries(sourceTypes).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select></label>
        <label>適用版本<input maxLength={100} value={draft.gameVersion} onChange={event => setField('gameVersion', event.target.value)} /></label>
        <label>查證日期<input type="date" value={draft.reviewedOn} onChange={event => setField('reviewedOn', event.target.value)} /></label>
        <div className="tracker-actions tracker-wide">
          <button type="submit">{draft.published ? '撤下並存草稿' : '儲存草稿'}</button>
          <button type="submit" value="publish" className="tracker-primary">{draft.published ? '更新已發布版本' : '發布'}</button>
        </div>
      </fieldset>
      {message && <p aria-live="polite">{message}</p>}
    </form>
  </section>
}

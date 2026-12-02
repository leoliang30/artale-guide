import { createContext, useContext, useEffect, useState } from 'react'
import type { Dispatch, FormEvent, ReactNode, SetStateAction } from 'react'
import { ArrowDown, ArrowUp, CalendarClock, Check, Clipboard, Clock3, GripVertical, Pencil, Plus, RotateCcw, Trash2, UserRound } from 'lucide-react'
import {
  categories, emptyCharacter, emptyCode, emptyEvent, emptyTask, eventStatus, getActiveCharacter, getDashboard,
  getEndAt, getNextReset, isExpired, isTaskAvailable, isTaskDone, moveTask, placeTask, priorityLabels, resetProgress, saveItem, toggleTask,
} from './model'
import type { Category, Character, Frequency, GameCode, GameEvent, Priority, Task, TrackerState } from './model'
import { useCloud } from '../cloud/context'
import { trackerWaiting } from '../cloud/store'
import './tracker.css'

const taipeiDateTime = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dayNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const periods: Record<Frequency, string> = { daily: '每日', weekly: '每週' }
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

interface TrackerContextValue {
  state: TrackerState
  setState: Dispatch<SetStateAction<TrackerState>>
  now: Date
  dashboard: ReturnType<typeof getDashboard>
  persistenceError: boolean
  trackerEditable: boolean
}

const TrackerContext = createContext<TrackerContextValue | null>(null)

export function TrackerProvider({ children }: { children: ReactNode }) {
  const { store, view } = useCloud()
  const state = view.tracker
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  return <TrackerContext.Provider value={{ state, setState: store.setTracker, now, dashboard: getDashboard(state, now),
    persistenceError: view.persistenceError, trackerEditable: view.trackerEditable }}>{children}</TrackerContext.Provider>
}

export function useTracker() {
  const tracker = useContext(TrackerContext)
  if (!tracker) throw new Error('useTracker must be rendered inside TrackerProvider')
  return tracker
}

export function TrackerPage({ page }: { page: string }) {
  const { persistenceError, trackerEditable } = useTracker()
  const panel = page === 'daily' || page === 'weekly' ? <TaskPage key={page} frequency={page} />
    : page === 'characters' ? <CharacterPage />
    : page === 'events' || page === 'codes' ? <RecordsPage key={page} page={page} /> : null
  return <div className="tracker">
    {persistenceError && <p className="tracker-warning" role="alert">瀏覽器無法保存資料。關閉頁面前請確認瀏覽器的網站儲存設定。</p>}
    {!trackerEditable && <p className="tracker-warning" role="status">{trackerWaiting} <a href="#/settings">前往儲存與帳號</a></p>}
    {trackerEditable ? panel : <fieldset className="tracker-readonly" disabled>{panel}</fieldset>}
  </div>
}

function Heading({ title, subtitle, action, onAction }: { title: string; subtitle: string; action: string; onAction: () => void }) {
  return <div className="tracker-heading">
    <div><h1>{title}</h1><p>{subtitle}</p></div>
    <button type="button" className="tracker-primary" onClick={onAction}><Plus size={18} />{action}</button>
  </div>
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="tracker-empty">{children}</div>
}

function Editor({ title, onSave, cancel, children }: { title: string; onSave: (event: FormEvent<HTMLFormElement>) => void; cancel: () => void; children: ReactNode }) {
  return <form className="tracker-editor" onSubmit={onSave}>
    <h2>{title}</h2>
    <div className="tracker-fields">{children}</div>
    <div className="tracker-actions">
      <button type="button" onClick={cancel}>取消</button>
      <button className="tracker-primary" type="submit"><Check size={17} />儲存</button>
    </div>
  </form>
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? 'tracker-wide' : undefined}><span>{label}</span>{children}</label>
}

function Source({ url, children = '官方來源' }: { url?: string; children?: ReactNode }) {
  if (!url || !/^https:\/\//i.test(url)) return null
  return <a href={url} target="_blank" rel="noreferrer">{children}</a>
}

function CharacterPicker() {
  const { state, setState } = useTracker()
  const active = getActiveCharacter(state)
  return <label className="tracker-picker"><UserRound size={17} /><span>目前角色</span>
    <select aria-label="目前角色" value={active?.id ?? ''} onChange={event => {
      const activeCharacterId = event.target.value
      setState(previous => ({ ...previous, activeCharacterId }))
    }}>
      {state.characters.length === 0 && <option value="">尚未建立角色</option>}
      {state.characters.map(character => <option key={character.id} value={character.id}>{character.name}{character.server && ` · ${character.server}`}</option>)}
    </select>
  </label>
}

function CharacterPage() {
  const { state, setState } = useTracker()
  const active = getActiveCharacter(state)
  const [draft, setDraft] = useState<Character | null>(null)
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft?.name.trim()) return
    const character = { ...draft, name: draft.name.trim(), job: draft.job.trim(), jobFamily: draft.jobFamily.trim(), server: draft.server.trim(), notes: draft.notes.trim() }
    setState(previous => ({
      ...previous,
      characters: saveItem(previous.characters, character),
      activeCharacterId: getActiveCharacter(previous)?.id ?? character.id,
    }))
    setDraft(null)
  }
  const remove = (character: Character) => {
    if (!window.confirm(`確定刪除「${character.name}」？已完成的任務紀錄會保留。`)) return
    setState(previous => {
      const characters = previous.characters.filter(item => item.id !== character.id)
      return { ...previous, characters, activeCharacterId: getActiveCharacter(previous)?.id === character.id ? (characters[0]?.id ?? null) : previous.activeCharacterId }
    })
    if (draft?.id === character.id) setDraft(null)
  }

  return <>
    <Heading title="角色管理" subtitle="切換角色，查看各自的任務進度。" action="新增角色" onAction={() => setDraft({ ...emptyCharacter, id: makeId() })} />
    {draft && <Editor title={state.characters.some(item => item.id === draft.id) ? '編輯角色' : '新增角色'} onSave={save} cancel={() => setDraft(null)}>
      <Field label="角色名稱"><input required autoFocus maxLength={80} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field>
      <Field label="等級"><input type="number" min={1} max={999} step={1} required value={Number.isNaN(draft.level) ? '' : draft.level} onChange={event => setDraft({ ...draft, level: event.target.valueAsNumber })} /></Field>
      <Field label="伺服器"><input maxLength={80} value={draft.server} onChange={event => setDraft({ ...draft, server: event.target.value })} /></Field>
      <Field label="職業體系"><input maxLength={80} value={draft.jobFamily} onChange={event => setDraft({ ...draft, jobFamily: event.target.value })} /></Field>
      <Field label="職業"><input maxLength={80} value={draft.job} onChange={event => setDraft({ ...draft, job: event.target.value })} /></Field>
      <Field label="目前轉職"><input maxLength={80} value={draft.advancement} onChange={event => setDraft({ ...draft, advancement: event.target.value })} /></Field>
      <Field label="楓幣持有量"><input type="number" min={0} max={Number.MAX_SAFE_INTEGER} step={1} value={Number.isNaN(draft.mesos) ? '' : draft.mesos} onChange={event => setDraft({ ...draft, mesos: event.target.value ? event.target.valueAsNumber : 0 })} /></Field>
      <Field label="目前裝備" wide><textarea rows={2} value={draft.equipment} onChange={event => setDraft({ ...draft, equipment: event.target.value })} /></Field>
      <Field label="技能配點" wide><textarea rows={2} value={draft.skills} onChange={event => setDraft({ ...draft, skills: event.target.value })} /></Field>
      <Field label="養成目標" wide><textarea rows={2} value={draft.goal} onChange={event => setDraft({ ...draft, goal: event.target.value })} /></Field>
      <Field label="備註" wide><textarea rows={3} value={draft.notes} onChange={event => setDraft({ ...draft, notes: event.target.value })} /></Field>
    </Editor>}
    {state.characters.length === 0 ? <Empty>還沒有角色。新增角色後即可追蹤個別任務。</Empty>
      : <ul className="tracker-list">{state.characters.map(character =>
        <li key={character.id} className="tracker-card">
          <div className="tracker-item-icon"><UserRound size={22} /></div>
          <div className="tracker-item-text">
            <div className="tracker-item-title"><h2>{character.name}</h2>{active?.id === character.id && <span className="tracker-badge">使用中</span>}</div>
            <p>{[`Lv. ${character.level}`, character.jobFamily, character.job, character.advancement, character.server].filter(Boolean).join(' · ')}</p>
            <p>楓幣 {character.mesos.toLocaleString('zh-TW')}</p>
            {character.equipment && <p className="tracker-notes">裝備 {character.equipment}</p>}
            {character.skills && <p className="tracker-notes">技能配點 {character.skills}</p>}
            {character.goal && <p className="tracker-notes">養成目標 {character.goal}</p>}
            {character.notes && <p className="tracker-notes">{character.notes}</p>}
          </div>
          <div className="tracker-actions">
            {active?.id !== character.id && <button type="button" onClick={() => setState(previous => ({ ...previous, activeCharacterId: character.id }))}>切換角色</button>}
            <IconButton label={`編輯 ${character.name}`} onClick={() => setDraft(character)}><Pencil size={16} /></IconButton>
            <IconButton label={`刪除 ${character.name}`} onClick={() => remove(character)}><Trash2 size={16} /></IconButton>
          </div>
        </li>
      )}</ul>}
  </>
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return <button className="tracker-icon-button" type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label}>{children}</button>
}

function TaskPage({ frequency }: { frequency: Frequency }) {
  const { state, setState, now } = useTracker()
  const [draft, setDraft] = useState<Task | null>(null)
  const [dragged, setDragged] = useState('')
  const [formError, setFormError] = useState('')
  const tasks = state.tasks.filter(task => task.frequency === frequency)
  const available = tasks.filter(task => isTaskAvailable(state, task, now))
  const doneCount = available.filter(task => isTaskDone(state, task, now)).length
  const completionRate = available.length ? Math.round(doneCount * 100 / available.length) : 0
  const history = state.completions.filter(entry => entry.frequency === frequency)
  const selectedId = getActiveCharacter(state)?.id ?? null

  function applyToSelected(previous: TrackerState, update: (state: TrackerState) => TrackerState) {
    if (selectedId && !previous.characters.some(character => character.id === selectedId)) return previous
    const tracking = { ...previous, characters: selectedId ? previous.characters : [], activeCharacterId: selectedId }
    return { ...previous, completions: update(tracking).completions }
  }

  const open = (task: Task) => {
    setFormError('')
    setDraft(task)
  }
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft?.name.trim()) return
    if (draft.minLevel && draft.maxLevel && draft.minLevel > draft.maxLevel) {
      setFormError('最高適用等級須大於或等於最低適用等級。')
      return
    }
    const task = { ...draft, name: draft.name.trim(), reward: draft.reward.trim(), conditions: draft.conditions.trim(), job: draft.job?.trim() }
    setState(previous => ({ ...previous, tasks: saveItem(previous.tasks, task) }))
    setDraft(null)
  }
  const remove = (task: Task) => {
    if (!window.confirm(`確定刪除「${task.name}」？已完成的任務紀錄會保留。`)) return
    setState(previous => ({ ...previous, tasks: previous.tasks.filter(item => item.id !== task.id) }))
    if (draft?.id === task.id) setDraft(null)
  }
  const clear = () => {
    if (!window.confirm(`確定清除本期${periods[frequency]}任務勾選？此操作包含目前角色及帳號共用任務，已完成的紀錄會保留。`)) return
    const changedAt = new Date()
    setState(previous => applyToSelected(previous, current => resetProgress(current, frequency, changedAt)))
  }

  function checkTask(task: Task, checked: boolean) {
    const changedAt = new Date()
    setState(previous => applyToSelected(previous, current => {
      const latest = current.tasks.find(item => item.id === task.id)
      if (!latest || isTaskDone(current, latest, changedAt) === checked) return current
      return toggleTask(current, latest, changedAt)
    }))
  }

  return <>
    <Heading title={`${periods[frequency]}任務`} subtitle="依各任務設定的台北時間重置，保留過往週期完成紀錄。" action="新增任務" onAction={() => open({ ...emptyTask(frequency), id: makeId() })} />
    <div className="tracker-toolbar">
      <CharacterPicker />
      <span className="tracker-progress">完成 {doneCount} / {available.length}（{completionRate}%）</span>
      <button type="button" onClick={clear} disabled={doneCount === 0}><RotateCcw size={16} />清除本期進度</button>
    </div>
    <progress className="tracker-meter" aria-label={`${periods[frequency]}完成率`} value={completionRate} max={100} />
    {draft && <Editor title={tasks.some(task => task.id === draft.id) ? '編輯任務' : '新增任務'} onSave={save} cancel={() => setDraft(null)}>
      <Field label="任務名稱" wide><input required autoFocus maxLength={120} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field>
      <Field label="進度範圍"><select value={draft.scope} onChange={event => setDraft({ ...draft, scope: event.target.value as Task['scope'] })}><option value="character">各角色分開</option><option value="shared">帳號共用</option></select></Field>
      <Field label="任務分類"><select value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as Category })}>{categories.map(category => <option key={category}>{category}</option>)}</select></Field>
      <Field label="優先度"><select value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value as Priority })}>{Object.entries(priorityLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      {frequency === 'weekly' && <Field label="每週重置日"><select value={draft.resetDay} onChange={event => setDraft({ ...draft, resetDay: Number(event.target.value) })}>{dayNames.map((name, day) => <option key={name} value={day}>{name}</option>)}</select></Field>}
      <Field label="重置時間（台北）"><input type="time" required step={60} value={draft.resetTime} onChange={event => setDraft({ ...draft, resetTime: event.target.value })} /></Field>
      <Field label="獎勵"><input value={draft.reward} onChange={event => setDraft({ ...draft, reward: event.target.value })} /></Field>
      <Field label="最低適用等級"><input type="number" min={1} max={999} value={draft.minLevel ?? ''} onChange={event => setDraft({ ...draft, minLevel: event.target.value ? event.target.valueAsNumber : undefined })} /></Field>
      <Field label="最高適用等級"><input type="number" min={1} max={999} value={draft.maxLevel ?? ''} onChange={event => setDraft({ ...draft, maxLevel: event.target.value ? event.target.valueAsNumber : undefined })} /></Field>
      <Field label="適用職業（可用頓號分隔）"><input value={draft.job ?? ''} onChange={event => setDraft({ ...draft, job: event.target.value })} /></Field>
      <Field label="條件與備註" wide><textarea rows={2} value={draft.conditions} onChange={event => setDraft({ ...draft, conditions: event.target.value })} /></Field>
      {formError && <p className="tracker-warning tracker-wide" role="alert">{formError}</p>}
    </Editor>}
    {tasks.length === 0 ? <Empty>這裡還沒有任務。新增任務即可開始追蹤。</Empty>
      : <ul className="tracker-list">{tasks.map((task, position) => {
        const done = isTaskDone(state, task, now)
        const eligible = isTaskAvailable(state, task, now)
        return <li key={task.id} className={`tracker-card ${dragged === task.id ? 'tracker-dragging' : ''}`}
          onDragOver={event => { if (dragged) event.preventDefault() }}
          onDrop={event => {
            event.preventDefault()
            if (dragged) setState(previous => ({ ...previous, tasks: placeTask(previous.tasks, dragged, task.id) }))
            setDragged('')
          }}>
          <label className="tracker-checkbox"><input type="checkbox" checked={done} disabled={!eligible} aria-label={`${task.name} 完成`} title={eligible ? undefined : '目前角色或活動期間未符合任務條件'} onChange={event => checkTask(task, event.target.checked)} /></label>
          <div className="tracker-item-text">
            <div className="tracker-item-title"><h2>{task.name}</h2><span className={`tracker-badge tracker-priority-${task.priority}`}>{priorityLabels[task.priority]}優先</span><span className="tracker-badge tracker-muted">{task.scope === 'shared' ? '帳號共用' : '個別角色'}</span><span className="tracker-badge tracker-muted">{task.category}</span></div>
            {eligible ? <p className="tracker-clock"><Clock3 size={14} />下次重置 {taipeiDateTime.format(getNextReset(task, now))}</p> : <p>目前角色或活動期間未符合任務條件。</p>}
            {(task.minLevel || task.maxLevel) && <p>適用等級 {task.maxLevel ? `${task.minLevel ?? 1}–${task.maxLevel}` : `${task.minLevel} 以上`}</p>}
            {task.job && <p>適用職業 {task.job}</p>}
            {task.reward && <p className="tracker-notes">獎勵 {task.reward}</p>}
            {task.conditions && <p className="tracker-notes">條件 {task.conditions}</p>}
            <Source url={task.source} />
          </div>
          <div className="tracker-actions">
            <span className="tracker-drag" draggable title="拖曳調整順序" aria-hidden="true" onDragStart={event => {
              event.dataTransfer.setData('text/plain', task.id)
              event.dataTransfer.effectAllowed = 'move'
              setDragged(task.id)
            }} onDragEnd={() => setDragged('')}><GripVertical size={17} /></span>
            <IconButton label={`上移 ${task.name}`} disabled={position === 0} onClick={() => setState(previous => ({ ...previous, tasks: moveTask(previous.tasks, task.id, -1) }))}><ArrowUp size={16} /></IconButton>
            <IconButton label={`下移 ${task.name}`} disabled={position === tasks.length - 1} onClick={() => setState(previous => ({ ...previous, tasks: moveTask(previous.tasks, task.id, 1) }))}><ArrowDown size={16} /></IconButton>
            <IconButton label={`編輯 ${task.name}`} onClick={() => open(task)}><Pencil size={16} /></IconButton>
            <IconButton label={`刪除 ${task.name}`} onClick={() => remove(task)}><Trash2 size={16} /></IconButton>
          </div>
        </li>
      })}</ul>}
    <details className="tracker-history">
      <summary>完成紀錄 <span>（{history.length} 筆）</span></summary>
      {history.length ? <ul>{history.map((entry, index) => <li key={`${entry.taskId}-${entry.owner}-${entry.checkedAt}-${index}`}><strong>{entry.taskName}</strong><span>{entry.ownerName} · 週期起算 {entry.period}</span><time dateTime={entry.checkedAt}>{taipeiDateTime.format(new Date(entry.checkedAt))}</time>{entry.clearedAt && <span>已清除本期勾選</span>}</li>)}</ul> : <p>目前沒有完成紀錄。</p>}
    </details>
  </>
}

function RecordsPage({ page }: { page: 'events' | 'codes' }) {
  const { state, setState, now } = useTracker()
  const [draft, setDraft] = useState<GameEvent | GameCode | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [formError, setFormError] = useState('')
  const [eventFilter, setEventFilter] = useState('全部')
  const [codeFilter, setCodeFilter] = useState('待兌換')
  const isEvent = page === 'events'
  const items = isEvent ? state.events : state.codes
  const title = isEvent ? '限時活動' : '免費兌換序號'
  const itemLabel = isEvent ? '活動' : '序號'
  const validCodes = state.codes.filter(code => !isExpired(code.end, now, code.endTime))
  const activeCodes = validCodes.filter(code => !code.redeemed)
  const expiredCodes = state.codes.filter(code => isExpired(code.end, now, code.endTime))
  const redeemedCodes = state.codes.filter(code => code.redeemed)
  const currentEvents = state.events.filter(event => eventStatus(event, now) !== '已結束')
  const pastEvents = state.events.filter(event => eventStatus(event, now) === '已結束')

  const open = (record: GameEvent | GameCode) => {
    setFormError('')
    setDraft(record)
  }
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft) return
    if ('name' in draft) {
      if (!draft.name.trim()) return
      if (draft.start && draft.end && `${draft.start}T${draft.startTime || '00:00'}` > `${draft.end}T${draft.endTime || '23:59'}`) {
        setFormError('結束時間必須在開始時間之後。')
        return
      }
      const record = { ...draft, name: draft.name.trim(), reward: draft.reward.trim(), notes: draft.notes.trim() }
      setState(previous => ({ ...previous, events: saveItem(previous.events, record) }))
    } else {
      if (!draft.code.trim()) return
      if (state.codes.some(item => item.id !== draft.id && item.code.toUpperCase() === draft.code.trim().toUpperCase())) {
        setFormError('這組序號已存在。')
        return
      }
      const record = { ...draft, code: draft.code.trim(), reward: draft.reward.trim(), notes: draft.notes.trim(), released: draft.released || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date()) }
      setState(previous => ({ ...previous, codes: saveItem(previous.codes, record) }))
      if (!draft.released) setCopyStatus(`已新增序號 ${record.code}。`)
    }
    setDraft(null)
  }
  const remove = (record: GameEvent | GameCode) => {
    if (!window.confirm(`確定刪除「${'name' in record ? record.name : record.code}」？`)) return
    if ('name' in record) {
      setState(previous => ({ ...previous, events: previous.events.filter(item => item.id !== record.id) }))
    } else {
      setState(previous => ({ ...previous, codes: previous.codes.filter(item => item.id !== record.id) }))
    }
    if (draft?.id === record.id) setDraft(null)
  }
  const copy = async (codes: string[]) => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'))
      setCopyStatus(codes.length === 1 ? `已複製 ${codes[0]}` : `已複製 ${codes.length} 組有效序號`)
    } catch {
      setCopyStatus('無法存取剪貼簿，請選取序號後手動複製。')
    }
  }
  const resetRedemptions = () => {
    if (!window.confirm('確定清除所有序號的兌換標記？序號資料會保留。')) return
    setState(previous => ({ ...previous, codes: previous.codes.map(code => ({ ...code, redeemed: false })) }))
  }
  const addToDaily = (record: GameEvent) => {
    const id = `daily-${record.id}`
    setState(previous => {
      if (previous.tasks.some(task => task.eventId === record.id)) return previous
      const template = record.dailyTask ?? {
        ...emptyTask('daily'),
        name: record.name,
        category: '限時活動' as const,
        reward: record.reward,
        conditions: record.conditions ?? '',
        source: record.source,
      }
      return { ...previous, tasks: [...previous.tasks, { ...template, id, eventId: record.id }] }
    })
    setCopyStatus(`已將「${record.name}」加入每日任務。`)
  }

  const renderRecord = (record: GameEvent | GameCode) => {
    const event = 'name' in record
    const name = event ? record.name : record.code
    const expired = isExpired(record.end, now, record.endTime)
    const status = event ? eventStatus(record, now) : expired ? '已過期' : record.redeemed ? '已兌換' : '未兌換'
    const badgeStyle = expired || (event && status === '尚未開始') ? 'tracker-muted' : ''
    const dueAt = getEndAt(record.end, record.endTime)
    const remaining = !expired && Number.isFinite(dueAt) ? countdown(dueAt - now.getTime()) : ''
    const added = event && state.tasks.some(task => task.eventId === record.id)
    const recentlyAdded = !event && record.released && !isExpired(record.released, new Date(now.getTime() - 7 * 86_400_000))
    return <li key={record.id} className="tracker-card">
      <div className="tracker-item-icon">{event ? <CalendarClock size={22} /> : <Clipboard size={22} />}</div>
      <div className="tracker-item-text">
        <div className="tracker-item-title"><h2>{name}</h2><span className={`tracker-badge ${badgeStyle}`}>{status}</span>
          {recentlyAdded && <span className="tracker-badge">近期新增</span>}
          {!event && record.redeemed && expired && <span className="tracker-badge tracker-muted">已兌換</span>}
        </div>
        {event && record.start && <p>開始 {record.start}{record.startTime && ` ${record.startTime}`}</p>}
        {record.end && <p>{event ? '結束' : '到期'} {record.end}{record.endTime && ` ${record.endTime}`}{event && record.endLabel && ` ${record.endLabel}`}</p>}
        {remaining && (!event || !record.endLabel) && <p className="tracker-clock"><Clock3 size={14} />剩餘 {remaining}</p>}
        {event && record.endLabel && !expired && <p>截止時間依官方維護公告。</p>}
        {event && record.conditions && <p className="tracker-notes">參加條件 {record.conditions}</p>}
        {event && record.steps && <p className="tracker-notes">活動流程 {record.steps}</p>}
        {record.reward && <p className="tracker-notes">獎勵 {record.reward}</p>}
        {event && record.limits && <p className="tracker-notes">領取限制 {record.limits}</p>}
        {record.notes && <p className="tracker-notes">{record.notes}</p>}
        {event && record.verified && <p>最後確認 {record.verified}</p>}
        <div className="tracker-actions"><Source url={record.source} />{!event && <Source url={record.expirySource}>官方期限公告</Source>}</div>
      </div>
      <div className="tracker-actions">
        {event && !expired && <button type="button" disabled={added} onClick={() => addToDaily(record)}>{added ? '已加入每日任務' : '加入每日任務'}</button>}
        {!event && <>
          <label className="tracker-redemption"><input type="checkbox" aria-label={`${name} 已兌換`} checked={record.redeemed} onChange={change => {
            const redeemed = change.target.checked
            setState(previous => ({ ...previous, codes: previous.codes.map(item => item.id === record.id ? { ...item, redeemed } : item) }))
          }} />已兌換</label>
          <IconButton label={`複製 ${name}`} onClick={() => void copy([name])}><Clipboard size={16} /></IconButton>
        </>}
        <IconButton label={`編輯 ${name}`} onClick={() => open(record)}><Pencil size={16} /></IconButton>
        <IconButton label={`刪除 ${name}`} onClick={() => remove(record)}><Trash2 size={16} /></IconButton>
      </div>
    </li>
  }
  const displayed = isEvent
    ? currentEvents.filter(event => eventFilter === '全部' || eventFilter === eventStatus(event, now))
    : codeFilter === '已兌換' ? redeemedCodes : codeFilter === '已過期' ? expiredCodes : activeCodes

  return <>
    <Heading title={title} subtitle={isEvent ? '查看活動期限與領取條件，也能加入每日任務。時間以台北時間為準。' : '兌換標記由所有角色共用，並保存在此瀏覽器。'} action={`新增${itemLabel}`} onAction={() => open(isEvent ? { ...emptyEvent, id: makeId() } : { ...emptyCode, id: makeId() })} />
    <div className="tracker-toolbar">
      {isEvent ? <label className="tracker-picker">活動狀態<select value={eventFilter} onChange={event => setEventFilter(event.target.value)}>
        {['全部', '進行中', '尚未開始', '即將結束'].map(status => <option key={status}>{status}</option>)}
      </select></label> : <>
        <label className="tracker-picker">序號狀態<select value={codeFilter} onChange={event => setCodeFilter(event.target.value)}>
          <option value="待兌換">待兌換（{activeCodes.length}）</option>
          <option value="已兌換">已兌換（{redeemedCodes.length}）</option>
          <option value="已過期">已過期（{expiredCodes.length}）</option>
        </select></label>
        <button type="button" disabled={!validCodes.length} onClick={() => void copy(validCodes.map(code => code.code))}><Clipboard size={16} />複製全部有效序號</button>
        <button type="button" disabled={!redeemedCodes.length} onClick={resetRedemptions}><RotateCcw size={16} />重置兌換紀錄</button>
      </>}
    </div>
    {draft && <Editor title={`${items.some(item => item.id === draft.id) ? '編輯' : '新增'}${itemLabel}`} onSave={save} cancel={() => setDraft(null)}>
      {'name' in draft ? <>
        <Field label="活動名稱" wide><input required autoFocus maxLength={120} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field>
        <Field label="開始日期"><input type="date" value={draft.start} onChange={event => setDraft({ ...draft, start: event.target.value })} /></Field>
        <Field label="開始時間"><input type="time" value={draft.startTime ?? ''} onChange={event => setDraft({ ...draft, startTime: event.target.value })} /></Field>
      </> : <Field label="序號" wide><input required autoFocus maxLength={200} value={draft.code} onChange={event => setDraft({ ...draft, code: event.target.value })} /></Field>}
      <Field label={isEvent ? '結束日期' : '到期日期'}><input type="date" value={draft.end} onChange={event => setDraft({ ...draft, end: event.target.value })} /></Field>
      <Field label={isEvent ? '結束時間' : '到期時間'}><input type="time" value={draft.endTime ?? ''} onChange={event => setDraft({ ...draft, endTime: event.target.value, ...('name' in draft && event.target.value ? { endLabel: undefined } : {}) })} /></Field>
      {'name' in draft && <>
        <Field label="參加條件" wide><textarea rows={2} value={draft.conditions ?? ''} onChange={event => setDraft({ ...draft, conditions: event.target.value })} /></Field>
        <Field label="活動流程" wide><textarea rows={2} value={draft.steps ?? ''} onChange={event => setDraft({ ...draft, steps: event.target.value })} /></Field>
        <Field label="領取限制"><input value={draft.limits ?? ''} onChange={event => setDraft({ ...draft, limits: event.target.value })} /></Field>
        <Field label="最後確認日期"><input type="date" value={draft.verified ?? ''} onChange={event => setDraft({ ...draft, verified: event.target.value })} /></Field>
      </>}
      <Field label="官方網址（HTTPS）"><input type="url" pattern="https://.+" value={draft.source ?? ''} onChange={event => setDraft({ ...draft, source: event.target.value })} /></Field>
      <Field label="獎勵"><input value={draft.reward} onChange={event => setDraft({ ...draft, reward: event.target.value })} /></Field>
      <Field label="備註" wide><textarea rows={3} value={draft.notes} onChange={event => setDraft({ ...draft, notes: event.target.value })} /></Field>
      {formError && <p className="tracker-warning tracker-wide" role="alert">{formError}</p>}
    </Editor>}
    {copyStatus && <p className="tracker-status" role="status">{copyStatus}</p>}
    {displayed.length === 0 ? <Empty>目前沒有符合狀態的{itemLabel}。</Empty>
      : <ul className="tracker-list">{displayed.map(renderRecord)}</ul>}
    {isEvent && <details className="tracker-history tracker-record-history">
      <summary>已結束活動 <span>（{pastEvents.length}）</span></summary>
      {pastEvents.length ? <ul className="tracker-list">{pastEvents.map(renderRecord)}</ul> : <p>目前沒有已結束活動。</p>}
    </details>}
  </>
}

function countdown(milliseconds: number): string {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days) return `${days} 天 ${hours} 小時`
  if (hours) return `${hours} 小時 ${minutes % 60} 分鐘`
  return minutes ? `${minutes} 分鐘` : '不到 1 分鐘'
}

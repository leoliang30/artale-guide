import { officialCodes, officialEvents, officialTasks } from './seed'

export type Frequency = 'daily' | 'weekly'
export type Priority = 'high' | 'normal' | 'low'
export const categories = ['每日必做', '每日選做', '每週任務', '限時活動', '打王副本', '角色養成', '自訂任務'] as const
export type Category = typeof categories[number]

export interface Character {
  id: string
  name: string
  level: number
  job: string
  jobFamily: string
  advancement: string
  server: string
  mesos: number
  equipment: string
  skills: string
  goal: string
  notes: string
}

export interface Task {
  id: string
  name: string
  frequency: Frequency
  scope: 'character' | 'shared'
  priority: Priority
  reward: string
  conditions: string
  resetTime: string
  resetDay: number
  category: Category
  minLevel?: number
  maxLevel?: number
  job?: string
  eventId?: string
  source?: string
}

export interface Completion {
  taskId: string
  taskName: string
  frequency: Frequency
  period: string
  owner: string
  ownerName: string
  checkedAt: string
  clearedAt?: string
}

export interface GameEvent {
  id: string
  name: string
  start: string
  end: string
  reward: string
  notes: string
  conditions?: string
  steps?: string
  limits?: string
  startTime?: string
  endTime?: string
  endLabel?: string
  verified?: string
  source?: string
  dailyTask?: Omit<Task, 'id' | 'eventId'>
}

export interface GameCode {
  id: string
  code: string
  end: string
  reward: string
  notes: string
  redeemed: boolean
  endTime?: string
  released?: string
  source?: string
  expirySource?: string
}

export interface TrackerState {
  characters: Character[]
  activeCharacterId: string | null
  tasks: Task[]
  completions: Completion[]
  events: GameEvent[]
  codes: GameCode[]
}

export const STORAGE_KEY = 'artale-guide:tracker:v1'
const TAIPEI_OFFSET = 8 * 60 * 60 * 1000
const DAY = 24 * 60 * 60 * 1000

export const emptyCharacter: Omit<Character, 'id'> = {
  name: '', level: 1, job: '', jobFamily: '', advancement: '', server: '', mesos: 0, equipment: '', skills: '', goal: '', notes: '',
}
export const emptyEvent: Omit<GameEvent, 'id'> = { name: '', start: '', end: '', reward: '', notes: '' }
export const emptyCode: Omit<GameCode, 'id'> = { code: '', end: '', reward: '', notes: '', redeemed: false }
export const emptyTask = (frequency: Frequency): Omit<Task, 'id'> => ({
  name: '', frequency, scope: 'character', priority: 'normal', reward: '', conditions: '', resetTime: '00:00', resetDay: 1, category: '自訂任務',
})

export function createState(): TrackerState {
  return { characters: [], activeCharacterId: null, tasks: [], completions: [], events: [], codes: [] }
}

export function createGuestState(): TrackerState {
  return { ...createState(), events: [...officialEvents], codes: [...officialCodes], tasks: [...officialTasks] }
}

export function readState(raw: string | null): TrackerState {
  if (!raw) return createGuestState()
  try {
    const data = JSON.parse(raw) as Partial<TrackerState> | null
    if (!data) return createGuestState()
    return {
      characters: Array.isArray(data.characters) ? data.characters.map(character => ({ ...emptyCharacter, ...character })) : [],
      activeCharacterId: typeof data.activeCharacterId === 'string' ? data.activeCharacterId : null,
      tasks: Array.isArray(data.tasks) ? data.tasks.map(task => ({ ...emptyTask(task.frequency), ...task })) : [],
      completions: Array.isArray(data.completions) ? data.completions : [],
      events: Array.isArray(data.events) ? data.events : [],
      codes: Array.isArray(data.codes) ? data.codes : [],
    }
  } catch {
    return createGuestState()
  }
}

export function getActiveCharacter(state: TrackerState): Character | undefined {
  return state.characters.find(character => character.id === state.activeCharacterId) ?? state.characters[0]
}

export function getPeriod(task: Pick<Task, 'frequency' | 'resetTime' | 'resetDay'>, now: Date): string {
  const [hours, minutes] = task.resetTime.split(':').map(Number)
  const shifted = new Date(now.getTime() + TAIPEI_OFFSET - (hours * 60 + minutes) * 60_000)
  if (task.frequency === 'weekly') {
    const sinceReset = (shifted.getUTCDay() - task.resetDay + 7) % 7
    shifted.setUTCDate(shifted.getUTCDate() - sinceReset)
  }
  return shifted.toISOString().slice(0, 10)
}

export function getNextReset(task: Task, now: Date): Date {
  const taipeiStart = Date.parse(`${getPeriod(task, now)}T${task.resetTime}:00+08:00`)
  return new Date(taipeiStart + (task.frequency === 'weekly' ? 7 : 1) * DAY)
}

export function getTaskOwner(task: Task, character?: Character): string | undefined {
  return task.scope === 'shared' ? 'shared' : character?.id
}

export function isTaskDone(state: TrackerState, task: Task, now: Date, character = getActiveCharacter(state)): boolean {
  const owner = getTaskOwner(task, character)
  if (!owner) return false
  const period = getPeriod(task, now)
  return state.completions.some(entry => !entry.clearedAt && entry.taskId === task.id && entry.owner === owner && entry.period === period)
}

export function toggleTask(state: TrackerState, task: Task, now: Date): TrackerState {
  const character = getActiveCharacter(state)
  const owner = getTaskOwner(task, character)
  if (!owner || !isTaskAvailable(state, task, now, character)) return state
  const period = getPeriod(task, now)
  if (isTaskDone(state, task, now, character)) {
    return { ...state, completions: state.completions.filter(entry => entry.clearedAt || entry.taskId !== task.id || entry.owner !== owner || entry.period !== period) }
  }
  const entry: Completion = {
    taskId: task.id,
    taskName: task.name,
    frequency: task.frequency,
    period,
    owner,
    ownerName: task.scope === 'shared' ? '帳號共用' : (character?.name ?? ''),
    checkedAt: now.toISOString(),
  }
  return { ...state, completions: [entry, ...state.completions] }
}

export function resetProgress(state: TrackerState, frequency: Frequency, now: Date): TrackerState {
  const activeCharacter = getActiveCharacter(state)
  const currentTasks = state.tasks.filter(task => task.frequency === frequency)
  const clearedAt = now.toISOString()
  const completions = state.completions.map(entry => {
    const task = currentTasks.find(item => item.id === entry.taskId)
    if (entry.clearedAt || !task || entry.owner !== getTaskOwner(task, activeCharacter) || entry.period !== getPeriod(task, now)) return entry
    return { ...entry, clearedAt }
  })
  return { ...state, completions }
}

export function moveTask(tasks: Task[], id: string, direction: -1 | 1): Task[] {
  const position = tasks.findIndex(task => task.id === id)
  if (position < 0) return tasks
  const frequency = tasks[position].frequency
  let otherPosition = position + direction
  while (otherPosition >= 0 && otherPosition < tasks.length && tasks[otherPosition].frequency !== frequency) {
    otherPosition += direction
  }
  if (otherPosition < 0 || otherPosition >= tasks.length) return tasks
  return tasks.map((task, index) => index === position ? tasks[otherPosition] : index === otherPosition ? tasks[position] : task)
}

export function placeTask(tasks: Task[], id: string, targetId: string): Task[] {
  const source = tasks.find(task => task.id === id)
  const target = tasks.find(task => task.id === targetId)
  if (!source || !target || source.id === target.id || source.frequency !== target.frequency) return tasks
  const current = tasks.filter(task => task.frequency === source.frequency)
  const targetPosition = current.indexOf(target)
  const ordered = current.filter(task => task.id !== id)
  ordered.splice(targetPosition, 0, source)
  let position = 0
  return tasks.map(task => task.frequency === source.frequency ? ordered[position++] : task)
}

export function saveItem<T extends { id: string }>(items: T[], item: T): T[] {
  return items.some(value => value.id === item.id) ? items.map(value => value.id === item.id ? item : value) : [...items, item]
}

export function getEndAt(date: string, time?: string): number {
  if (!date) return NaN
  const timestamp = Date.parse(`${date}T${time || '00:00'}:00+08:00`)
  return timestamp + (time ? 60_000 : DAY)
}

export function isExpired(date: string, now: Date, time?: string): boolean {
  return now.getTime() >= getEndAt(date, time)
}

export function eventStatus(event: GameEvent, now: Date): '尚未開始' | '進行中' | '即將結束' | '已結束' {
  if (isExpired(event.end, now, event.endTime)) return '已結束'
  if (event.start && now.getTime() < Date.parse(`${event.start}T${event.startTime || '00:00'}:00+08:00`)) return '尚未開始'
  if (getEndAt(event.end, event.endTime) - now.getTime() <= 7 * DAY) return '即將結束'
  return '進行中'
}

export function isTaskAvailable(state: TrackerState, task: Task, now: Date, character = getActiveCharacter(state)): boolean {
  if (!getTaskOwner(task, character)) return false
  if (task.minLevel && (!character || character.level < task.minLevel)) return false
  if (task.maxLevel && (!character || character.level > task.maxLevel)) return false
  if (task.job && (!character || !task.job.split(/[,、，]/).map(value => value.trim()).some(value => value === character.job || value === character.jobFamily))) return false
  if (!task.eventId) return true
  const event = state.events.find(record => record.id === task.eventId)
  if (!event) return false
  const status = eventStatus(event, now)
  return status === '進行中' || status === '即將結束'
}

export const priorityLabels: Record<Priority, string> = { high: '高', normal: '一般', low: '低' }

export function getDashboard(state: TrackerState, now: Date) {
  const activeCharacter = getActiveCharacter(state)
  const availableTasks = state.tasks.filter(task => isTaskAvailable(state, task, now, activeCharacter))
  const daily = availableTasks.filter(task => task.frequency === 'daily')
  const weekly = availableTasks.filter(task => task.frequency === 'weekly')
  const priorities: Priority[] = ['high', 'normal', 'low']
  const pendingTasks = priorities.flatMap(priority => availableTasks.filter(task => task.priority === priority && !isTaskDone(state, task, now)).map(({ id, name, frequency }) => ({ id, name, frequency })))
  const nextReset = (tasks: Task[]) => tasks.length ? new Date(Math.min(...tasks.map(task => getNextReset(task, now).getTime()))).toISOString() : undefined
  const nextEvent = state.events
    .filter(event => event.end && ['進行中', '即將結束'].includes(eventStatus(event, now)))
    .sort((first, second) => getEndAt(first.end, first.endTime) - getEndAt(second.end, second.endTime))[0]
  const latestCode = state.codes
    .filter(code => !code.redeemed && !isExpired(code.end, now, code.endTime))
    .sort((first, second) => (second.released ?? '').localeCompare(first.released ?? ''))[0]
  return {
    name: activeCharacter?.name ?? '尚未建立角色',
    level: activeCharacter?.level ?? 0,
    job: activeCharacter?.job ?? '',
    dailyDone: daily.filter(task => isTaskDone(state, task, now)).length,
    dailyTotal: daily.length,
    weeklyDone: weekly.filter(task => isTaskDone(state, task, now)).length,
    weeklyTotal: weekly.length,
    pending: pendingTasks.map(task => task.name),
    pendingTasks,
    dailyResetAt: nextReset(daily),
    weeklyResetAt: nextReset(weekly),
    event: nextEvent ? {
      title: nextEvent.name,
      endDate: nextEvent.end,
      endLabel: `${nextEvent.end} ${nextEvent.endLabel || nextEvent.endTime || '當日截止'}`,
      endAt: nextEvent.endLabel ? undefined : new Date(getEndAt(nextEvent.end, nextEvent.endTime)).toISOString(),
    } : undefined,
    code: latestCode ? {
      code: latestCode.code,
      expiresAt: latestCode.end ? new Date(getEndAt(latestCode.end, latestCode.endTime)).toISOString() : undefined,
      endLabel: latestCode.end ? `${latestCode.end} ${latestCode.endTime || '當日有效'}` : undefined,
    } : undefined,
  }
}

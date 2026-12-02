import { categories, createGuestState, readState } from '../tracker/model'
import type { TrackerState } from '../tracker/model'

export const sections = {
  characters: 'characters', tasks: 'taskTemplates', completions: 'taskCompletions',
  events: 'events', codes: 'redemptionRecords',
} as const

export type Section = keyof typeof sections
export const sectionNames = Object.keys(sections) as Section[]
const sectionLimit = 180_000
export const cloudSizeError = '資料超過雲端存檔容量。裝置上的資料仍保留，可先匯出備份。'
export const cloudFormatError = '存檔格式有誤。請先匯出或保留原檔供檢查。'

const text = (max: number) => (value: unknown) => typeof value === 'string' && value.length <= max
const oneOf = (values: readonly string[]) => (value: unknown) => typeof value === 'string' && values.includes(value)
const integer = (min: number, max: number) => (value: unknown) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max
const id = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
const date = (value: unknown) => value === '' || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
const time = (value: unknown) => typeof value === 'string' && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)
const optionalTime = (value: unknown) => value === '' || time(value)
const dateTime = (value: unknown) => typeof value === 'string' && value.length <= 32 && Number.isFinite(Date.parse(value))
const flag = (value: unknown) => typeof value === 'boolean'
const detail = text(sectionLimit)
const label = text(500)
const source = text(2_000)
type Predicate = (value: unknown) => boolean

function object(value: unknown, required: Record<string, Predicate>, optional: Record<string, Predicate> = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const data = value as Record<string, unknown>
  return Object.keys(required).every(key => Object.hasOwn(data, key) && required[key](data[key]))
    && Object.keys(data).every(key => Object.hasOwn(required, key) || (Object.hasOwn(optional, key) && optional[key](data[key])))
}

const task = {
  name: label, frequency: oneOf(['daily', 'weekly']), scope: oneOf(['character', 'shared']),
  priority: oneOf(['high', 'normal', 'low']), reward: detail, conditions: detail, resetTime: time,
  resetDay: integer(0, 6), category: oneOf(categories),
}
const taskOptions = { minLevel: integer(0, 999), maxLevel: integer(0, 999), job: label, source }
const validators: Record<Section, Predicate> = {
  characters: value => object(value, {
    id, name: label, level: integer(1, 999), job: label, jobFamily: label, advancement: label, server: label,
    mesos: integer(0, Number.MAX_SAFE_INTEGER), equipment: detail, skills: detail, goal: detail, notes: detail,
  }),
  tasks: value => object(value, { id, ...task }, { ...taskOptions, eventId: id }),
  completions: value => object(value, {
    taskId: id, taskName: label, frequency: task.frequency, period: date, owner: id, ownerName: label, checkedAt: dateTime,
  }, { clearedAt: dateTime }),
  events: value => object(value, { id, name: label, start: date, end: date, reward: detail, notes: detail }, {
    conditions: detail, steps: detail, limits: detail, startTime: optionalTime, endTime: optionalTime, endLabel: label, verified: date,
    source, dailyTask: value => object(value, task, taskOptions),
  }),
  codes: value => object(value, { id, code: label, end: date, reward: detail, notes: detail, redeemed: flag }, {
    endTime: optionalTime, released: date, source, expirySource: source,
  }),
}

export function decodeSection<Key extends Section>(key: Key, raw: string): TrackerState[Key] {
  if (typeof raw !== 'string' || raw.length > sectionLimit) throw new Error(cloudSizeError)
  const data: unknown = JSON.parse(raw)
  if (!Array.isArray(data) || !data.every(validators[key])) throw new Error(cloudFormatError)
  if (key !== 'completions' && new Set(data.map(item => item.id)).size !== data.length) throw new Error(cloudFormatError)
  return data as TrackerState[Key]
}

export function encodeSection<Key extends Section>(key: Key, state: TrackerState) {
  const raw = JSON.stringify(state[key])
  decodeSection(key, raw)
  return raw
}

export interface Snapshot {
  revision: number
  tracker: TrackerState
  guestImports: string[]
}

export class OutdatedSnapshotError extends Error {}

export function freshSnapshot(): Snapshot {
  return { revision: 0, tracker: createGuestState(), guestImports: [] }
}

export const importIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/

export function readCache(raw: string | null): Snapshot | undefined {
  if (!raw) return undefined
  try {
    const data = JSON.parse(raw) as Snapshot
    if (!data || !integer(0, 2147483647)(data.revision) || !validImports(data.guestImports)) return undefined
    for (const name of sectionNames) encodeSection(name, data.tracker)
    if (data.tracker.activeCharacterId !== null && !id(data.tracker.activeCharacterId)) return undefined
    return data
  } catch {
    return undefined
  }
}

export function validImports(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length <= 180 && new Set(ids).size === ids.length
    && ids.every(value => typeof value === 'string' && importIdPattern.test(value))
}

export function stateMatches(a: TrackerState, b: TrackerState) {
  return a.activeCharacterId === b.activeCharacterId
    && sectionNames.every(name => JSON.stringify(a[name]) === JSON.stringify(b[name]))
}

export function readGuest(raw: string | null) {
  return readState(raw)
}

function appendMissing<Item>(account: Item[], guest: Item[], key: (item: Item) => string) {
  const knownIds = new Set(account.map(key))
  const result = [...account]
  for (const item of guest) {
    const itemId = key(item)
    if (knownIds.has(itemId)) continue
    knownIds.add(itemId)
    result.push(item)
  }
  return result
}

// Bundled templates an existing account removed must stay removed after an import.
export function mergeGuest(account: Snapshot, guest: TrackerState): TrackerState {
  if (account.revision === 0) return guest
  const seeded = createGuestState()
  const current = account.tracker
  const withoutSeed = <Item extends { id: string }>(items: Item[], bundled: Item[]) => {
    const builtIn = new Set(bundled.map(item => item.id))
    return items.filter(item => !builtIn.has(item.id))
  }
  const itemId = (item: { id: string }) => item.id
  const completionSlot = (item: TrackerState['completions'][number]) => JSON.stringify([item.owner, item.taskId, item.period])
  const newCompletions = appendMissing(current.completions, guest.completions, completionSlot)
  const importedRedemptions = new Set(guest.codes.filter(code => code.redeemed).map(itemId))
  const codes = current.codes.map(code => importedRedemptions.has(code.id) ? { ...code, redeemed: true } : code)
  const characters = appendMissing(current.characters, guest.characters, itemId)
  return {
    characters,
    activeCharacterId: current.activeCharacterId ?? characters[0]?.id ?? null,
    tasks: appendMissing(current.tasks, withoutSeed(guest.tasks, seeded.tasks), itemId),
    completions: newCompletions,
    events: appendMissing(current.events, withoutSeed(guest.events, seeded.events), itemId),
    codes: appendMissing(codes, withoutSeed(guest.codes, seeded.codes), itemId),
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cloud } from './firebase'
import { TrackerStore, trackerWaiting } from './store'
import { OutdatedSnapshotError, decodeSection, encodeSection, freshSnapshot, mergeGuest } from './snapshot'
import type { Snapshot } from './snapshot'
import { STORAGE_KEY, emptyCharacter, emptyCode, emptyEvent, emptyTask } from '../tracker/model'
import type { TrackerState } from '../tracker/model'

const character = (id: string) => ({ ...emptyCharacter, id, name: id })
const addCharacter = (id: string) => (previous: TrackerState) => ({ ...previous, characters: [...previous.characters, character(id)] })
const account = { uid: 'one', email: 'one@example.com', admin: false }

function transport(initial = freshSnapshot()) {
  let remote = initial
  let changeAccount: Parameters<Cloud['observeAccount']>[0] = () => undefined
  let changeRevision: Parameters<Cloud['observeRevision']>[1] = () => undefined
  const write = vi.fn<Cloud['write']>(async (uid, base, tracker, guestImports) => {
    expect(uid).toBe(account.uid)
    if (base.revision !== remote.revision) throw new OutdatedSnapshotError()
    remote = { revision: base.revision + 1, tracker, guestImports }
    return remote
  })
  const read = vi.fn<Cloud['read']>(async () => remote)
  const cloud: Cloud = {
    db: {} as Cloud['db'], observeAccount: listener => { changeAccount = listener; listener(account); return () => undefined },
    observeRevision: (_uid, listener) => { changeRevision = listener; return () => undefined },
    login: async () => undefined, logout: async () => { changeAccount(null) }, refreshClaim: async () => undefined, read, write,
  }
  return { cloud, write, changeAccount: (next: Parameters<typeof changeAccount>[0]) => { changeAccount(next) },
    setRemote: (next: Snapshot) => { remote = next; changeRevision(next.revision) } }
}

beforeEach(() => { localStorage.clear(); vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('guest save', () => {
  it('does not write defaults on mount, and two stale tabs append against current storage', async () => {
    let queue: Promise<unknown> = Promise.resolve()
    const fakeLocks = { request: (_name: string, callback: () => unknown) => {
      queue = queue.then(callback)
      return queue
    } }
    Object.defineProperty(navigator, 'locks', { configurable: true, value: fakeLocks })
    const first = new TrackerStore(false)
    const second = new TrackerStore(false)
    const disposeFirst = first.start()
    const disposeSecond = second.start()
    try {
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      first.setTracker(addCharacter('first'))
      second.setTracker(addCharacter('second'))
      await queue
      const raw = localStorage.getItem(STORAGE_KEY)
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: raw }))
      expect(first.getView().tracker.characters.map(value => value.id)).toEqual(['first', 'second'])
      expect(second.getView().tracker.characters.map(value => value.id)).toEqual(['first', 'second'])
    } finally {
      disposeFirst(); disposeSecond()
      Reflect.deleteProperty(navigator, 'locks')
    }
  })
})

describe('cloud snapshots', () => {
  it('blocks cold-account edits until the first authoritative snapshot is loaded', async () => {
    const initial = freshSnapshot()
    const remote = { ...initial, revision: 4, tracker: addCharacter('already-in-cloud')(initial.tracker) }
    const backend = transport(remote)
    let finishRead!: (snapshot: Snapshot) => void
    const heldRead = new Promise<Snapshot>(resolve => { finishRead = resolve })
    backend.cloud.read = async () => heldRead
    const store = new TrackerStore(true, async () => backend.cloud)
    const dispose = store.start()
    try {
      await vi.advanceTimersByTimeAsync(50)
      expect(store.getView().account?.uid).toBe(account.uid)
      expect(store.getView().trackerEditable).toBe(false)
      const attempt = vi.fn(addCharacter('too-early'))
      store.setTracker(attempt)
      expect(attempt).not.toHaveBeenCalled()
      expect(store.getView().problem).toBe(trackerWaiting)
      expect(store.getView().hasPending).toBe(false)
      expect(Object.keys(localStorage).some(key => key.includes(':pending:one:'))).toBe(false)
      expect(backend.write).not.toHaveBeenCalled()

      finishRead(remote)
      await vi.advanceTimersByTimeAsync(0)
      expect(store.getView().trackerEditable).toBe(true)
      store.setTracker(addCharacter('added-after-load'))
      await vi.advanceTimersByTimeAsync(1_000)
      expect(backend.write).toHaveBeenCalledOnce()
      expect(backend.write.mock.calls[0][1].revision).toBe(4)
      expect(store.getView().tracker.characters.map(value => value.id)).toEqual(['already-in-cloud', 'added-after-load'])
    } finally { dispose() }
  })

  it('allows an initial save when the server confirms an empty revision-zero account', async () => {
    const backend = transport()
    const store = new TrackerStore(true, async () => backend.cloud)
    const dispose = store.start()
    try {
      await vi.advanceTimersByTimeAsync(50)
      expect(store.getView().trackerEditable).toBe(true)
      store.setTracker(addCharacter('first-character'))
      const key = Object.keys(localStorage).find(key => key.includes(':pending:one:'))!
      expect(JSON.parse(localStorage.getItem(key)!).baseConfirmed).toBe(true)
      await vi.advanceTimersByTimeAsync(1_000)
      expect(backend.write.mock.calls[0][1].revision).toBe(0)
      expect(store.getView().tracker.characters.map(value => value.id)).toEqual(['first-character'])
    } finally { dispose() }
  })

  it('opens a same-UID verified cache offline and keeps an older unverified draft export-only', async () => {
    const initial = freshSnapshot()
    const oldKey = 'artale-guide:cloud:v1:pending:one:legacy-tab'
    localStorage.setItem(oldKey, JSON.stringify({ base: initial, tracker: addCharacter('old-draft')(initial.tracker) }))
    localStorage.setItem('artale-guide:cloud:v1:cache:one', JSON.stringify({ ...initial, revision: 3, tracker: addCharacter('cached')(initial.tracker) }))
    const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    const backend = transport()
    const store = new TrackerStore(true, async () => backend.cloud)
    const dispose = store.start()
    try {
      await vi.advanceTimersByTimeAsync(50)
      expect(store.getView().trackerEditable).toBe(true)
      expect(store.getView().status).toBe('offline')
      expect(store.getView().tracker.characters.map(value => value.id)).toEqual(['cached'])
      expect(store.getView().otherDrafts[0]).toMatchObject({ key: oldKey, recoverable: false })
      store.restoreDraft(oldKey)
      expect(store.getView().hasPending).toBe(false)
      store.setTracker(addCharacter('edited-offline'))
      expect(store.getView().tracker.characters.map(value => value.id)).toEqual(['cached', 'edited-offline'])
      await vi.advanceTimersByTimeAsync(1_000)
      expect(backend.write).not.toHaveBeenCalled()
      expect(localStorage.getItem(oldKey)).not.toBeNull()
    } finally { dispose(); online.mockRestore() }
  })

  it('keeps separate pending keys for simultaneous tabs', async () => {
    const backend = transport()
    const first = new TrackerStore(true, async () => backend.cloud)
    const second = new TrackerStore(true, async () => backend.cloud)
    const disposeFirst = first.start(); const disposeSecond = second.start()
    try {
      await vi.advanceTimersByTimeAsync(50)
      first.setTracker(addCharacter('first'))
      second.setTracker(addCharacter('second'))
      expect(Object.keys(localStorage).filter(key => key.includes(':pending:one:'))).toHaveLength(2)
    } finally { disposeFirst(); disposeSecond() }
  })

  it('keeps the original pending base after edits during a conflict, including across reload', async () => {
    const base = { ...freshSnapshot(), revision: 1 }
    const backend = transport(base)
    const first = new TrackerStore(true, async () => backend.cloud)
    const disposeFirst = first.start()
    await vi.advanceTimersByTimeAsync(50)
    first.setTracker(addCharacter('local'))
    backend.setRemote({ ...base, revision: 2, tracker: addCharacter('remote')(base.tracker) })
    await vi.advanceTimersByTimeAsync(1000)
    expect(first.getView().status).toBe('conflict')
    first.setTracker(addCharacter('extra'))
    const pendingKey = Object.keys(localStorage).find(key => key.includes(':pending:one:'))!
    expect(JSON.parse(localStorage.getItem(pendingKey)!).base.revision).toBe(1)
    disposeFirst()
    const reloaded = new TrackerStore(true, async () => backend.cloud)
    const disposeReloaded = reloaded.start()
    try {
      await vi.advanceTimersByTimeAsync(50)
      expect(reloaded.getView().tracker.characters.map(value => value.id)).toEqual(['remote'])
      reloaded.restoreDraft(pendingKey)
      await vi.advanceTimersByTimeAsync(1000)
      expect(reloaded.getView().status).toBe('conflict')
      expect(backend.write).not.toHaveBeenCalled()
      reloaded.resolve('device')
      await vi.advanceTimersByTimeAsync(1000)
      expect(backend.write).toHaveBeenCalledOnce()
      expect(backend.write.mock.calls[0][1].revision).toBe(2)
      expect(reloaded.getView().tracker.characters.map(value => value.id)).toEqual(['local', 'extra'])
      expect(localStorage.getItem(pendingKey)).toBeNull()
    } finally { disposeReloaded() }
  })

  it('isolates account outboxes after sign-out and leaves guest progress available', async () => {
    const backend = transport()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(addCharacter('guest')(freshSnapshot().tracker)))
    const store = new TrackerStore(true, async () => backend.cloud)
    const dispose = store.start()
    try {
      await vi.advanceTimersByTimeAsync(50)
      expect(store.getView().tracker.characters).toEqual([])
      store.setTracker(addCharacter('private'))
      await store.logout()
      expect(store.getView().tracker.characters.map(value => value.id)).toEqual(['guest'])
      backend.changeAccount({ ...account, uid: 'second' })
      expect(store.getView().tracker.characters).toEqual([])
      expect(store.getView().otherDrafts).toEqual([])
      expect(Object.keys(localStorage).filter(key => key.includes(':pending:one:'))).toHaveLength(1)
    } finally { dispose() }
  })

  it('accepts saved event and code records with cleared optional time fields', () => {
    const state = {
      ...freshSnapshot().tracker,
      events: [{ ...emptyEvent, id: 'event', name: 'Event', startTime: '', endTime: '' }],
      codes: [{ ...emptyCode, id: 'code', code: 'TEST', endTime: '' }],
    }
    expect(decodeSection('events', encodeSection('events', state))).toEqual(state.events)
    expect(decodeSection('codes', encodeSection('codes', state))).toEqual(state.codes)
  })

  it('merges new guest items without restoring absent official templates or duplicating IDs', () => {
    const snapshot = freshSnapshot()
    const guest = { ...addCharacter('guest')(snapshot.tracker), tasks: [...snapshot.tracker.tasks, { ...emptyTask('daily'), id: 'custom' }] }
    const cloud = { ...snapshot, revision: 1, tracker: { ...snapshot.tracker, tasks: [], characters: [character('guest')] } }
    const merged = mergeGuest(cloud, guest)
    expect(merged.tasks.map(value => value.id)).toEqual(['custom'])
    expect(merged.characters.map(value => value.id)).toEqual(['guest'])
    expect(mergeGuest({ ...cloud, tracker: merged }, guest)).toEqual(merged)
  })
})

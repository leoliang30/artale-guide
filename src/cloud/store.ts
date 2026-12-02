import { STORAGE_KEY, createState } from '../tracker/model'
import type { TrackerState } from '../tracker/model'
import type { Account, Cloud } from './firebase'
import { OutdatedSnapshotError, importIdPattern, mergeGuest, readCache, readGuest, sectionNames, stateMatches } from './snapshot'
import type { Snapshot } from './snapshot'

export type TrackerUpdate = TrackerState | ((state: TrackerState) => TrackerState)
export type SyncStatus = 'guest' | 'connecting' | 'ready' | 'pending' | 'offline' | 'conflict' | 'error'
interface Pending { base: Snapshot, tracker: TrackerState, guestImport?: string, baseConfirmed?: true }
interface GuestImport { id: string, uid: string }
interface Draft { key: string, pending: Pending, recoverable: boolean }
interface View {
  enabled: boolean
  status: SyncStatus
  account: Account | null
  tracker: TrackerState
  trackerEditable: boolean
  persistenceError: boolean
  problem: string
  cloud?: Cloud
  conflict?: Snapshot
  hasPending: boolean
  guestImportAvailable: boolean
  otherDrafts: Draft[]
  authBusy: boolean
}

const namespace = 'artale-guide:cloud:v1:'
const guestBindingKey = `${namespace}guest-import`
const waitingTracker = createState()
export const trackerWaiting = '正在讀取此帳號的存檔。取得雲端存檔或同帳號的本機副本後，即可編輯。'
const readLocal = (key: string) => {
  try { return window.localStorage.getItem(key) } catch { return null }
}
const bytes = (value: unknown) => JSON.stringify(value)
const cacheKey = (uid: string) => `${namespace}cache:${encodeURIComponent(uid)}`
const pendingPrefix = (uid: string) => `${namespace}pending:${encodeURIComponent(uid)}:`
const errorCode = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''

function readPending(raw: string | null): Pending | undefined {
  try {
    if (raw === null) return undefined
    const data = JSON.parse(raw) as Pending
    if (!readCache(bytes(data.base)) || !data.tracker || !sectionNames.every(name => Array.isArray(data.tracker[name]))) return undefined
    if (data.guestImport && !importIdPattern.test(data.guestImport)) return undefined
    return data
  } catch {
    return undefined
  }
}

function isConfirmedDraft(pending: Pending) {
  // Earlier builds could create revision-zero drafts before checking the server.
  return pending.baseConfirmed === true || pending.base.revision > 0
}

function readGuestBinding(): GuestImport | undefined {
  try {
    const raw = readLocal(guestBindingKey)
    const binding = raw ? JSON.parse(raw) as GuestImport : undefined
    return binding && importIdPattern.test(binding.id) && typeof binding.uid === 'string' ? binding : undefined
  } catch { return undefined }
}

function readTabKey() {
  // A duplicated tab can inherit sessionStorage, so each page owns a new outbox.
  return window.crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

// Every cooperating tab reads the latest guest state while holding the same lock.
export function withGuestLock<Result>(action: () => Result): Promise<Result> {
  if (typeof navigator.locks?.request === 'function') return navigator.locks.request('artale-guide:guest-write', action)
  try { return Promise.resolve(action()) } catch (error) { return Promise.reject(error) }
}

function showError(error: unknown) {
  const code = errorCode(error)
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Google 登入視窗已關閉。'
  if (code === 'auth/popup-blocked') return '瀏覽器已擋住登入視窗。可允許彈出視窗或在一般瀏覽器重試。'
  if (code === 'auth/unauthorized-domain') return '此網站尚未列入 Firebase 的登入網域。'
  if (code === 'permission-denied') return 'Firebase 拒絕存取。請重新登入或確認雲端規則。'
  if (code === 'unavailable' || code === 'auth/network-request-failed') return '無法連到雲端。裝置上的資料仍可使用。'
  if (error instanceof Error && /[\u3400-\u9fff]/.test(error.message)) return error.message
  return '雲端連線或存檔失敗。請稍後重試。'
}

export class TrackerStore {
  private listeners = new Set<() => void>()
  private tabKey = readTabKey()
  private guest = readGuest(readLocal(STORAGE_KEY))
  private guestError = false
  private cloud?: Cloud
  private account?: Account
  private base?: Snapshot
  private pending?: Pending
  private conflict?: Snapshot
  private generation = 0
  private busy = false
  private readRequested = false
  private readyForImport = false
  private disposeAccount?: () => void
  private disposeRevision?: () => void
  private timer?: number
  private restoredDraft?: { key: string, raw: string }
  private view: View

  constructor(enabled: boolean, private readonly connect = loadCloud) {
    this.view = {
      enabled, status: enabled ? 'connecting' : 'guest', account: null, tracker: this.guest, trackerEditable: true, persistenceError: false,
      problem: '', hasPending: false, guestImportAvailable: false, otherDrafts: [], authBusy: false,
    }
  }

  getView = () => this.view
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private publish(changes: Partial<View> = {}) {
    this.view = { ...this.view, ...changes }
    for (const listener of this.listeners) listener()
  }

  private publishTracker(changes: Partial<View> = {}) {
    const binding = readGuestBinding()
    const tracker = this.pending?.tracker ?? this.base?.tracker
    this.publish({ account: this.account ?? null, tracker: this.account ? tracker ?? waitingTracker : this.guest,
      trackerEditable: !this.account || Boolean(tracker),
      hasPending: Boolean(this.pending), conflict: this.conflict,
      guestImportAvailable: Boolean(this.account && this.base && this.readyForImport && !this.pending && readLocal(STORAGE_KEY)
        && (!binding || binding.uid === this.account.uid && !this.base.guestImports.includes(binding.id))),
      ...changes,
    })
  }

  start = () => {
    let active = true
    window.addEventListener('storage', this.onStorage)
    window.addEventListener('online', this.resume)
    window.addEventListener('offline', this.markOffline)
    document.addEventListener('visibilitychange', this.onVisibility)
    if (this.view.enabled) {
      void this.connect().then(cloud => {
        if (!active) return
        this.cloud = cloud
        this.publish({ cloud })
        this.disposeAccount = cloud.observeAccount(this.switchAccount, error => this.publish({ problem: showError(error) }))
      }, error => { if (active) this.publish({ status: 'error', problem: showError(error) }) })
    }
    return () => {
      active = false
      this.disposeAccount?.()
      this.disposeRevision?.()
      window.clearTimeout(this.timer)
      window.removeEventListener('storage', this.onStorage)
      window.removeEventListener('online', this.resume)
      window.removeEventListener('offline', this.markOffline)
      document.removeEventListener('visibilitychange', this.onVisibility)
    }
  }

  private switchAccount = (account: Account | null) => {
    if (account && this.account?.uid === account.uid) {
      this.account = account
      this.publishTracker()
      return
    }
    this.generation += 1
    this.disposeRevision?.()
    window.clearTimeout(this.timer)
    if (this.account) this.remove(cacheKey(this.account.uid))
    this.account = account ?? undefined
    const storedDraft = account ? readPending(readLocal(this.draftKey(account.uid))) : undefined
    this.pending = storedDraft && isConfirmedDraft(storedDraft) ? storedDraft : undefined
    this.base = account ? this.pending?.base ?? readCache(readLocal(cacheKey(account.uid))) : undefined
    this.conflict = undefined
    this.restoredDraft = undefined
    this.busy = false
    this.readRequested = Boolean(account)
    this.readyForImport = false
    if (!this.guestError) this.guest = readGuest(readLocal(STORAGE_KEY))
    this.publishTracker({ status: account ? 'connecting' : 'guest', problem: '', persistenceError: account ? false : this.guestError,
      otherDrafts: account ? this.readOtherDrafts(account.uid) : [], authBusy: false })
    if (!account || !this.cloud) return
    const version = this.generation
    this.disposeRevision = this.cloud.observeRevision(account.uid, revision => {
      if (version === this.generation && revision !== this.base?.revision && revision !== this.conflict?.revision) this.resume()
    }, error => { if (version === this.generation) this.publish({ problem: showError(error) }) })
    this.enqueue(0)
  }

  private draftKey(uid: string) { return pendingPrefix(uid) + this.tabKey }

  private readOtherDrafts(uid: string): Draft[] {
    try {
      const keys = Object.keys(window.localStorage).filter(key => key.startsWith(pendingPrefix(uid)) && key !== this.draftKey(uid))
      return keys.flatMap(key => {
        const pending = readPending(readLocal(key))
        return pending ? [{ key, pending, recoverable: isConfirmedDraft(pending) }] : []
      })
    } catch { return [] }
  }

  private onStorage = (event: StorageEvent) => {
    const uid = this.account?.uid
    if (!event.key || event.key === STORAGE_KEY || event.key === guestBindingKey) {
      if (!this.guestError) this.guest = readGuest(readLocal(STORAGE_KEY))
      this.publishTracker()
    }
    if (uid && (!event.key || event.key.startsWith(pendingPrefix(uid)))) {
      this.publish({ otherDrafts: this.readOtherDrafts(uid) })
    }
  }

  private markOffline = () => { if (this.account) this.publish({ status: this.conflict ? 'conflict' : 'offline' }) }
  private onVisibility = () => { if (document.visibilityState === 'visible') this.resume() }
  resume = () => {
    if (!this.account) return
    this.readRequested = true
    this.enqueue(0)
  }

  private remove(key: string) {
    try { window.localStorage.removeItem(key) } catch { /* The active view still uses its current account only. */ }
  }

  private store(key: string, value: unknown) {
    try {
      window.localStorage.setItem(key, bytes(value))
      return true
    } catch { return false }
  }

  setTracker = (update: TrackerUpdate) => {
    const apply = (state: TrackerState) => typeof update === 'function' ? update(state) : update
    const uid = this.account?.uid
    if (!uid) {
      void withGuestLock(() => {
        const previous = this.guestError ? this.guest : readGuest(readLocal(STORAGE_KEY))
        this.guest = apply(previous)
        this.guestError = !this.store(STORAGE_KEY, this.guest)
        if (!this.account) this.publishTracker({ persistenceError: this.guestError })
      }).catch(error => this.publish({ persistenceError: true, problem: showError(error) }))
      return
    }
    const base = this.pending?.base ?? this.base
    if (!base) {
      this.publish({ problem: trackerWaiting })
      return
    }
    const previous = this.pending?.tracker ?? base.tracker
    const tracker = apply(previous)
    if (stateMatches(previous, tracker)) return
    this.pending = { ...this.pending, base, tracker, baseConfirmed: true }
    this.publishTracker({ persistenceError: !this.store(this.draftKey(uid), this.pending),
      status: this.conflict ? 'conflict' : navigator.onLine ? 'pending' : 'offline', problem: '' })
    this.enqueue()
  }

  private enqueue(delay = 800) {
    if (this.busy || !this.account || this.conflict) return
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => { void this.sync() }, delay)
  }

  private accept(uid: string, remote: Snapshot) {
    this.base = remote
    this.readyForImport = true
    this.store(cacheKey(uid), remote)
  }

  private clearPending(uid: string) {
    this.pending = undefined
    this.remove(this.draftKey(uid))
    if (this.restoredDraft && readLocal(this.restoredDraft.key) === this.restoredDraft.raw) this.remove(this.restoredDraft.key)
    this.restoredDraft = undefined
  }

  private useRemote(uid: string, remote: Snapshot) {
    this.accept(uid, remote)
    const pending = this.pending
    if (pending && remote.revision !== pending.base.revision) {
      if (stateMatches(pending.tracker, remote.tracker) && (!pending.guestImport || remote.guestImports.includes(pending.guestImport))) {
        this.clearPending(uid)
      } else {
        this.conflict = remote
        this.publishTracker({ status: 'conflict', problem: '' })
        return
      }
    }
    this.publishTracker({ status: this.pending ? 'pending' : 'ready', problem: '', persistenceError: this.pending ? this.view.persistenceError : false, otherDrafts: this.readOtherDrafts(uid) })
  }

  private async sync() {
    const generation = this.generation
    const uid = this.account?.uid
    const cloud = this.cloud
    if (!uid || !cloud || this.busy || this.conflict) return
    if (!navigator.onLine) { this.markOffline(); return }
    this.busy = true
    try {
      if (this.readRequested) {
        this.readRequested = false
        const remote = await cloud.read(uid)
        if (generation !== this.generation) return
        this.useRemote(uid, remote)
      }
      const pending = this.pending
      if (!pending || this.conflict) return
      const imports = pending.guestImport && !pending.base.guestImports.includes(pending.guestImport)
        ? [...pending.base.guestImports, pending.guestImport] : pending.base.guestImports
      const remote = await cloud.write(uid, pending.base, pending.tracker, imports)
      if (generation !== this.generation) return
      this.accept(uid, remote)
      if (this.pending === pending) this.clearPending(uid)
      else if (this.pending) {
        this.pending = { ...this.pending, base: remote }
        this.publish({ persistenceError: !this.store(this.draftKey(uid), this.pending) })
      }
      this.publishTracker({ status: this.pending ? 'pending' : 'ready', problem: '',
        persistenceError: this.pending ? this.view.persistenceError : false, otherDrafts: this.readOtherDrafts(uid) })
    } catch (error) {
      if (generation !== this.generation) return
      if (error instanceof OutdatedSnapshotError) {
        this.readRequested = true
      } else {
        this.publishTracker({ status: navigator.onLine ? 'error' : 'offline', problem: showError(error) })
      }
    } finally {
      if (generation === this.generation) {
        this.busy = false
        if (this.readRequested || this.pending && this.view.status === 'pending') this.enqueue()
      }
    }
  }

  resolve = (choice: 'cloud' | 'device') => {
    const uid = this.account?.uid
    if (!uid || !this.conflict) return
    const remote = this.conflict
    this.conflict = undefined
    this.accept(uid, remote)
    if (choice === 'cloud') this.clearPending(uid)
    else if (this.pending) {
      this.pending = { ...this.pending, base: remote }
      this.publish({ persistenceError: !this.store(this.draftKey(uid), this.pending) })
    }
    this.publishTracker({ status: this.pending ? 'pending' : 'ready', problem: '', persistenceError: this.pending ? this.view.persistenceError : false, otherDrafts: this.readOtherDrafts(uid) })
    this.enqueue(0)
  }

  restoreDraft = (key: string) => {
    const uid = this.account?.uid
    if (!uid || this.pending || !key.startsWith(pendingPrefix(uid))) return
    const raw = readLocal(key)
    const pending = readPending(raw)
    if (!raw || !pending || !isConfirmedDraft(pending)) return
    this.pending = pending
    this.restoredDraft = { key, raw }
    this.publishTracker({ persistenceError: !this.store(this.draftKey(uid), pending), status: 'pending' })
    this.resume()
  }

  importGuest = () => {
    const uid = this.account?.uid
    if (!uid || !this.view.guestImportAvailable) return
    void withGuestLock(() => {
      const base = this.base
      if (uid !== this.account?.uid || this.pending || !base) return
      const raw = readLocal(STORAGE_KEY)
      if (!raw) return
      const existing = readGuestBinding()
      if (existing && (existing.uid !== uid || base.guestImports.includes(existing.id))) return
      const binding = existing ?? { uid, id: window.crypto.randomUUID() }
      if (!this.store(guestBindingKey, binding)) throw new Error('瀏覽器無法保存匯入設定。')
      this.pending = { base, tracker: mergeGuest(base, readGuest(raw)), guestImport: binding.id, baseConfirmed: true }
      const persisted = this.store(this.draftKey(uid), this.pending)
      this.publishTracker({ status: 'pending', persistenceError: !persisted, problem: '' })
      this.enqueue(0)
    }).catch(error => this.publish({ problem: showError(error) }))
  }

  login = async () => {
    if (!this.cloud || this.view.authBusy) return
    await this.performAuth(() => this.cloud!.login())
  }
  logout = async () => {
    if (!this.cloud || this.view.authBusy) return
    await this.performAuth(() => this.cloud!.logout())
  }
  refreshClaim = async () => {
    if (!this.cloud || this.view.authBusy) return
    await this.performAuth(() => this.cloud!.refreshClaim())
  }
  private async performAuth(action: () => Promise<void>) {
    this.publish({ authBusy: true, problem: '' })
    try { await action() } catch (error) { this.publish({ problem: showError(error) }) }
    finally { this.publish({ authBusy: false }) }
  }
}

let cloudPromise: Promise<Cloud> | undefined
function loadCloud() {
  cloudPromise ??= import('./firebase').then(module => module.openCloud())
  return cloudPromise
}

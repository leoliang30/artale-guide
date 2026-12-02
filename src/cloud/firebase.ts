import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence, connectAuthEmulator, getAuth, GoogleAuthProvider, onIdTokenChanged,
  setPersistence, signInWithPopup, signOut,
} from 'firebase/auth'
import type { User } from 'firebase/auth'
import {
  connectFirestoreEmulator, doc, initializeFirestore, memoryLocalCache, onSnapshot, runTransaction, serverTimestamp,
} from 'firebase/firestore'
import type { DocumentData } from 'firebase/firestore'
import { OutdatedSnapshotError, decodeSection, encodeSection, freshSnapshot, sectionNames, sections, validImports } from './snapshot'
import type { Snapshot } from './snapshot'
import type { TrackerState } from '../tracker/model'

const productionProject = 'artale-guide-leoliang30'
export const emulatorProject = 'demo-artale-guide'
const env = import.meta.env
const useEmulator = env.VITE_ARTALE_EMULATOR === 'true'
const localOnly = location.hostname === 'localhost' || location.hostname === '127.0.0.1'

export interface Account {
  uid: string
  email: string | null
  admin: boolean
}

function accountFromUser(user: User) {
  return user.getIdTokenResult().then(result => ({ uid: user.uid, email: user.email, admin: result.claims.admin === true }))
}

export async function openCloud() {
  if (useEmulator) {
    if (!env.DEV || !localOnly) throw new Error('模擬器僅能從本機開發模式啟動。')
  } else if (env.VITE_FIREBASE_PROJECT_ID !== productionProject
    || env.VITE_FIREBASE_AUTH_DOMAIN !== `${productionProject}.firebaseapp.com`
    || !env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_APP_ID) {
    throw new Error('Firebase 設定缺少欄位或專案不符。')
  }
  const app = initializeApp(useEmulator ? {
    projectId: emulatorProject, apiKey: 'demo-artale-key', appId: 'demo-artale-app', authDomain: 'localhost',
  } : {
    projectId: productionProject, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    apiKey: env.VITE_FIREBASE_API_KEY, appId: env.VITE_FIREBASE_APP_ID,
  })
  const auth = getAuth(app)
  const db = initializeFirestore(app, { localCache: memoryLocalCache() })
  if (useEmulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  await setPersistence(auth, browserLocalPersistence)
  const userDoc = (uid: string) => doc(db, 'users', uid)
  const sectionDoc = (uid: string, section: keyof typeof sections) => doc(db, 'users', uid, sections[section], 'current')
  function requireCurrentAccount(uid: string) {
    if (auth.currentUser?.uid !== uid) throw new Error('登入帳號已變更。')
  }
  function readAccount(data: DocumentData) {
    if (data.schemaVersion !== 1 || !Number.isInteger(data.revision) || data.revision < 1
      || typeof data.guestImports !== 'string'
      || !(typeof data.activeCharacterId === 'string' || data.activeCharacterId === null)) {
      throw new Error('雲端存檔格式無法辨識。')
    }
    const guestImports = data.guestImports.split(',').filter(Boolean)
    if (!validImports(guestImports)) throw new Error('雲端匯入紀錄無法辨識。')
    return { revision: data.revision as number, activeCharacterId: data.activeCharacterId as string | null, guestImports }
  }
  return {
    db,
    observeAccount(listener: (account: Account | null) => void, onError: (error: unknown) => void) {
      let generation = 0
      let deliveredUid: string | undefined
      return onIdTokenChanged(auth, user => {
        const version = ++generation
        if (!user) {
          deliveredUid = undefined
          listener(null)
          return
        }
        const restricted = { uid: user.uid, email: user.email, admin: false }
        if (user.uid !== deliveredUid) {
          deliveredUid = user.uid
          listener(restricted)
        }
        void accountFromUser(user).then(account => {
          if (version === generation && auth.currentUser?.uid === user.uid) listener(account)
        }, error => {
          if (version === generation && auth.currentUser?.uid === user.uid) {
            listener(restricted)
            onError(error)
          }
        })
      }, onError)
    },
    async login() {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
    },
    logout: () => signOut(auth),
    async refreshClaim() {
      await auth.currentUser?.getIdToken(true)
    },
    observeRevision(uid: string, listener: (revision: number) => void, onError: (error: unknown) => void) {
      return onSnapshot(userDoc(uid), { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) listener(snapshot.data()?.revision ?? 0)
      }, onError)
    },
    async read(uid: string): Promise<Snapshot> {
      requireCurrentAccount(uid)
      return runTransaction(db, async transaction => {
        const header = await transaction.get(userDoc(uid))
        if (!header.exists()) return freshSnapshot()
        const metadata = readAccount(header.data())
        const records = await Promise.all(sectionNames.map(name => transaction.get(sectionDoc(uid, name))))
        const tracker: Partial<TrackerState> = { activeCharacterId: metadata.activeCharacterId }
        for (const [index, name] of sectionNames.entries()) {
          const record = records[index].data()
          if (!record || !Number.isInteger(record.revision) || record.revision > metadata.revision) {
            throw new Error('雲端存檔缺少資料。請保留本機副本。')
          }
          Object.assign(tracker, { [name]: decodeSection(name, record.data) })
        }
        return { revision: metadata.revision, guestImports: metadata.guestImports, tracker: tracker as TrackerState }
      })
    },
    async write(uid: string, base: Snapshot, tracker: TrackerState, guestImports: string[]): Promise<Snapshot> {
      requireCurrentAccount(uid)
      if (!validImports(guestImports)) throw new Error('雲端裝置匯入紀錄已達上限。')
      const writes = sectionNames.map(name => ({ name, data: encodeSection(name, tracker) }))
        .filter(({ name, data }) => base.revision === 0 || data !== JSON.stringify(base.tracker[name]))
      return runTransaction(db, async transaction => {
        requireCurrentAccount(uid)
        const header = await transaction.get(userDoc(uid))
        if ((header.data()?.revision ?? 0) !== base.revision) throw new OutdatedSnapshotError()
        const revision = base.revision + 1
        transaction.set(userDoc(uid), {
          schemaVersion: 1, revision, activeCharacterId: tracker.activeCharacterId, updatedAt: serverTimestamp(),
          guestImports: guestImports.map(id => `${id},`).join(''),
        })
        for (const { name, data } of writes) transaction.set(sectionDoc(uid, name), { revision, data })
        return { revision, tracker, guestImports }
      })
    },
  }
}

export type Cloud = Awaited<ReturnType<typeof openCloud>>

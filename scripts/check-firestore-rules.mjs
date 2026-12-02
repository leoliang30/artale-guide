import { after, before, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
import { setLogLevel } from 'firebase/firestore'

let env
const sections = ['characters', 'taskTemplates', 'taskCompletions', 'events', 'redemptionRecords']
const publicSets = ['taskTemplates', 'events', 'redeemCodes', 'classes', 'skills', 'monsters', 'maps', 'equipment', 'guides', 'announcements', 'updateLogs']
const privateAccount = (revision, extra = {}) => ({ schemaVersion: 1, revision, updatedAt: serverTimestamp(), activeCharacterId: null, guestImports: '', ...extra })
const publication = (published, revision = 1) => ({ title: 'Synthetic guide', summary: 'Synthetic summary', body: '',
  sourceUrl: 'https://example.com/source', sourceType: 'community', gameVersion: 'synthetic', reviewedOn: '2026-12-02',
  published, revision, updatedAt: serverTimestamp() })

before(async () => {
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') throw new Error('The rules suite requires the isolated loopback emulator.')
  setLogLevel('silent')
  env = await initializeTestEnvironment({ projectId: 'demo-artale-guide', firestore: {
    host: '127.0.0.1', port: 8080, rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8'),
  } })
})
after(async () => { await env?.cleanup() })

function save(db, uid, revision, values = {}, names = sections) {
  const batch = writeBatch(db)
  batch.set(doc(db, `users/${uid}`), privateAccount(revision, values))
  for (const section of names) batch.set(doc(db, `users/${uid}/${section}/current`), { revision, data: '[]' })
  return batch.commit()
}

test('each private section and its account header are owner-only with no listing', async () => {
  const owner = env.authenticatedContext('owner').firestore()
  const strangers = [env.unauthenticatedContext().firestore(), env.authenticatedContext('other').firestore(),
    env.authenticatedContext('admin', { admin: true }).firestore()]
  await assertSucceeds(save(owner, 'owner', 1))
  for (const section of sections) {
    const path = `users/owner/${section}/current`
    await assertSucceeds(getDoc(doc(owner, path)))
    await assertFails(getDocs(query(collection(owner, `users/owner/${section}`), limit(1))))
    for (const stranger of strangers) {
      await assertFails(getDoc(doc(stranger, path)))
      await assertFails(setDoc(doc(stranger, path), { revision: 2, data: '[]' }))
    }
  }
  await assertSucceeds(getDoc(doc(owner, 'users/owner')))
  await assertFails(getDocs(query(collection(owner, 'users'), limit(1))))
  for (const stranger of strangers) {
    await assertFails(getDoc(doc(stranger, 'users/owner')))
    await assertFails(save(stranger, 'owner', 2))
  }
})

test('owner writes require current version, server time, allowed keys, bounded data, and fixed section paths', async () => {
  const db = env.authenticatedContext('versions').firestore()
  const header = doc(db, 'users/versions')
  await assertFails(save(db, 'versions', 2))
  await assertFails(setDoc(header, privateAccount(1)))
  await assertSucceeds(save(db, 'versions', 1))
  await assertFails(save(db, 'versions', 1))
  await assertFails(save(db, 'versions', 3))
  await assertFails(save(db, 'versions', 2, { admin: true }))
  await assertFails(save(db, 'versions', 2, { role: 'admin' }))
  await assertFails(save(db, 'versions', 2, { updatedAt: new Date('2026-01-01') }))
  await assertFails(save(db, 'versions', 2, { guestImports: 'abc' }))
  await assertFails(setDoc(doc(db, 'users/versions/other/current'), { revision: 2, data: '[]' }))
  await assertFails(setDoc(doc(db, 'users/versions/characters/new'), { revision: 2, data: '[]' }))
  await assertFails(setDoc(doc(db, 'users/versions/characters/current'), { revision: 1, data: '[]' }))
  for (const item of [{ revision: 2, data: [] }, { revision: 2, data: '{}' }, { revision: 2, data: `["${'x'.repeat(180001)}"]` },
    { revision: 2, data: '[]', role: 'admin' }, { revision: 3, data: '[]' }]) {
    const batch = writeBatch(db)
    batch.set(header, privateAccount(2))
    batch.set(doc(db, 'users/versions/characters/current'), item)
    await assertFails(batch.commit())
  }
  await assertSucceeds(save(db, 'versions', 2))
  await assertFails(deleteDoc(header))
  await assertFails(deleteDoc(doc(db, 'users/versions/characters/current')))
})

test('ordinary users and forged claims cannot manage curated data; only bounded published queries are public', async () => {
  const author = env.authenticatedContext('editor', { admin: true }).firestore()
  const forged = env.authenticatedContext('forged', { role: 'admin' }).firestore()
  const stringClaim = env.authenticatedContext('string-claim', { admin: 'true' }).firestore()
  const visitor = env.unauthenticatedContext().firestore()
  for (const set of publicSets) {
    await assertSucceeds(setDoc(doc(author, `${set}/release`), publication(true)))
    await assertSucceeds(setDoc(doc(author, `${set}/draft`), publication(false)))
    await assertSucceeds(getDoc(doc(visitor, `${set}/release`)))
    await assertFails(getDoc(doc(visitor, `${set}/draft`)))
    await assertSucceeds(getDocs(query(collection(visitor, set), where('published', '==', true), limit(24))))
    await assertSucceeds(getDocs(query(collection(visitor, set), where('published', '==', true), orderBy('updatedAt', 'desc'), limit(24))))
    await assertFails(getDocs(query(collection(visitor, set), where('published', '==', true), limit(31))))
    await assertFails(getDocs(query(collection(visitor, set), limit(24))))
    await assertSucceeds(getDocs(query(collection(author, set), limit(30))))
    for (const client of [forged, stringClaim, visitor]) {
      await assertFails(setDoc(doc(client, `${set}/injection`), publication(true)))
    }
  }
  await assertFails(setDoc(doc(author, 'guides/Bad'), publication(true)))
  await assertFails(setDoc(doc(author, 'guides/missing-fields'), { title: 'Incomplete' }))
  await assertFails(setDoc(doc(author, 'guides/unverified-source'), { ...publication(true), sourceType: 'unverified' }))
  await assertFails(setDoc(doc(author, 'guides/bad-source'), { ...publication(true), sourceUrl: 'javascript:alert(0)' }))
  await assertFails(setDoc(doc(author, 'guides/extra'), { ...publication(true), owner: 'admin' }))
  await assertFails(setDoc(doc(author, 'unknown/published'), publication(true)))
  await assertFails(updateDoc(doc(author, 'guides/release'), publication(true, 3)))
  await assertSucceeds(updateDoc(doc(author, 'guides/release'), publication(false, 2)))
  await assertFails(getDoc(doc(visitor, 'guides/release')))
  await assertFails(deleteDoc(doc(author, 'guides/release')))
})

test('bounded public reads apply timestamp ordering before the result limit', async () => {
  const author = env.authenticatedContext('recent-editor', { admin: true }).firestore()
  const visitor = env.unauthenticatedContext().firestore()
  await setDoc(doc(author, 'guides/a-old'), publication(true))
  await setDoc(doc(author, 'guides/z-new'), publication(true))
  const newest = await assertSucceeds(getDocs(query(collection(visitor, 'guides'),
    where('published', '==', true), orderBy('updatedAt', 'desc'), limit(1))))
  if (newest.docs[0]?.id !== 'z-new') throw new Error('Latest published record was excluded by the limit.')
})

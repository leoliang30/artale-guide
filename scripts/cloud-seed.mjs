import { readFile } from 'node:fs/promises'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { reportError, target } from './cloud-target.mjs'

const input = new URL('../src/guide/official-announcements.json', import.meta.url)
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max

async function seed() {
  const flags = process.argv.slice(2)
  if (flags.length !== 1 || !['--plan', '--emulator', '--confirm=artale-guide-leoliang30'].includes(flags[0])) {
    throw new Error('用法: cloud:seed -- --plan | --emulator | --confirm=artale-guide-leoliang30')
  }
  const snapshot = JSON.parse(await readFile(input, 'utf8'))
  if (snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.entries) || snapshot.entries.length > 1000
    || !text(snapshot.version, 100) || !Number.isFinite(Date.parse(snapshot.fetchedAt))) {
    throw new Error('公告來源快照無法辨識。')
  }
  const records = snapshot.entries.map(entry => {
    if (!entry || typeof entry.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(entry.id)
      || !text(entry.title, 160) || !text(entry.category, 160)
      || !text(entry.url, 600) || !/^https:\/\/artale\.live\/tw\/(events|news|updates|patch-notes)\/[a-z0-9_-]+$/.test(entry.url)
      || typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) throw new Error('公告來源欄位不符。')
    return { id: entry.id, title: entry.title, summary: `${entry.date} · ${entry.category}`, body: '', sourceUrl: entry.url,
      sourceType: 'official', gameVersion: `繁中台服 ${entry.date}`, reviewedOn: snapshot.fetchedAt.slice(0, 10), published: false, revision: 1 }
  })
  if (new Set(records.map(record => record.id)).size !== records.length) throw new Error('公告來源 ID 重複。')
  if (flags[0] === '--plan') {
    console.log(JSON.stringify({ status: 'plan', collection: 'announcements', drafts: records.length, sourceVersion: snapshot.version }))
    return
  }
  const app = target(flags, 'firestore')
  const database = getFirestore(app)
  let created = 0
  for (const { id, ...data } of records) {
    const document = database.collection('announcements').doc(id)
    try {
      await document.create({ ...data, updatedAt: FieldValue.serverTimestamp() })
      created += 1
    } catch (error) {
      if (error.code !== 6 && error.code !== 'already-exists') throw error
    }
  }
  console.log(JSON.stringify({ status: 'complete', projectId: app.options.projectId, created, existing: records.length - created }))
}

seed().catch(reportError)

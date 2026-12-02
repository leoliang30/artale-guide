import { applicationDefault, initializeApp } from 'firebase-admin/app'

export const productionProject = 'artale-guide-leoliang30'
export const demoProject = 'demo-artale-guide'

export function target(args, service) {
  if (args.includes('--emulator')) {
    if (args.includes(`--confirm=${productionProject}`)) throw new Error('模擬器與正式模式不可並用。')
    const key = service === 'auth' ? 'FIREBASE_AUTH_EMULATOR_HOST' : 'FIRESTORE_EMULATOR_HOST'
    const host = service === 'auth' ? '127.0.0.1:9099' : '127.0.0.1:8080'
    if (process.env[key] !== host) throw new Error('模擬器須先在指定的 loopback 位置啟動。')
    return initializeApp({ projectId: demoProject })
  }
  if (!args.includes(`--confirm=${productionProject}`)) throw new Error('正式操作需要明確確認專案 ID。')
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('正式操作前請關閉模擬器環境設定。')
  }
  return initializeApp({ projectId: productionProject, credential: applicationDefault() })
}

export function reportError(error) {
  const details = typeof error.code === 'string' ? error.code : error.message
  console.error(JSON.stringify({ at: new Date().toISOString(), outcome: 'failed', error: details }))
  process.exitCode = 1
}

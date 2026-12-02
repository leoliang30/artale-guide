import { createHash } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { reportError, target } from './cloud-target.mjs'

async function changeAdmin() {
  const [action, uid, ...flags] = process.argv.slice(2)
  if (!['grant', 'revoke'].includes(action) || !uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid) || flags.length !== 1) {
    throw new Error('用法: cloud:admin -- grant|revoke UID --emulator 或 --confirm=artale-guide-leoliang30')
  }
  const app = target(flags, 'auth')
  const auth = getAuth(app)
  const user = await auth.getUser(uid)
  const claims = { ...(user.customClaims ?? {}) }
  if (action === 'grant') claims.admin = true
  else delete claims.admin
  await auth.setCustomUserClaims(uid, claims)
  if (action === 'revoke') await auth.revokeRefreshTokens(uid)
  console.log(JSON.stringify({ at: new Date().toISOString(), outcome: 'complete', action, projectId: app.options.projectId,
    uidHash: createHash('sha256').update(uid).digest('hex') }))
}

changeAdmin().catch(reportError)

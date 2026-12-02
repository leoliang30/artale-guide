import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const server = spawn(process.execPath, [vite, '--host', '127.0.0.1'], {
  env: { ...process.env, VITE_ARTALE_CLOUD: 'true', VITE_ARTALE_EMULATOR: 'true' }, stdio: 'inherit',
})
server.on('exit', code => { process.exitCode = code ?? 1 })

import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const vitePkgPath = require.resolve('vite/package.json')
const vitePkg = JSON.parse(readFileSync(vitePkgPath, 'utf8'))
const viteBin = resolve(dirname(vitePkgPath), typeof vitePkg.bin === 'string' ? vitePkg.bin : vitePkg.bin.vite)

const args = process.argv.slice(2)
let backend = ''
const viteArgs = []

for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--') {
    continue
  }
  if (arg === '--backend') {
    backend = args[++i] || ''
    continue
  }
  if (arg.startsWith('--backend=')) {
    backend = arg.slice('--backend='.length)
    continue
  }
  viteArgs.push(arg)
}

const env = { ...process.env }
if (backend) {
  env.VITE_API_PROXY_TARGET = backend
}

const child = spawn(process.execPath, [viteBin, ...viteArgs], {
  stdio: 'inherit',
  env,
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 0)
})

/* npm run cloud
   Builds a copy of the shop for Cloudflare and runs it on Cloudflare's own engine, here on this computer: http://localhost:5198. Nothing goes online and no account is needed.
   To run a test on it: SITE=http://localhost:5198 npm run test:checkout. To ring a timer: see "Hosting" in README.md
   It uses the practice settings and the database of this computer. Ctrl+C throws the copy away. */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(process.env.SUPABASE_URL ?? '')) { console.error('This only works with the database on this computer.'); process.exit(1) }
const from = resolve(import.meta.dirname, '..'), to = mkdtempSync(join(tmpdir(), 'twinix-cloud-')), port = process.env.PORT ?? '5198', site = 'http://localhost:' + port
const env = { ...process.env, SITE_URL: site, WRANGLER_SEND_METRICS: 'false', NEXT_TELEMETRY_DISABLED: '1' }, tool = join(to, 'node_modules/@opennextjs/cloudflare/dist/cli/index.js')
let run; const tidy = () => { try { process.kill(-run.pid) } catch { /* not running */ } rmSync(to, { recursive: true, force: true, maxRetries: 5 }) }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { tidy(); process.exit(0) })
try {
  for (const n of readdirSync(from)) if (!['.next', '.open-next', '.wrangler', 'tests', '.dev.vars', '.env.local', '.env.live'].includes(n)) execFileSync('cp', [process.platform === 'darwin' ? '-Rc' : '-R', join(from, n), to])
  // the settings reach the engine the way they do online: as secrets, not inside the build
  const names = [...readFileSync(join(from, '.env.example'), 'utf8').matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)].map(m => m[1]).concat('RAZORPAY_URL', 'SHIPROCKET_URL')
  writeFileSync(join(to, '.dev.vars'), [...new Set(names)].filter(k => env[k] && k !== 'DATABASE_URL').map(k => `${k}='${env[k]}'\n`).join(''), { mode: 0o600 })
  console.log('Building, about half a minute.')
  const built = spawnSync(process.execPath, [tool, 'build'], { cwd: to, env, encoding: 'utf8' }); if (built.status) throw Error('The shop does not build for Cloudflare:\n' + (built.stdout + built.stderr).slice(-3000))
  run = spawn(process.execPath, [tool, 'preview', '--', '--port', port, '--test-scheduled'], { cwd: to, env, detached: true, stdio: ['ignore', 'inherit', 'inherit'] }); let over = false; run.on('exit', () => { over = true })
  for (let i = 0; !await fetch(site + '/help').then(r => r.ok, () => false); i++) { if (over || i > 240) throw Error('It did not start.'); await new Promise(r => setTimeout(r, 250)) }
  console.log(`\nThe shop runs on Cloudflare's engine at ${site}. Press Ctrl+C to throw it away.`); await new Promise(r => run.on('exit', r))
} catch (e) { console.error(String(e.message ?? e)); process.exitCode = 1 }
tidy()

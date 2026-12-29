/* npm run cloud
   Builds a copy of the shop for Cloudflare and runs it on Cloudflare's own engine, here on this computer: http://localhost:5198. Nothing goes online and no account is needed.
   With "-- front" visitors come in through the front door, as they do at the free address.
   To run a test on it: SITE=http://localhost:5198 npm run test:checkout. To ring a timer: see "On Cloudflare" in README.md
   It uses the practice settings and the database of this computer. Ctrl+C throws the copy away. */
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { door, names, newCopy, open, pack, throwAway, wrangler } from './pack.mjs'
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(process.env.SUPABASE_URL ?? '')) { console.error('This only works with the database on this computer.'); process.exit(1) }
const to = newCopy(), port = process.env.PORT ?? '5198', front = process.argv.includes('front'), site = 'http://localhost:' + port
const env = { ...process.env, SITE_URL: site, WRANGLER_SEND_METRICS: 'false', NEXT_TELEMETRY_DISABLED: '1' }, runs = []
const start = (cwd, ...a) => { const r = spawn(process.execPath, a, { cwd, env, detached: true, stdio: ['ignore', 'inherit', 'inherit'] }); r.on('exit', () => { r.over = true }); runs.push(r); return r }
const tidy = () => { for (const r of runs) try { process.kill(-r.pid) } catch { /* not running */ } throwAway(to) }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { tidy(); process.exit(0) })
const answers = async at => { for (let i = 0; !await fetch(at + '/help').then(r => r.ok, () => false); i++) { if (runs.some(r => r.over) || i > 240) throw Error('It did not start.'); await new Promise(r => setTimeout(r, 250)) } }
try {
  // the settings reach the engine the way they do online: as secrets, not inside the build
  pack(to, env); writeFileSync(join(to, '.dev.vars'), [...names, 'RAZORPAY_URL', 'SHIPROCKET_URL'].filter(k => env[k] && k !== 'DATABASE_URL').map(k => `${k}='${env[k]}'\n`).join(''), { mode: 0o600 })
  const behind = front ? String(+port + 1000) : port; let run = start(to, open(to), 'preview', '--', '--port', behind, '--test-scheduled'); await answers('http://localhost:' + behind)
  if (front) { run = start(door(to, 'localhost:' + port, 'twinix-door'), wrangler(to), 'pages', 'dev', '--port', port); await answers(site) }
  console.log(`\nThe shop runs on Cloudflare's engine at ${site}. Press Ctrl+C to throw it away.`); await new Promise(r => run.on('exit', r))
} catch (e) { console.error(String(e.message ?? e)); process.exitCode = 1 }
tidy()

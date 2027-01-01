/* npm run test:open
   Builds a copy of the shop the way it will be on opening day (open for orders, listed by Google, robot check on), runs tests/open.test.mjs on it, and throws the copy away.
   Your own shop and its settings are not touched. "npm run test:wa" does the same with the shop as it is before paying online is switched on, and runs tests/wa.test.mjs. "npm run test:open -- keep" leaves the copy running to look at. */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(process.env.SUPABASE_URL ?? '')) { console.error('This only works with the database on this computer.'); process.exit(1) }
const from = resolve(import.meta.dirname, '..'), to = mkdtempSync(join(tmpdir(), 'twinix-open-')), site = 'http://localhost:5196', keep = process.argv.includes('keep'), early = process.argv.includes('early'), next = join(to, 'node_modules/next/dist/bin/next'), running = []
// Cloudflare's own keys for tests: this pair always says "a person"
const env = early ? { ...process.env, SITE_URL: site, RAZORPAY_URL: '', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '' } : { ...process.env, SITE_URL: site, NEXT_PUBLIC_SHOP_OPEN: 'yes', NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA', TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA', GOOGLE_SITE_VERIFICATION: 'only-a-test' }
const tidy = () => { for (const p of running) p.kill(); rmSync(to, { recursive: true, force: true, maxRetries: 5 }) }
process.on('SIGINT', () => { tidy(); process.exit(1) })
const start = (port, more = {}) => { const p = spawn(process.execPath, [next, 'start', '-p', port], { cwd: to, env: { ...env, ...more }, stdio: ['ignore', 'ignore', 'inherit'] }); running.push(p) }
const up = async url => { for (let i = 0; i < 120; i++) { if (await fetch(url).then(r => r.ok, () => false)) return; await new Promise(r => setTimeout(r, 250)) } throw Error(url + ' did not start') }
let code = 1
try {
  // on a Mac this shares the disk space with the original instead of copying it
  for (const n of readdirSync(from)) if (!['.next', 'tests', '.env.local'].includes(n)) execFileSync('cp', [process.platform === 'darwin' ? '-Rc' : '-R', join(from, n), to])
  const built = spawnSync(process.execPath, [next, 'build'], { cwd: to, env, encoding: 'utf8' }); if (built.status) throw Error('The open shop does not build:\n' + (built.stdout + built.stderr).slice(-3000))
  start('5196'); if (!early) start('5197', { RAZORPAY_URL: '', RAZORPAY_KEY_ID: 'rzp_test_forgotten', RAZORPAY_KEY_SECRET: 'x' }) // the second one: somebody forgot to put in the live keys
  await Promise.all([up(site + '/help'), !early && up('http://localhost:5197/help')])
  if (keep) { console.log(`The open shop is at ${site}. Press Ctrl+C to throw it away.`); await new Promise(() => {}) }
  code = await new Promise(r => spawn(process.execPath, ['--test', join(from, early ? 'tests/wa.test.mjs' : 'tests/open.test.mjs')], { cwd: from, env: { ...env, SITE: site, FORGOT: 'http://localhost:5197' }, stdio: 'inherit' }).on('exit', r))
} catch (e) { console.error(String(e.message ?? e)) }
tidy(); process.exit(code ?? 1)

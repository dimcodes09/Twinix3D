/* npm run backup              saves the whole database and the shop's own files (pictures, 3D files, originals) to ../backups/daily
   npm run backup -- check     proves the newest copy works: puts it back into an empty practice database on this computer and counts every table
   npm run backup -- restore   puts the newest copy into a NEW, empty database: RESTORE_URL=... in front of it. Refuses a database that is in use
   The online shop is used when store/.env.live has DATABASE_URL, otherwise the one on this computer. The copies hold customers' addresses: keep this computer locked, and never put them into the public repository.
   Photos and files that customers sent are left out on purpose. We promise to delete those, and a copy would keep them. */
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { createClient } from '@supabase/supabase-js'
import { LOCAL, ask, emptyShop, pg, toolsReady } from './pg.mjs'
const root = resolve(import.meta.dirname, '..'), liveFile = resolve(process.env.LIVE_FILE ?? join(root, '.env.live')), live = existsSync(liveFile) ? parseEnv(readFileSync(liveFile, 'utf8')) : {}, online = !!live.DATABASE_URL, env = online ? live : process.env
const KEEP = 30, dir = resolve(process.env.BACKUPS ?? join(root, '../backups/daily'), online ? 'online' : 'this-computer'), stop = say => { console.error(say); process.exit(1) }
const own = ['public', 'private'], boxes = ['shop', 'originals'], notData = ['auth.schema_migrations', 'private.attempts', 'private.starters', 'private.staff_sessions', ...['sessions', 'refresh_tokens', 'one_time_tokens', 'flow_state', 'mfa_challenges', 'mfa_amr_claims'].map(t => 'auth.' + t)] // nobody can sign in with what is in a copy: after a restore, everybody signs in again

/* how many rows each table has */
const count = url => { const l = ask(url, `select string_agg(format('select %L, count(*) from %I.%I', schemaname || '.' || tablename, schemaname, tablename), ' union all ' order by 1) from pg_tables where schemaname in ('public', 'private', 'auth')`); return Object.fromEntries(ask(url, l).split('\n').map(x => x.split('|')).map(([t, n]) => [t, +n])) }
const newest = () => { const l = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.dump')).sort() : []; return l.length ? join(dir, l.at(-1).replace('.dump', '')) : stop('There is no copy yet. Run: npm run backup') }
const read = f => { const fd = openSync(f, 'r'); try { return pg('pg_restore', LOCAL, ['--data-only', '--no-owner', '-f', '-'], { stdin: fd }) } finally { closeSync(fd) } } // as plain SQL
const files = () => createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage

async function save() {
  mkdirSync(dir, { recursive: true, mode: 0o700 }); const url = online ? live.DATABASE_URL : LOCAL, name = join(dir, new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 16).replace('T', '-').replace(':', '')), out = openSync(name + '.part', 'w', 0o600) // named after the time in India
  try { pg('pg_dump', url, ['--format=custom', '--data-only', ...['public', 'private', 'auth'].map(s => '--schema=' + s), ...notData.map(t => '--exclude-table=' + t)], { stdout: out }) } catch (e) { rmSync(name + '.part', { force: true }); throw e } finally { closeSync(out) }
  // counted in the copy itself: orders may come in while it is made
  const counts = {}; let t = ''; for (const l of read(name + '.part').split('\n')) { const m = !t && /^COPY (\w+\.\w+) .*FROM stdin;$/.exec(l); if (m) counts[t = m[1]] = 0; else if (l === '\\.') t = ''; else if (t) counts[t]++ }
  if (!counts['public.shop_settings']) { rmSync(name + '.part'); throw Error('The copy is empty. Is this the right database?') }
  writeFileSync(name + '.json', JSON.stringify({ at: new Date().toISOString(), newest: readdirSync(join(root, 'supabase/migrations')).sort().at(-1), counts }, null, 1), { mode: 0o600 }); renameSync(name + '.part', name + '.dump'); chmodSync(name + '.dump', 0o600)
  let fresh = 0, all = 0; const st = files(), known = new Set()
  for (const b of boxes) {
    const list = async at => { const l = []; for (let i = 0; ; i += 100) { const { data, error } = await st.from(b).list(at, { limit: 100, offset: i }); if (error) throw error; l.push(...data); if (data.length < 100) return l } }
    const walk = async at => { for (const f of await list(at)) { const p = at ? at + '/' + f.name : f.name; if (!f.id) { await walk(p); continue } all++; const to = join(dir, 'files', b, p); known.add(to); if (existsSync(to) && statSync(to).size === f.metadata?.size) continue; const { data, error } = await st.from(b).download(p); if (error) throw error; mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); writeFileSync(to, Buffer.from(await data.arrayBuffer()), { mode: 0o600 }); fresh++ } }
    await walk('')
  }
  const old = readdirSync(dir).filter(f => f.endsWith('.dump')).sort().slice(0, -KEEP); for (const f of old) for (const end of ['.dump', '.json']) rmSync(join(dir, f.replace('.dump', end)), { force: true })
  const rows = Object.values(counts).reduce((a, n) => a + n, 0); console.log(`Saved ${online ? 'the online shop' : 'the shop on this computer'}: ${rows} rows in ${Object.keys(counts).length} tables, ${(statSync(name + '.dump').size / 1e6).toFixed(1)} MB. Files: ${all}, ${fresh} of them new.\n${name}.dump`)
}
/* fills a database that already has our tables. Everything or nothing */
function fill(url, copy) {
  const tables = Object.keys(copy.counts).filter(t => own.includes(t.split('.')[0]) || copy.counts[t] || t === 'auth.users').map(t => t.split('.').map(x => `"${x}"`).join('.')).join(', ')
  // "replica": our own rules and counters do not run while the rows go back in, or every order would send its emails again
  pg('psql', url, ['-qAt', '-v', 'ON_ERROR_STOP=1', '--single-transaction'], { input: `set session_replication_role = replica;\ntruncate ${tables} cascade;\n${read(copy.name + '.dump')}\nset session_replication_role = origin;` })
  const now = count(url), wrong = Object.keys(copy.counts).filter(t => now[t] !== copy.counts[t]); if (wrong.length) throw Error('These tables are not complete: ' + wrong.map(t => `${t} (${now[t]} of ${copy.counts[t]})`).join(', '))
}
const when = c => new Date(c.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
const load = () => { const name = newest(); return { name, ...JSON.parse(readFileSync(name + '.json', 'utf8')) } }

function check() {
  const copy = load(), db = 'practice_' + process.pid
  try { const { url, files: n } = emptyShop(db); fill(url, copy); console.log(`The copy of ${when(copy)} works. Built an empty shop from the ${n} database files, put the copy in, and all ${Object.keys(copy.counts).length} tables have the right number of rows.`) } finally { ask(LOCAL, `drop database if exists ${db} with (force)`) }
}
async function restore() {
  const url = process.env.RESTORE_URL; if (!url) stop('Write the address of the new, empty database in front: RESTORE_URL=postgresql://... npm run backup -- restore')
  if (ask(url, "select to_regclass('public.shop_settings') is null") === 't') stop('That database has no tables yet. First run: npx supabase db push --db-url with the same address')
  if (ask(url, 'select (select count(*) from public.orders) + (select count(*) from public.staff) + (select count(*) from auth.users)') !== '0') stop('That database is in use: it has orders, staff or customers. Nothing was changed.')
  const copy = load(); fill(url, copy); console.log(`Put back the copy of ${when(copy)}. The pictures and 3D files are in ${join(dir, 'files')}. To upload them too, set RESTORE_FILES=yes with the new project's SUPABASE_URL and SUPABASE_SECRET_KEY.`)
  if (process.env.RESTORE_FILES !== 'yes') return
  const st = files(), walk = async (b, at) => { for (const f of readdirSync(at, { withFileTypes: true })) { const p = join(at, f.name); if (f.isDirectory()) { await walk(b, p); continue } const { error } = await st.from(b).upload(p.slice(join(dir, 'files', b).length + 1), readFileSync(p), { upsert: true, contentType: { webp: 'image/webp', jpg: 'image/jpeg' }[f.name.split('.').pop()] ?? 'application/octet-stream' }); if (error) throw error } }
  for (const b of boxes) if (existsSync(join(dir, 'files', b))) await walk(b, join(dir, 'files', b)); console.log('The files are uploaded.')
}
if (!toolsReady()) stop('The database tools are in Docker, and it is not running. Run "npm run db" first.')
const [what = 'save'] = process.argv.slice(2); await ({ save, check, restore }[what] ?? (() => stop('Use: npm run backup, npm run backup -- check, or npm run backup -- restore')))()

/* npm run test:launch   (needs "npm run db")
   The two tools for opening day: the daily copy of the database, and the list of what is still missing. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { ask, emptyShop } from '../scripts/pg.mjs'
if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL)) throw Error('Only run this on the local database.')
const dir = mkdtempSync(join(tmpdir(), 'twinix-launch-')), env = { ...process.env, BACKUPS: dir, LIVE_FILE: join(dir, 'live') } /* never the real .env.live: these tests must not touch the online shop */, here = join(dir, 'this-computer'), LOCAL = 'postgresql://postgres:postgres@127.0.0.1:5432/postgres'
const run = (file, ...a) => { const r = spawnSync(process.execPath, [`scripts/${file}.mjs`, ...a], { env, encoding: 'utf8' }); return { code: r.status, says: r.stdout + r.stderr } }
const live = o => { writeFileSync(env.LIVE_FILE, Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n'), { mode: 0o600 }); const r = run('check-live', 'offline'); for (const [k, v] of Object.entries(o)) if (/SECRET|KEY|PASSWORD|TOKEN|DATABASE/.test(k) && v.length > 8) assert.ok(!r.says.includes(v), k + ' was printed'); return r }
after(() => rmSync(dir, { recursive: true, force: true }))

test('the copy holds everything, and going back to it works', () => {
  const r = run('backup'); assert.equal(r.code, 0, r.says); assert.match(r.says, /Saved the shop on this computer: \d+ rows/); const [name] = readdirSync(here).filter(f => f.endsWith('.dump')); assert.equal(statSync(join(here, name)).mode & 0o777, 0o600, 'others on this computer can read it'); assert.equal(statSync(here).mode & 0o777, 0o700)
  const { counts } = JSON.parse(readFileSync(join(here, name.replace('.dump', '.json')))); assert.ok(counts['public.products'] >= 10 && counts['public.shop_settings'] === 1); for (const t of ['auth.sessions', 'auth.refresh_tokens', 'auth.one_time_tokens', 'private.attempts']) assert.equal(counts[t], undefined, t + ' would let a thief of the copy sign in')
  const c = run('backup', 'check'); assert.equal(c.code, 0, c.says); assert.match(c.says, /all \d+ tables have the right number of rows/)
  assert.equal(spawnSync('docker', ['exec', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-qAtc', "select count(*) from pg_database where datname like 'practice_%'"], { encoding: 'utf8' }).stdout.trim(), '0', 'the practice database is still there')
})
test('a copy that is not whole does not pass for one', () => {
  const f = join(here, readdirSync(here).find(f => f.endsWith('.json'))), was = readFileSync(f, 'utf8'), j = JSON.parse(was); j.counts['public.products']++; writeFileSync(f, JSON.stringify(j)); const r = run('backup', 'check'); assert.notEqual(r.code, 0); assert.match(r.says, /not complete: public\.products/); writeFileSync(f, was)
  const d = f.replace('.json', '.dump'), b = readFileSync(d); writeFileSync(d, b.subarray(0, b.length / 2)); assert.notEqual(run('backup', 'check').code, 0, 'half a file passed'); writeFileSync(d, b)
})
test('going back never writes over a shop that is in use', async t => {
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).auth.admin, { data, error } = await db.createUser({ email: `launch-${process.pid}@test.example`, email_confirm: true }); assert.ifError(error); t.after(() => db.deleteUser(data.user.id))
  env.RESTORE_URL = LOCAL; const n = () => spawnSync('docker', ['exec', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-qAtc', 'select (select count(*) from public.products) || $$ $$ || (select count(*) from auth.users) || $$ $$ || (select count(*) from public.staff)'], { encoding: 'utf8' }).stdout, was = n(); assert.ok(+was.split(' ')[1] + +was.split(' ')[2] > 0, 'nobody in the database, so this proves nothing')
  const r = run('backup', 'restore'); assert.notEqual(r.code, 0); assert.match(r.says, /in use.*Nothing was changed/); assert.equal(n(), was); delete env.RESTORE_URL; assert.match(run('backup', 'restore').says, /Write the address/)
})
test('a lost shop comes back whole, with its files, and only once', async t => {
  const st = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage, name = `launch-${process.pid}/a/b.webp`, bytes = Buffer.from(Array.from({ length: 5000 }, (_, i) => i * 7 % 256)), db = 'practice_back_' + process.pid
  t.after(async () => { ask(LOCAL, `drop database if exists ${db} with (force)`); for (const b of ['shop', 'originals']) await st.from(b).remove([name]) })
  for (const b of ['shop', 'originals']) assert.ifError((await st.from(b).upload(name, bytes, { contentType: b === 'shop' ? 'image/webp' : 'application/octet-stream' })).error)
  for (const f of readdirSync(here)) if (/\.(dump|json)$/.test(f)) rmSync(join(here, f)); let r = run('backup'); assert.equal(r.code, 0, r.says); for (const b of ['shop', 'originals']) { const f = join(here, 'files', b, name); assert.ok(readFileSync(f).equals(bytes), b); assert.equal(statSync(f).mode & 0o777, 0o600); assert.ifError((await st.from(b).remove([name])).error) }
  const { url } = emptyShop(db); env.RESTORE_URL = url; env.RESTORE_FILES = 'yes'; r = run('backup', 'restore'); assert.equal(r.code, 0, r.says); assert.match(r.says, /The files are uploaded/)
  for (const b of ['shop', 'originals']) { const { data, error } = await st.from(b).download(name); assert.ifError(error); assert.ok(Buffer.from(await data.arrayBuffer()).equals(bytes), b + ' came back different') }
  const q = "select (select md5(string_agg(p::text, '|' order by id)) from public.products p) || (select md5(string_agg(s::text, '|')) from public.shop_settings s)"; assert.equal(ask(url, q), ask(LOCAL, q), 'products or settings differ')
  ask(url, "insert into auth.users (id, email) values (gen_random_uuid(), 'x@test.example')"); r = run('backup', 'restore'); assert.notEqual(r.code, 0); assert.match(r.says, /in use/); delete env.RESTORE_URL; delete env.RESTORE_FILES
})
test('the list of what is missing: practice settings are never good enough', () => {
  rmSync(env.LIVE_FILE, { force: true }); assert.match(run('check-live').says, /no store\/\.env\.live yet/)
  const E = process.env, r = live({ SITE_URL: 'http://localhost:5190', SUPABASE_URL: E.SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: E.SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: E.SUPABASE_SECRET_KEY, RAZORPAY_URL: E.RAZORPAY_URL, RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: E.RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: E.RAZORPAY_WEBHOOK_SECRET, CRON_SECRET: E.CRON_SECRET, LINK_SECRET: E.LINK_SECRET, NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA', TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA', DATABASE_URL: LOCAL })
  assert.equal(r.code, 1); for (const s of ['SITE_URL has to be', 'would stay closed', 'CRON_SECRET protects', 'LINK_SECRET protects', 'keys for tests', 'have to be the live pair', 'has to be new for the live webhook', 'only for practice', 'RESEND_API_KEY and MAIL_FROM are missing', 'have to come from the online project', 'These are our samples', 'None of your own products', 'Not ready: ']) assert.ok(r.says.includes(s), `does not say "${s}":\n${r.says}`)
  for (const s of ['A stranger cannot read any private table', "cannot use the server's own functions", 'Sign-in works with emailed codes only', 'database files are in', 'let go of their pieces']) assert.ok(r.says.includes('✓ ' + s) || new RegExp(`✓ .*${s}`).test(r.says), `should be fine: ${s}\n${r.says}`); assert.ok(!r.says.includes('STOP'))
})
test('with proper settings only what is really missing is left', () => {
  const x = n => 'x'.repeat(n), r = live({ SITE_URL: 'https://shop.example', NEXT_PUBLIC_SHOP_OPEN: 'yes', CRON_SECRET: 'c' + x(40), LINK_SECRET: 'l' + x(40), NEXT_PUBLIC_TURNSTILE_SITE_KEY: '0x4AAAAAAAsitekey', TURNSTILE_SECRET_KEY: '0x4AAAAAAAsecret' + x(20), SUPABASE_FORWARD_IP: 'yes', RAZORPAY_KEY_ID: 'rzp_live_abc', RAZORPAY_KEY_SECRET: 's' + x(20), RAZORPAY_WEBHOOK_SECRET: 'w' + x(20), RESEND_API_KEY: 're_' + x(20), MAIL_FROM: 'Shop <orders@mail.shop.example>', SHIPROCKET_EMAIL: 'api@shop.example', SHIPROCKET_PASSWORD: 'p' + x(20), SHIPROCKET_HOOK_TOKEN: 't' + x(20) })
  assert.match(r.says, /Not ready: 2 to fix/, r.says); assert.match(r.says, /come from the online project/); assert.match(r.says, /DATABASE_URL is missing/)
})

/* npm run online
   Puts the shop online at Cloudflare, with the settings in store/.env.live. Run it again for every new version.
   With a free address (SITE_URL=https://your-name.pages.dev) it also makes the front door there. First sign in once: npx wrangler login
   "-- check" only looks at the settings and the account, and changes nothing. */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { door, from, names, newCopy, open, pack, stop, throwAway, wrangler } from './pack.mjs'
const file = join(from, '.env.live'), read = f => existsSync(f) ? parseEnv(readFileSync(f, 'utf8')) : {}, live = read(file), mine = read(join(from, '.env.local')), look = process.argv.includes('check')
// nothing of this computer's own settings may slip in, also not from the terminal
const env = { ...process.env }; for (const k of [...names, 'RAZORPAY_URL', 'SHIPROCKET_URL']) delete env[k]
Object.assign(env, { WRANGLER_SEND_METRICS: 'false', NEXT_TELEMETRY_DISABLED: '1' })
const cf = (args, o = {}) => { const r = spawnSync(process.execPath, [wrangler(from), ...args], { cwd: from, env, encoding: 'utf8', ...o }); if (r.status) stop(`Cloudflare did not take "${args.slice(0, 3).join(' ')}":\n` + ((r.stdout ?? '') + (r.stderr ?? '')).slice(-1500)); return r.stdout ?? '' }
const list = args => { const t = cf(args); return JSON.parse(t.slice(t.indexOf('['))) }
let to; for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (to) throwAway(to); process.exit(1) })
try {
  if (!existsSync(file)) stop('There is no store/.env.live yet. Copy .env.example to .env.live and fill in the values of the online shop.')
  const wrong = [], must = (ok, t) => { if (!ok) wrong.push('  ' + t) }, site = URL.canParse(live.SITE_URL ?? '') ? new URL(live.SITE_URL) : null
  must(site?.protocol === 'https:' && site.pathname === '/', 'SITE_URL has to be the full address, like https://your-name.pages.dev')
  must(/^https:\/\//.test(live.SUPABASE_URL ?? ''), 'SUPABASE_URL has to be the address of the online project (https://...).'); must(/^sb_publishable_/.test(live.SUPABASE_PUBLISHABLE_KEY ?? ''), 'SUPABASE_PUBLISHABLE_KEY starts with sb_publishable_'); must(/^sb_secret_/.test(live.SUPABASE_SECRET_KEY ?? ''), 'SUPABASE_SECRET_KEY starts with sb_secret_')
  for (const k of ['CRON_SECRET', 'LINK_SECRET']) must((live[k] ?? '').length >= 32, `${k} is missing. Make one: openssl rand -hex 24`)
  for (const [k, v] of Object.entries(live)) { if (v && v === mine[k] && /SECRET|KEY|PASSWORD|TOKEN/.test(k) && k !== 'HF_TOKEN') wrong.push(`  ${k} is the one from this computer. The online shop needs its own.`); if (['RAZORPAY_URL', 'SHIPROCKET_URL'].includes(k) && v) wrong.push(`  ${k} is only for practice on this computer. Take it out.`) }
  if (wrong.length) stop('Not yet. In store/.env.live:\n' + wrong.join('\n'))
  if (spawnSync(process.execPath, [wrangler(from), 'whoami', '--json'], { cwd: from, env, stdio: 'ignore' }).status) stop('Sign in to Cloudflare first: npx wrangler login')
  const free = /^([a-z0-9-]+)\.pages\.dev$/.exec(site.hostname)?.[1]
  if (look) console.log(`Ready to go to ${site.origin}${free ? ', through the free front door' : ''}.`)
  else {
    // the two stores, made the first time
    const pages = () => list(['kv', 'namespace', 'list']).find(x => x.title === 'twinix-store-pages')?.id, tags = () => list(['d1', 'list', '--json']).find(x => x.name === 'twinix-store-tags')?.uuid
    if (!pages()) cf(['kv', 'namespace', 'create', 'twinix-store-pages']); if (!tags()) cf(['d1', 'create', 'twinix-store-tags', '--location', 'apac'])
    const kv = pages(), d1 = tags(); if (!kv || !d1) stop('The two stores are not there yet. Run it again in a minute.')
    // the free address, before the slow part. --force: a normal Pages project, some versions of the tool make a Worker of it otherwise
    if (free) {
      const mine = () => list(['pages', 'project', 'list', '--json']).find(p => p['Project Name'] === free)
      if (!mine()) cf(['pages', 'project', 'create', free, '--production-branch', 'main', '--force'])
      const got = mine()?.['Project Domains'] ?? ''; if (!got.split(', ').includes(site.host)) stop(`${site.host} belongs to somebody else. Cloudflare gave ${got || 'nothing'}. Choose another name in SITE_URL.`)
    }
    Object.assign(env, Object.fromEntries(names.filter(k => live[k] && k !== 'DATABASE_URL').map(k => [k, live[k]])))
    to = newCopy(); pack(to, env)
    const at = join(to, 'wrangler.jsonc'); let set = readFileSync(at, 'utf8').replace('"NEXT_INC_CACHE_KV", "id": "made-at-launch"', `"NEXT_INC_CACHE_KV", "id": "${kv}"`).replace('"database_id": "made-at-launch"', `"database_id": "${d1}"`)
    if (!free) set = set.replace('"workers_dev": false,', `"workers_dev": false, "routes": [{ "pattern": "${site.hostname}", "custom_domain": true }],`)
    if (set.includes('made-at-launch')) stop('wrangler.jsonc looks different than expected.'); writeFileSync(at, set)
    const keys = join(to, '.keys.json'); writeFileSync(keys, JSON.stringify(Object.fromEntries(names.filter(k => live[k] && k !== 'DATABASE_URL' && !k.startsWith('NEXT_PUBLIC_')).map(k => [k, live[k]]))), { mode: 0o600 })
    console.log('Sending the shop to Cloudflare.'); const go = (cwd, a) => { const r = spawnSync(process.execPath, a, { cwd, env, stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status) stop('Cloudflare did not take it. The lines above say why.') }
    go(to, [open(to), 'deploy', '--', '--secrets-file', keys])
    if (free) {
      go(door(to, site.host, free), [wrangler(to), 'pages', 'deploy', '--branch', 'main', '--commit-dirty=true'])
    }
    // a new address reaches Cloudflare's servers one by one, so it counts as online after 10 good answers in a row
    let good = 0, last; for (const end = Date.now() + 5 * 60e3; good < 10 && Date.now() < end;) { const r = await fetch(site.origin + '/help', { headers: { connection: 'close' }, signal: AbortSignal.timeout(12000) }).catch(() => null); last = r?.status ?? 'nothing'; await r?.body?.cancel(); good = r?.ok ? good + 1 : 0; if (!r?.ok) await new Promise(x => setTimeout(x, 3000)) }
    console.log(good === 10 ? `\nThe shop is online: ${site.origin}` : `\nIt is sent, but ${site.origin} does not answer every time yet (last answer: ${last}). A new address can take a few minutes more.`)
  }
} catch (e) { console.error(String(e.message ?? e)); process.exitCode = 1 }
if (to) throwAway(to)

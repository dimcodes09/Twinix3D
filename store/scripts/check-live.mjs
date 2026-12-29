/* npm run check:live   Says what is still missing before the shop may open. Reads store/.env.live, the settings for the online shop (same names as .env.example, plus DATABASE_URL).
   It only looks: nothing is changed, sent or bought, and no key is ever shown. With "-- offline" it does not ask Razorpay, Resend or the website. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { ask, toolsReady } from './pg.mjs'
const root = resolve(import.meta.dirname, '..'), file = resolve(process.env.LIVE_FILE ?? join(root, '.env.live')), offline = process.argv.includes('offline'), read = f => existsSync(f) ? parseEnv(readFileSync(f, 'utf8')) : {}
if (!existsSync(file)) { console.error('There is no store/.env.live yet. Copy .env.example to .env.live and fill in the values of the online shop. It stays on this computer.'); process.exit(1) }
const e = read(file), mine = read(join(root, '.env.local')), found = { no: 0, look: 0 }
const line = (mark, t) => console.log(`  ${mark} ${t}`), ok = t => line('✓', t), no = t => { found.no++; line('✗', t) }, look = t => { found.look++; line('!', t) }, must = (good, yes, not) => { if (good) ok(yes); else no(not); return !!good }, part = t => console.log('\n' + t)
const get = (u, o = {}) => fetch(u, { redirect: 'manual', ...o, signal: AbortSignal.timeout(12000) }), local = u => /\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(u ?? ''), host = (() => { try { return new URL(e.SITE_URL).hostname } catch { return '' } })()

part('Website')
must(/^https:\/\/[^/]+\/?$/.test(e.SITE_URL ?? '') && !local(e.SITE_URL) && !/\.(workers|pages)\.dev$/.test(host), 'The address is your own domain, with https.', 'SITE_URL has to be the address customers type, like https://your-shop.in')
must(e.NEXT_PUBLIC_SHOP_OPEN === 'yes', 'The shop is set to open.', 'NEXT_PUBLIC_SHOP_OPEN is not "yes", so the shop would stay closed. Set it as the last thing.')
for (const [k, what] of [['CRON_SECRET', 'the timers'], ['LINK_SECRET', 'the links in emails']]) must((e[k] ?? '').length >= 32 && e[k] !== mine[k], `${k} is long and not the one from this computer.`, `${k} protects ${what}. Make a new one: openssl rand -hex 24`)
const bot = [e.NEXT_PUBLIC_TURNSTILE_SITE_KEY, e.TURNSTILE_SECRET_KEY]; must(bot.every(Boolean) && !bot.some(k => /^[123]x0{10}/.test(k)), 'The robot check is on.', bot.some(k => /^[123]x0{10}/.test(k ?? '')) ? 'The robot check still has Cloudflare\'s keys for tests. They let everybody in.' : 'The robot check needs both keys from Cloudflare > Turnstile. With only one, or none, it is off.')
if (e.SUPABASE_FORWARD_IP === 'yes') ok('The login service is told each visitor\'s address.'); else look('SUPABASE_FORWARD_IP is not "yes". Then all visitors share one limit for sign-ins. Switch on Authentication > Rate Limits > IP address forwarding in Supabase first.')
if (e.GOOGLE_SITE_VERIFICATION) ok('The Google Search Console code is there.'); else look('No Google Search Console code yet. You can add it later.')

part('Payments')
const payKeys = must(/^rzp_live_\w+$/.test(e.RAZORPAY_KEY_ID ?? '') && e.RAZORPAY_KEY_SECRET, 'Razorpay has live keys.', 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET have to be the live pair (it starts with rzp_live_).')
must((e.RAZORPAY_WEBHOOK_SECRET ?? '').length >= 16 && ![mine.RAZORPAY_WEBHOOK_SECRET, e.RAZORPAY_KEY_SECRET].includes(e.RAZORPAY_WEBHOOK_SECRET), 'The webhook has its own new secret.', 'RAZORPAY_WEBHOOK_SECRET has to be new for the live webhook, at least 16 letters: not the one from the tests, and not the key secret.')
for (const k of ['RAZORPAY_URL', 'SHIPROCKET_URL']) if (e[k]) no(`${k} is only for practice on this computer. Take it out.`)
if (payKeys && !offline) { const r = await get('https://api.razorpay.com/v1/payments?count=1', { headers: { Authorization: 'Basic ' + Buffer.from(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`).toString('base64') } }).catch(() => null); if (!r) look('Razorpay did not answer. Try again.'); else must(r.ok, 'Razorpay accepts the keys.', `Razorpay refuses the keys (${r.status}).`) }

part('Emails and parcels')
const from = /@([\w.-]+)>?$/.exec(e.MAIL_FROM ?? '')?.[1], mailOk = must(/^re_/.test(e.RESEND_API_KEY ?? '') && from, 'Resend has a key and a sender address.', 'RESEND_API_KEY and MAIL_FROM are missing. Without them nobody gets an order email.')
if (mailOk && host && !(from === host || from.endsWith('.' + host) || host.endsWith('.' + from))) look(`Emails come from ${from}, the shop is at ${host}. Customers trust one name more.`)
if (/^re_/.test(e.RESEND_API_KEY ?? '') && from && !offline) { const r = await get('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + e.RESEND_API_KEY } }).catch(() => null), b = await r?.json().catch(() => null), d = b?.data?.find(x => from === x.name || from.endsWith('.' + x.name)); if (r?.ok) must(d?.status === 'verified', 'Resend has checked your domain.', `Resend has not checked ${from} yet. See Resend > Domains.`); else if (b?.name === 'restricted_api_key') ok('The Resend key may only send. That is the safe kind. See for yourself that the domain says "Verified" there.'); else look('Resend did not accept the question about your domain. Check the key.') }
if (e.SHIPROCKET_EMAIL && e.SHIPROCKET_PASSWORD) { ok('Shiprocket has its sign-in.'); must((e.SHIPROCKET_HOOK_TOKEN ?? '').length >= 16 && e.SHIPROCKET_HOOK_TOKEN !== mine.SHIPROCKET_HOOK_TOKEN, 'Its news has a new token.', 'SHIPROCKET_HOOK_TOKEN has to be a new long random text.') } else look('No Shiprocket account. Parcels can still be sent by hand: type the courier and number in the order.')
if (e.PHOTO3D_URL && (local(e.PHOTO3D_URL) || e.PHOTO3D_OWN !== 'yes' || !e.HF_TOKEN)) look('Photo to 3D is not ready for customers. It needs your own copy of the tool (PHOTO3D_OWN=yes) and a key. The rest of the shop works without it.')

part('Database')
const keys = must(/^https:\/\//.test(e.SUPABASE_URL ?? '') && /^sb_publishable_/.test(e.SUPABASE_PUBLISHABLE_KEY ?? '') && /^sb_secret_/.test(e.SUPABASE_SECRET_KEY ?? '') && e.SUPABASE_SECRET_KEY !== mine.SUPABASE_SECRET_KEY, 'It has the address and keys of the online project.', 'SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (sb_publishable_...) and SUPABASE_SECRET_KEY (sb_secret_...) have to come from the online project, not from this computer.')
if (e.SUPABASE_URL && e.SUPABASE_PUBLISHABLE_KEY) try {
  // what a stranger with the public key gets
  const pub = { apikey: e.SUPABASE_PUBLISHABLE_KEY }, open = []; must((await get(e.SUPABASE_URL + '/rest/v1/shop_settings?select=complaints', { headers: pub })).ok, 'It answers, and the newest tables are there.', 'It does not answer as expected. Run: npx supabase db push')
  for (const t of ['orders', 'order_items', 'payments', 'refunds', 'profiles', 'addresses', 'staff', 'audit_log', 'product_private', 'quote_requests', 'quote_files', 'returns', 'return_upi', 'emails', 'running_costs', 'spendings', 'photo_models']) { const r = await get(`${e.SUPABASE_URL}/rest/v1/${t}?limit=1`, { headers: pub }); if (r.ok && (await r.json()).length) open.push(t) }
  must(!open.length, 'A stranger cannot read any private table.', 'STOP: strangers can read ' + open.join(', '))
  const r = await get(e.SUPABASE_URL + '/rest/v1/rpc/take_attempt', { method: 'POST', headers: { ...pub, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: 'x', p_max: 1, p_seconds: 1 }) }); must(!r.ok, 'A stranger cannot use the server\'s own functions.', 'STOP: strangers can call the server\'s own functions. Run lines 8 to 11 of the first database file.')
  // the login settings from supabase/config.jsonc
  const a = await (await get(e.SUPABASE_URL + '/auth/v1/settings', { headers: pub })).json(); must(a.external?.email && !a.disable_signup && !a.mailer_autoconfirm && !a.external?.phone && !a.external?.anonymous_users, 'Sign-in works with emailed codes only.', 'The login settings are not ours yet. Run: npx supabase config push')
} catch (x) { no('The database cannot be reached: ' + String(x.message ?? x).slice(0, 120)) }
if (!e.DATABASE_URL) no('DATABASE_URL is missing (Supabase > Connect > Session pooler). It is needed for the daily copy, and for the checks below.')
else if (!toolsReady()) look('Start Docker and run "npm run db" to check what is in the database.')
else try {
  const d = JSON.parse(ask(e.DATABASE_URL, `select json_build_object(
    'files', (select json_agg(version) from supabase_migrations.schema_migrations), 'rules', (select row_to_json(s) from public.shop_settings s), 'costs', (select sure from public.running_costs), 'spools', (select count(*) from public.filament where counted),
    'timer', (select count(*) from cron.job where command like '%let_go%' and active), 'orders', (select count(*) from public.orders), 'fake', (select count(*) from auth.users where email like '%.example') + (select count(*) from public.staff where email like '%.example'),
    'owners', (select count(*) from public.staff s where role = 'owner' and active and exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified')),
    'shop', (select coalesce(json_agg(json_build_object('name', p.name, 'slug', p.slug, 'about', p.about, 'shot', p.shot, 'photos', p.photos, 'share', p.share, 'cost', (select cost from public.product_private x where x.product_id = p.id)) order by p.name), '[]') from public.products p where live))`)), r = d.rules, l = d.shop, names = x => x.map(p => p.name).join(', ')
  const files = readdirSync(join(root, 'supabase/migrations')).map(f => f.split('_')[0]), miss = files.filter(f => !d.files?.includes(f)); must(!miss.length, `All ${files.length} database files are in.`, `${miss.length} database files are missing. Run: npx supabase db push`)
  must(d.timer > 0, 'Unpaid orders let go of their pieces by themselves.', 'The database timer is missing. Switch on "pg_cron" in Supabase > Database > Extensions, then run the two cron lines of 20261226000002_orders.sql.')
  must(d.owners > 0, `${d.owners === 1 ? 'An owner has' : d.owners + ' owners have'} an authenticator app set up.`, 'No owner can sign in yet. Run "npm run owner" for the online shop, then sign in once and set up the authenticator app.')
  if (d.owners === 1) look('There is one owner. If that phone is lost, nobody gets in. Add a second person you trust, or keep the setup key on paper.')
  must(!d.fake, 'No test accounts.', `${d.fake} test accounts are in there. The online shop has to start with an empty database.`)
  if (d.orders) look(`There are ${d.orders} orders already. If these are tests, start again with an empty database, because invoice numbers may not have gaps.`)
  part('Your business')
  for (const [k, what] of [['legal_name', 'business name'], ['address', 'address'], ['state', 'state'], ['email', 'email for customers'], ['whatsapp', 'WhatsApp number'], ['complaints', 'person who answers complaints']]) must(r[k], `The ${what} is filled in.`, `The ${what} is missing. Admin > Settings.`)
  if (r.gstin) ok('The shop has a GSTIN, so it delivers everywhere.'); else look(`Without a GSTIN the shop delivers only inside ${r.state || 'your state'}. That is right if you are not registered. Your CA knows.`)
  if (d.costs) ok('Your own costs are filled in.'); else look('Your costs are still guesses, so the profit is a guess. Accounts > My costs.')
  if (d.spools) ok('Your filament is counted.'); else look('No filament counted yet, so nothing warns you when a colour runs low. Admin > Stock.')
  part('Products')
  const sample = l.filter(p => p.shot?.startsWith('/shots/')), mineToo = l.filter(p => !p.shot?.startsWith('/shots/'))
  must(mineToo.length, `${mineToo.length} of your own products are in the shop.`, 'None of your own products is in the shop yet.'); if (sample.length) no(`These are our samples, with made-up prices: ${names(sample)}. Hide them, or print one, weigh it, and make it yours with your own photo.`)
  const thin = mineToo.filter(p => !p.photos?.length), free = mineToo.filter(p => p.cost === null), mute = mineToo.filter(p => (p.about ?? '').length < 40)
  if (thin.length) look(`No real photo yet: ${names(thin)}. People buy what they can see.`); if (free.length) look(`No making cost: ${names(free)}. The profit uses a guess for these.`); if (mute.length) look(`Hardly any description: ${names(mute)}. Google and customers both read it.`)
} catch (x) { no('What is in the database could not be checked: ' + String(x.message ?? x).split('\n')[0].slice(0, 200)) }

if (host && !local(e.SITE_URL) && !offline) {
  part('The website, as it is online now')
  const at = e.SITE_URL.replace(/\/$/, ''), r = await get(at + '/').catch(() => null)
  if (!r) look(`${host} does not answer yet.`)
  else {
    const html = await r.text(); must(r.status === 200, 'The home page opens.', `The home page answers with ${r.status}.`); must(/frame-ancestors 'none'/.test(r.headers.get('content-security-policy') ?? ''), 'The safety rules for browsers are sent.', 'The safety rules (Content-Security-Policy) are not sent.')
    must(!/name="robots" content="noindex/.test(html), 'Google may list it.', 'It still tells Google to stay away. Build it again with NEXT_PUBLIC_SHOP_OPEN=yes.'); must((await get(at + '/sitemap.xml').then(x => x.text(), () => '')).includes('<loc>'), 'The list of pages for Google is there.', 'The list of pages for Google is empty.')
    for (const [p, what] of [['/pay/razorpay', 'payment news'], ['/pay/check', 'the hourly timer'], ['/mail/send', 'the email timer'], ['/parcel/news', 'parcel news']]) { const x = await get(at + p, { method: 'POST', body: '{}' }).catch(() => null); must(x?.status === 401, `Strangers cannot send ${what}.`, `The door for ${what} answers a stranger with ${x?.status ?? 'nothing'} instead of 401.`) }
    const plain = await get(`http://${host}/`).catch(() => null); if (plain) must([301, 302, 307, 308].includes(plain.status), 'http goes to https.', 'http does not go to https. Cloudflare > SSL/TLS > Edge Certificates > Always Use HTTPS.')
  }
}
console.log(found.no ? `\nNot ready: ${found.no} to fix${found.look ? `, ${found.look} to look at` : ''}.` : `\nReady to open.${found.look ? ` ${found.look} things to look at, none of them stops you.` : ''} Then make one small real payment and refund it.`); process.exit(found.no ? 1 : 0)

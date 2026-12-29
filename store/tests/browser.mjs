/* A real Chrome for the tests, driven without any extra library. */
import { spawn, execFileSync } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
if (!/127\.0\.0\.1|localhost/.test(process.env.SUPABASE_URL)) throw Error('Only run this on the local database.')
export const site = process.env.SITE ?? 'http://localhost:5190', run = randomUUID().slice(0, 6), mail = n => `${n}-${run}@test.example`, wait = ms => new Promise(r => setTimeout(r, ms)), shots = process.env.SHOTS
export const sql = q => execFileSync('docker', ['exec', 'supabase_db_twinix', 'psql', '-U', 'postgres', '-qAt', '-c', q], { encoding: 'utf8' }).trim()
export const totp = (b32, t = Date.now()) => { const bits = [...b32].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(t / 30000))); const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)))).update(n).digest(); return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0') }
export async function codeFor(to) { for (let i = 0; i < 40; i++) { const m = (await (await fetch(`http://localhost:54324/api/v1/search?query=${encodeURIComponent(`to:${to} subject:"sign-in code"`)}`)).json()).messages[0]; if (m) return m.Subject.match(/\d{8}/)[0]; await wait(150) } throw Error('no email for ' + to) }
let chrome, ws, id = 0; const wants = new Map(), hear = new Map(), prof = mkdtempSync(join(tmpdir(), 'twinix-')), port = 9300 + Math.floor(Math.random() * 600)
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wants.set(++id, r => r.error ? no(Error(method + ': ' + r.error.message)) : ok(r.result)); ws.send(JSON.stringify({ id, method, params, sessionId })) })
export async function person(width = 1200) { // a separate browser with its own cookies
  const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true })
  const errors = [], posts = []; hear.set(s, m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' ')); if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST') posts.push(m.params.request) })
  await send('Page.enable', {}, s); await send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('securitypolicyviolation', e => console.error('refused by our own rules: ' + e.violatedDirective + ' ' + e.blockedURI))` }, s);  await send('Runtime.enable', {}, s); await send('Network.enable', {}, s); await send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 600 }, s)
  const js = async x => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value }
  const until = async (x, what = x) => { for (let i = 0; i < 80; i++) { if (await js(`return !!(${x})`).catch(() => false)) return; await wait(100) } throw Error(`never happened: ${what}. Page says: ` + await js('return location.pathname+" "+document.body.innerText.slice(0,500)')) }
  const sees = t => until(`document.body.innerText.includes(${JSON.stringify(t)})`, 'text ' + t)
  return { js, until, sees, errors, posts,
    go: async p => { await send('Page.navigate', { url: site + p }, s); await wait(150); await until('document.readyState==="complete" && document.querySelector("h1") && Object.keys(document.querySelector("h1")).some(k=>k.startsWith("__react"))', 'loaded ' + p) },
    type: (sel, v) => js(`const e=document.querySelector(${JSON.stringify(sel)}),P=Object.getPrototypeOf(e);e.focus();Object.getOwnPropertyDescriptor(P,'value').set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))`),
    click: t => js(`const b=[...document.querySelectorAll('button,a')].find(b=>b.offsetParent&&b.innerText.trim().startsWith(${JSON.stringify(t)}));if(!b)throw Error('no button '+${JSON.stringify(t)});b.click()`),
    cdp: (m, o) => send(m, o, s), files: async paths => { const { root } = await send('DOM.getDocument', {}, s), { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' }, s); await send('DOM.setFileInputFiles', { nodeId, files: paths }, s) },
    cookies: async () => (await send('Network.getCookies', { urls: [site + '/', site + '/admin'] }, s)).cookies, setCookie: c => send('Network.setCookie', c, s),
    pic: async n => { if (!shots) return; mkdirSync(shots, { recursive: true }); await wait(250); writeFileSync(join(shots, n + '.png'), Buffer.from((await send('Page.captureScreenshot', { captureBeyondViewport: false }, s)).data, 'base64')) } }
}
/* a signed-in member of staff, second step included */
export async function staff(db, name, role) {
  const p = await person(), { data } = await db.auth.admin.createUser({ email: mail(name), email_confirm: true }); const { error } = await db.from('staff').insert({ user_id: data.user.id, email: mail(name), role }); if (error) throw error
  await p.go('/admin/login'); await p.type('input[type=email]', mail(name)); await p.click('Send me a code'); await p.sees('If this email has access'); await p.type('input.code', await codeFor(mail(name))); await p.sees('Set up your second step'); await p.until('document.querySelector(".secret")')
  await p.type('input.code', totp(await p.js('return document.querySelector(".secret").textContent.replace(/\\s/g,"")'))); await p.until('location.pathname!=="/admin/login"'); return p
}
export async function openChrome() {
  await fetch(site + '/help').catch(() => { throw Error('Start the shop first: npm run build, then npm start') })
  chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'], { stdio: 'ignore' })
  let v; for (let i = 0; i < 60 && !v; i++) { await wait(150); v = await fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.json()).catch(() => null) }
  ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wants.get(m.id)?.(m); else hear.get(m.sessionId)?.(m) }
}
export async function closeChrome() { ws?.close(); chrome?.kill(); await wait(400); rmSync(prof, { recursive: true, force: true, maxRetries: 5 }) }

/* npm run bank: a pretend Razorpay for this computer, for when there are no Razorpay test keys yet. It also opens the practice courier (courier.mjs).
   It answers the same requests, signs the same way and calls the shop back the same way. No money exists here. */
import { createHmac, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
const { RAZORPAY_URL, RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook, SITE = 'http://localhost:5190' } = process.env
if (process.env.SHIPROCKET_URL) await import('./courier.mjs')
if (!RAZORPAY_URL) { console.log('Your own Razorpay keys are in .env.local, so the practice bank is not needed.'); if (!process.env.SHIPROCKET_URL) process.exit(0) }
const refunds = new Map(), byKey = new Map(), next = {}, orders = new Map(), seen = new Set(), name = p => p + '_' + randomBytes(7).toString('hex'), sign = (t, k) => createHmac('sha256', k).update(t).digest('hex'), all = o => [...o.payments.values()]
const payment = id => [...orders.values()].find(o => o.payments.has(id))?.payments.get(id)
async function call(event, o, p, f) { // tells the shop, like Razorpay would, and tries again if it does not answer
  const body = JSON.stringify({ entity: 'event', event, contains: f ? ['refund', 'payment'] : ['payment'], payload: { ...(f && { refund: { entity: f } }), payment: { entity: p } }, created_at: Math.floor(Date.now() / 1000) })
  for (let i = 0; i < 5; i++) { const r = await fetch(SITE + '/pay/razorpay', { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': sign(body, hook), 'X-Razorpay-Event-Id': name('evt') } }).catch(() => null); if (r?.ok) return; await new Promise(r => setTimeout(r, 1000 * 2 ** i)) }
}
const page = `(() => {
  const at = ${JSON.stringify(RAZORPAY_URL)}, css = 'dialog.bank{border:0;border-radius:24px;padding:0;width:min(400px,calc(100vw - 32px));font:500 17px/1.45 system-ui;color:#16202e;box-shadow:0 30px 90px #0006}dialog.bank::backdrop{background:#0b1526b0}.bank div{padding:26px;display:grid;gap:12px}.bank b{font-size:30px}.bank i{font-style:normal;background:#fff3c2;border-radius:10px;padding:8px 12px;font-size:15px}.bank button{font:600 17px system-ui;min-height:50px;border-radius:12px;border:2px solid #cfd6e0;background:#fff;color:inherit;cursor:pointer}.bank button.go{background:#1463ff;border-color:#1463ff;color:#fff}.bank p{margin:0}.bank .no{color:#b3261e}'
  window.Razorpay = class {
    constructor(o) { this.o = o; this.heard = {} } on(e, f) { this.heard[e] = f }
    open() {
      const o = this.o, d = document.createElement('dialog'); d.className = 'bank'; d.innerHTML = '<style>' + css + '</style><div><i>Practice payment. No money moves.</i><p class="who"></p><b></b><p class="no" role="alert"></p><button class="go">Pay with UPI</button><button class="bycard">Pay by card</button><button class="fail">Make the payment fail</button><button class="close">Close without paying</button></div>'
      d.querySelector('.who').textContent = o.name + ', ' + o.description; d.querySelector('b').textContent = '₹' + (o.amount / 100).toLocaleString('en-IN')
      const end = () => { d.close(); d.remove(); clearTimeout(t) }, off = () => { end(); o.modal?.ondismiss?.() }, t = setTimeout(off, (o.timeout ?? 1200) * 1000)
      const pay = async method => { const r = await fetch(at + '/practice/pay', { method: 'POST', body: JSON.stringify({ order_id: o.order_id, key: o.key, method }) }), j = await r.json(); if (!r.ok) return d.querySelector('.no').textContent = j.error.description; end(); o.handler?.(j) }
      d.querySelector('.go').onclick = () => pay('upi'); d.querySelector('.bycard').onclick = () => pay('card')
      d.querySelector('.fail').onclick = () => { d.querySelector('.no').textContent = 'Payment failed. Try another way to pay.'; this.heard['payment.failed']?.({ error: { code: 'BAD_REQUEST_ERROR', description: 'Payment failed', metadata: { order_id: o.order_id } } }) }
      d.querySelector('.close').onclick = off; d.oncancel = e => { e.preventDefault(); off() }; document.body.append(d); d.showModal()
    }
  }
})()`
const bank = createServer(async (q, a) => {
  const say = (status, j) => { a.writeHead(status, { 'Content-Type': typeof j === 'string' ? 'text/javascript' : 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }); a.end(typeof j === 'string' ? j : JSON.stringify(j)) }, bad = (d, s = 400) => say(s, { error: { code: 'BAD_REQUEST_ERROR', description: d } })
  try {
    let raw = ''; for await (const c of q) raw += c
    const b = raw ? JSON.parse(raw) : {}, u = q.url, m = u.match(/^\/v1\/(orders|payments)\/(\w+)\/(payments|capture|refund|refunds)(?:\?.*)?$/)
    if (q.method === 'OPTIONS') return say(200, {})
    if (u === '/v1/checkout.js') return say(200, page)
    if (u === '/practice/pay') { // what happens inside Razorpay's own window. The extra fields are for tests
      const o = orders.get(b.order_id); if (!o || b.key !== id) return bad('Order not found'); if (o.status === 'paid' && !b.twice) return bad('This order is already paid.')
      const p = { id: name('pay'), entity: 'payment', amount: b.amount ?? o.amount, currency: 'INR', status: b.authorized ? 'authorized' : 'captured', order_id: o.id, method: b.method ?? 'upi', captured: !b.authorized, fee: Math.round((b.amount ?? o.amount) * .0236), tax: Math.round((b.amount ?? o.amount) * .0036) }; o.payments.set(p.id, p); if (!b.authorized) o.status = 'paid'
      if (!b.silent) setTimeout(() => { if (b.authorized) return call('payment.authorized', o, { ...p }); call('payment.captured', o, p); call('order.paid', o, p) }, b.after ?? 400)
      return say(200, { razorpay_payment_id: p.id, razorpay_order_id: o.id, razorpay_signature: sign(o.id + '|' + p.id, secret) })
    }
    if (u === '/practice/next') { Object.assign(next, b); return say(200, {}) } // for tests: how the next refund goes. silent: it works, but the answer gets lost. poor, busy, late (first on its way), fail (on its way, then not)
    if (u === '/practice/settle') { const f = refunds.get(b.id); f.status = b.status; const p = payment(f.payment_id); if (b.status === 'failed') p.amount_refunded -= f.amount; if (!b.silent) call('refund.' + b.status, null, p, f); return say(200, f) }
    if (q.headers.authorization !== 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64')) return bad('Authentication failed', 401)
    if (u === '/v1/orders' && q.method === 'POST') {
      if (!Number.isInteger(b.amount) || b.amount < 100) return bad('The amount must be at least INR 1.00'); if (b.receipt?.length > 40 || seen.has(b.receipt)) return bad('Duplicate request'); if (b.receipt) seen.add(b.receipt)
      const o = { id: name('order'), entity: 'order', amount: b.amount, amount_paid: 0, currency: b.currency, receipt: b.receipt, status: 'created' }; orders.set(o.id, { ...o, payments: new Map() }); return say(200, o)
    }
    if (m?.[1] === 'orders') { const o = orders.get(m[2]); return o ? say(200, { entity: 'collection', count: o.payments.size, items: all(o) }) : bad('The id provided does not exist') }
    if (m?.[1] === 'payments' && m[3] === 'refunds') return payment(m[2]) ? say(200, { entity: 'collection', items: [...refunds.values()].filter(f => f.payment_id === m[2]) }) : bad('The id provided does not exist')
    if (m?.[1] === 'payments' && m[3] === 'refund') {
      const p = payment(m[2]), key = q.headers['x-refund-idempotency'], how = next.refund; next.refund = ''; if (!p) return bad('The id provided does not exist')
      if (how === 'busy') return bad('Request failed because another payment operation is in progress.'); if (how === 'down') return bad('Server error', 500); if (how === 'poor') return bad('Your account does not have enough balance to carry out the refund operation.')
      if (key && byKey.has(key)) { const [was, f] = byKey.get(key); return was === raw ? say(200, f) : bad('Different request with the same idempotency key has already been processed.', 409) }
      if (b.receipt && [...refunds.values()].some(f => f.payment_id === p.id && f.receipt === b.receipt)) return bad('Duplicate receipt found for this refund request.')
      const amount = b.amount ?? p.amount - (p.amount_refunded ?? 0); if (p.status !== 'captured' && p.status !== 'refunded') return bad('The payment status should be captured for action to be taken.'); if (!Number.isInteger(amount) || amount < 100) return bad('The amount must be at least INR 1.00.'); if (amount > p.amount - (p.amount_refunded ?? 0)) return bad('The refund amount provided is greater than amount captured.')
      const f = { id: name('rfnd'), entity: 'refund', amount, currency: 'INR', payment_id: p.id, notes: b.notes ?? [], receipt: b.receipt ?? null, status: how === 'late' ? 'pending' : 'processed', speed_requested: 'normal' }; refunds.set(f.id, f); if (key) byKey.set(key, [raw, f]); p.amount_refunded = (p.amount_refunded ?? 0) + amount; if (p.amount_refunded === p.amount) p.status = 'refunded'
      if (how === 'silent') return a.destroy(); if (!b.quiet) setTimeout(() => call(f.status === 'pending' ? 'refund.created' : 'refund.processed', null, p, { ...f }), 300); return say(200, f)
    }
    if (m?.[1] === 'payments') { const o = [...orders.values()].find(o => o.payments.has(m[2])), p = o?.payments.get(m[2]); if (!p) return bad('The id provided does not exist'); if (p.status !== 'authorized') return bad('This payment has already been captured'); if (b.amount !== p.amount) return bad('Capture amount must be equal to the amount authorized'); p.status = 'captured'; p.captured = true; o.status = 'paid'; return say(200, p) }
    bad('Not found', 404)
  } catch (e) { bad(String(e)) }
})
if (RAZORPAY_URL) bank.listen(Number(new URL(RAZORPAY_URL).port), '127.0.0.1', () => console.log('Practice bank is open. No money moves here.'))

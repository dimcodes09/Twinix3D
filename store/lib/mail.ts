/* What the shop's emails say. Plain functions: they read an order and give back a letter. Everything a customer typed goes through safe(). */
import { colour } from './colours'
import { courierName, own, tracking } from './courier'
import { material } from './materials'
import { lookOf, retKinds, type OrderView, type Status } from './orders'
import { themeOf } from './products'
import { lastDay, pieces, type RqView } from './requests'
import { inr, rupees } from './settings'
import type { Theme } from './theme'

export type Kind = 'received' | 'confirmed' | 'shipped' | 'tracking' | 'delivered' | 'cancelled' | 'refund' | 'back' | 'alert' | 'look' | 'quit' | 'wants'
export type Shop = { name: string; legalName: string; address: string; state: string; email: string; test: boolean }
export type Links = { order: string; invoice: string; admin: string }
export const mailNames: Record<Kind, string> = { received: 'We have your order', confirmed: 'Order confirmed', shipped: 'On its way', tracking: 'New tracking number', delivered: 'Delivered', cancelled: 'Cancelled', refund: 'Money back', back: 'About the return', alert: 'New order, to the owner', look: 'Look at this, to the owner', quit: 'Customer cancelled, to the owner', wants: 'Wants to return, to the owner' }
/* is the letter still true? The same rule as private.fits in the database */
export const fits = (k: Kind, s: Status) => ['alert', 'look', 'quit', 'wants', 'refund', 'back'].includes(k) || (k === 'received' ? s === 'new' : k === 'confirmed' ? ['confirmed', 'printing', 'packed'].includes(s) : k === 'tracking' ? s === 'shipped' : s === k)
export const safe = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const line = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim()

export function letter(kind: Kind, o: OrderView, shop: Shop, to: Links, flags: string[] = []) {
  const first = line(o.name).split(' ')[0].slice(0, 30), one = o.lines[0], t = themeOf(lookOf(one), one.colour), what = one.name + (o.lines.length > 1 ? ` and ${o.lines.length - 1} more` : '')
  const cash = o.pay === 'cod' && !o.paid, find = tracking(o.courier, o.tracking), link = find?.url, hand = o.courier === own
  const days = o.days === 1 ? '1 day' : `about ${o.days} days`, by = hand || !o.courier ? '' : courierName(o.courier), number = o.tracking ? `${by}, number ${o.tracking}` : by
  const pay = cash ? `Keep ${inr(o.total)} ready for the delivery person.` : ''
  const all = (o.back ?? []).reduce((n, b) => n + b.amount, 0), sum = rupees(all), last = o.back?.at(-1), money = last && { hand: last.hand, amount: o.back!.filter(b => b.at === last.at && b.hand === last.hand).reduce((n, b) => n + b.amount, 0) }, way = (o.back ?? []).reduce((n, b) => n + (b.hand ? 0 : b.amount), 0), more = !!money && all > money.amount, r = o.ret, fresh = tracking(r?.courier, r?.tracking), self = r?.courier === own
  const home = [shop.legalName || shop.name, ...shop.address.split(/\s*\n\s*/), shop.state].filter(Boolean).map(line).join(', ')
  const answer: [string, string, string[]] = !r || r.status === 'no' ? ['About your return', 'We cannot take it back.', [r?.reply ?? '']]
    : r.status === 'yes' ? ['Your return', 'Yes, send it back.', [r.reply, `Pack it well and send it to ${home}. Write ${o.no} on the parcel.`, r.kind === 'mind' ? 'You pay for sending it back.' : 'We pay for sending it back, so write to us before you book a courier.', r.how === 'new' ? 'When it is here, we send you a new one.' : 'When it is here, we send your money back.']]
    : r.how === 'refund' ? ['Your return', 'You get your money back.', [r.reply, r.back ? '' : 'You do not have to send anything back.', o.cash ? 'We pay it to your UPI ID. If you did not give us one, write to us with it.' : 'It goes back the way you paid. We write again when it is on its way.']]
    : r.status === 'done' ? ['Your new piece is on the way', 'A new one is coming.', [self ? 'We bring it to you ourselves.' : `It is with ${courierName(r.courier ?? 'Other courier')}${r.tracking ? `, number ${r.tracking}` : ''}. It may take a day before it shows anything.`, 'You pay nothing for it.']]
    : ['Your return', 'We make you a new one.', [r.reply, r.back ? '' : 'You do not have to send anything back.', 'We write again when it leaves us. You pay nothing for it.']]
  // subject, big words, sentences, button, second link
  const [subject, big, say, button, also]: [string, string, string[], [string, string], [string, string]?] = {
    received: [`We have your order ${o.no}`, 'We have your order.', [`Thank you, ${first}. We call or message you to confirm it before we print anything.`, `After that it leaves us in ${days}. ${cash ? `You pay ${inr(o.total)} on delivery.` : `Your payment of ${inr(o.total)} has arrived.`}`], ['See your order', to.order]],
    confirmed: [`Order ${o.no} is confirmed`, 'It is ours to make now.', [`Thank you, ${first}. ${o.paid ? `We have your payment of ${inr(o.total)}.` : 'Your order is confirmed.'} It leaves us in ${days}, and we write again when it does.`, ...(cash ? [`You pay ${inr(o.total)} on delivery.`] : [])], ['Follow your order', to.order]],
    shipped: [`${what} ${o.lines.length > 1 ? 'are' : 'is'} on the way`, 'On its way to you.', [hand ? 'We bring it to you ourselves.' : number ? `It is with ${number}.` : 'It is with the courier.', ...(link ? [`${find!.fills ? '' : 'Paste the number on the courier’s page. '}It may take a day before it shows anything.`] : []), pay], link ? ['Track the parcel', link] : ['See your order', to.order], link ? ['See your order', to.order] : undefined],
    tracking: [hand ? `News about your order ${o.no}` : `New tracking number for ${o.no}`, hand ? 'We bring it ourselves.' : 'A new tracking number.', [hand ? 'We bring your order to you ourselves now.' : `Please use this one from now on: ${number || 'no number'}. If you got another number from us, it was not right. Sorry about that.`, pay], link ? ['Track the parcel', link] : ['See your order', to.order], link ? ['See your order', to.order] : undefined],
    delivered: [o.lines.some(l => !l.gone) ? `${o.no} is with you. How does it look?` : `${o.no} is with you`, 'It is with you.', [`We hope you like it, ${first}. If something is broken or wrong, send us a photo within 7 days and we put it right.`, ...(o.lines.some(l => !l.gone) ? ['Would you tell others how it turned out? Good or bad, both help.'] : [])], [o.lines.some(l => !l.gone) ? 'Write a review' : 'See your order', to.order]], // a review belongs to a piece in the shop, so a piece made from their own file has none
    cancelled: [`Order ${o.no} is cancelled`, 'Your order is cancelled.', [way ? `We will not make or send it. Your ${rupees(way)} goes back the way you paid, and that takes 5 to 7 working days.` : all ? `We will not make or send it. We have paid your ${sum} back.` : o.paid ? `We will not make or send it. We are sending your ${inr(o.total)} back, and write again when it is on its way.` : 'We will not make or send it, and you have nothing to pay.', shop.email ? 'Did you not ask for this? Reply to this email.' : 'Did you not ask for this? Tell us through the Help page of the shop.'], ['See your order', to.order]],
    refund: [`${money ? rupees(money.amount) : 'Your money'} on the way back to you`, 'Your money is on its way.', [money?.hand ? `We paid ${rupees(money.amount)} to your UPI or bank account, for order ${o.no}.` : `We sent ${money ? rupees(money.amount) : 'your money'} back the way you paid, for order ${o.no}. Banks need 5 to 7 working days for it.`, more ? `That makes ${sum} in all for this order.` : '', 'Not there after that? Write to us and we look into it.'], ['See your order', to.order]],
    back: [`${answer[0]}, order ${o.no}`, answer[1], answer[2], r?.status === 'done' && fresh ? ['Track the parcel', fresh.url] : ['See your order', to.order], r?.status === 'done' && fresh ? ['See your order', to.order] : undefined],
    quit: [`${o.no} was cancelled by the customer`, 'Do not make this one.', [`${line(o.name)} cancelled ${o.no} before printing started.`, o.back?.length ? `${sum} goes back by itself. You have nothing to do.` : o.paid ? 'The money could not go back by itself. Open the order to see why.' : 'Nothing was paid.'], ['Open it in the admin', to.admin]],
    wants: [`${o.no}: the customer wants to return something`, 'A return to answer.', [`${line(o.name)} says about ${o.no}: ${r ? retKinds[r.kind].toLowerCase() : 'something is wrong'}.`, 'The photos and their words are in the admin.'], ['Open it in the admin', to.admin]],
    alert: [`New order ${o.no}, ${inr(o.total)}, ${o.pay === 'cod' ? 'cash on delivery' : 'paid'}`, `New order: ${inr(o.total)}`, [`${o.no} from ${line(o.name)}, ${line(o.place)}.`, o.pay === 'cod' ? 'Cash on delivery. Call or message the customer before you print.' : 'Paid online.'], ['Open it in the admin', to.admin]],
    look: [`Please look at order ${o.no}`, 'Something needs you.', [`${o.no} from ${line(o.name)}.`, ...flags], ['Open it in the admin', to.admin]],
  }[kind] as never
  const words = say.filter(Boolean).map(line), staff = ['alert', 'look', 'quit', 'wants'].includes(kind), bills = !staff && o.invoice && kind !== 'cancelled' && kind !== 'back' ? [o.credits?.length ? `Invoice ${o.invoice} and ${o.credits.length > 1 ? 'credit notes' : 'credit note'}` : `Invoice ${o.invoice}`, to.invoice] as const : null
  const items = o.lines.map(l => ({ n: `${l.qty.toLocaleString('en-IN')} × ${line(l.name)}`, d: `${colour(l.colour).name}, ${line(l.sizeName).toLowerCase()}, ${material(l.mat).name}`, p: inr(l.price * l.qty) }))
  const sums = [...(o.couponOff ? [[`Coupon ${o.coupon}`, '−' + inr(o.couponOff)]] : []), ...(o.prepaidOff ? [['Paying online', '−' + inr(o.prepaidOff)]] : []), ['Delivery', o.shipping ? inr(o.shipping) : 'Free'], [o.paid ? 'Paid' : kind === 'delivered' ? 'Total, cash on delivery' : 'To pay', inr(o.total)]]
  const showSums = !['cancelled', 'tracking', 'look', 'refund', 'back', 'quit', 'wants'].includes(kind)
  const foot = staff ? [`Sent to the owner of ${shop.name}.`] : [`You get this because you ordered at ${shop.name}.${shop.email ? ' Questions? Just reply.' : ''}`, [shop.legalName, ...shop.address.split(/,?\s*\n\s*/)].filter(Boolean).map(line).join(', ')].filter(Boolean)
  return sheet({ t, shop, subject, big, words, button, head: `Order ${o.no}`, items, sums: showSums ? sums : [], links: [also, bills].filter(x => !!x), foot })
}
type Pair = readonly [string, string]
/* the paper every letter is written on. head: the line above the items. sums: the last one is bold */
function sheet({ t, shop, subject, big, words, button, head, items, sums, links, foot }: { t: Theme; shop: Shop; subject: string; big: string; words: string[]; button: Pair; head: string; items: { n: string; d: string; p: string }[]; sums: string[][]; links: Pair[]; foot: string[] }) {
  const test = shop.test ? 'Test shop: nothing is sold, sent or charged.' : ''
  const p = (s: string, css = '') => `<p style="margin:0 0 14px;font-size:17px;line-height:1.5;${css}">${safe(s)}</p>`
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light only"><title>${safe(subject)}</title></head>
<body style="margin:0;padding:0;background:${t.bg}"><div style="background:${t.bg};padding:28px 14px;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1c1420;overflow-wrap:anywhere;word-break:break-word"><table role="presentation" align="center" width="520" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;margin:0 auto"><tr><td>
<p style="margin:0 6px 22px;font-size:20px;font-weight:800;color:${t.ink}">${safe(shop.name)}</p>
<h1 style="margin:0 6px 26px;font-family:'Arial Black','Segoe UI Black',Arial,sans-serif;font-size:38px;line-height:1.05;font-weight:900;letter-spacing:-.02em;color:${t.ink}">${safe(big)}</h1>
<div style="background:#ffffff;border-radius:24px;padding:28px 26px">
${words.map(w => p(w)).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 26px"><tr><td bgcolor="#1c1420" style="border-radius:99px;mso-padding-alt:15px 26px"><a href="${safe(button[1])}" style="display:inline-block;background:#1c1420;color:#ffffff;font-size:17px;font-weight:700;text-decoration:none;padding:15px 26px;border-radius:99px">${safe(button[0])}</a></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:16px;line-height:1.4">
<tr><td colspan="2" style="padding:12px 0;border-top:2px solid #e2dde6;color:#6a6170">${safe(head)}</td></tr>
${items.map(i => `<tr><td style="padding:0 12px 12px 0;vertical-align:top"><b>${safe(i.n)}</b><br><span style="color:#6a6170">${safe(i.d)}</span></td><td align="right" style="padding:0 0 12px;vertical-align:top;white-space:nowrap">${i.p}</td></tr>`).join('\n')}
${sums.map(([a, b], i) => `<tr><td style="padding:${i ? 4 : 12}px 0 4px;${i ? '' : 'border-top:2px solid #e2dde6;'}${i === sums.length - 1 ? 'font-weight:800' : ''}">${safe(a)}</td><td align="right" style="white-space:nowrap;padding:${i ? 4 : 12}px 0 4px;${i ? '' : 'border-top:2px solid #e2dde6;'}${i === sums.length - 1 ? 'font-weight:800' : ''}">${b}</td></tr>`).join('\n')}
</table>
${links.map(([a, b]) => `<p style="margin:16px 0 0;font-size:16px"><a href="${safe(b)}" style="color:#1c1420;font-weight:650">${safe(a)}</a></p>`).join('\n')}
</div>
<div style="padding:20px 6px 0;color:${t.ink}">${[...foot, test].filter(Boolean).map(f => `<p style="margin:0 0 6px;font-size:14px;line-height:1.5">${safe(f)}</p>`).join('')}</div>
</td></tr></table></div></body></html>`
  const text = [big, '', ...words, '', `${button[0]}: ${button[1]}`, '', head, ...items.map(i => `${i.n}, ${i.d}${i.p && ': ' + i.p}`), ...sums.map(([a, b]) => `${a}: ${b}`), '', ...links.map(([a, b]) => `${a}: ${b}`), ...foot, test].join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
  return { subject: line(subject).slice(0, 150), html, text }
}

export type RqKind = 'asked' | 'quote' | 'answer' | 'sorry' | 'link' | 'ask' | 'question'
export const rqMailNames: Record<RqKind, string> = { asked: 'We have your request', quote: 'Your price is ready', answer: 'We wrote back', sorry: 'We cannot make it', link: 'The link again', ask: 'New request, to the owner', question: 'The customer wrote, to the owner' }
/* Letters about a request. The first one goes to an address nobody has proven yet, so it holds nothing the sender typed but a checked name. */
export function rqLetter(kind: RqKind, r: RqView, shop: Shop, to: { request: string; admin: string }) {
  const first = line(r.name).split(' ')[0].slice(0, 30), q = r.quote, look = q ?? r, last = r.notesOf.findLast(m => m.by === 'shop' && (kind === 'quote' ? m.quote?.id === q?.id : true)), said = last?.say.split('\n') ?? [], staff = kind === 'ask' || kind === 'question'
  const days = q && (q.days === 1 ? '1 day' : `about ${q.days} days`), mat = look.mat === 'help' ? 'material not chosen yet' : material(look.mat).name, see = ['See your request', to.request] as const, admin = ['Open it in the admin', to.admin] as const
  const [subject, big, say, button]: [string, string, string[], Pair] = {
    asked: [`We have your request ${r.no}`, 'We have your request.', [`Thank you, ${first}. We look at it and write back with a price and a date.`, 'You pay only if you like the price.'], see],
    quote: [`Your price is ready: ${inr(q?.total ?? 0)}`, 'Your price is ready.', [`Hello ${first}. We can make this for ${inr(q?.total ?? 0)}, ${q?.shipping ? 'with delivery' : 'and delivery is free'}. It leaves us in ${days} after you pay.`, ...said, `The price holds until ${q ? lastDay(q.ends) : ''}.`], ['See it and pay', to.request]],
    answer: [`News about your request ${r.no}`, 'We wrote back.', last?.say ? said : ['We sent you something to look at.'], ['Answer', to.request]],
    sorry: [`About your request ${r.no}`, 'We cannot make this one.', [...said, 'Want to change something? Open your request and ask again.'], see],
    link: [`Here is your request ${r.no}`, 'Here is your link.', ['Someone asked for it with your email address. If that was not you, you can ignore this.'], see],
    ask: [`New request ${r.no}, ${pieces(r.qty)}`, 'New request.', [`${r.no} from ${line(r.name)}, pincode ${r.pin}.`], admin],
    question: [`The customer wrote about ${r.no}`, 'The customer wrote.', [`${r.no} from ${line(r.name)}.`], admin],
  }[kind] as never
  const own = kind === 'asked' || kind === 'link' // nothing the sender typed
  const items = [{ n: `${look.qty.toLocaleString('en-IN')} × ${own ? r.slug ? line(r.title) : 'your own design' : line(look.title)}`, d: [colour(look.colour).name, own && !r.slug ? '' : line(look.size).toLowerCase(), mat].filter(Boolean).join(', '), p: kind === 'quote' && q ? inr(q.qty * q.each) : '' }]
  const sums = kind === 'quote' && q ? [['Delivery', q.shipping ? inr(q.shipping) : 'Free'], ['To pay', inr(q.total)]] : []
  const foot = staff ? [`Sent to the owner of ${shop.name}.`] : [`You get this because you asked ${shop.name} for a price.${shop.email ? ' Questions? Just reply.' : ''}`, [shop.legalName, ...shop.address.split(/,?\s*\n\s*/)].filter(Boolean).map(line).join(', ')].filter(Boolean)
  return sheet({ t: themeOf({}, look.colour), shop, subject, big, words: say.map(line).filter(Boolean), button, head: `Request ${r.no}`, items, sums, links: [], foot })
}

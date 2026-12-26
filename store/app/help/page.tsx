import type { Metadata } from 'next'
import { Shell } from '@/components/Shell'
import { shopRules } from '@/lib/server/rules'
import { inr, onlyIn } from '@/lib/settings'
export const metadata: Metadata = { title: 'Help' }
export default async function Help() {
  const settings = await shopRules(), home = onlyIn(settings)
  return (
    <Shell><div className="page"><h1>Help</h1><div className="prose">
      <p className="note">Draft rules for you to approve. A CA or lawyer should check them before launch.</p>
      <section id="delivery"><h2>Delivery</h2><p>Ready items leave in a day. Items printed for you leave in 2 to 5 days, shown on each product.</p><p>Delivery is free from {inr(settings.freeShippingFrom)}, otherwise {inr(settings.shipping)}. Cash on delivery works up to {inr(settings.codLimit)}.</p>{home && <p>For now we deliver inside {home} only.</p>}<p>You get an email when we have your order, when it leaves with its tracking number, and when it has arrived. The same news is always on your order page.</p></section>
      <section id="requests"><h2>Custom and bulk requests</h2><ul><li>Asking for a price is free. You pay only after you accept it.</li><li>Every price has a last day. After that, ask again with one press.</li><li>You can write to us and send more files on the page of your request, also after you paid. Lost the link? <a className="link" href="/request">Get it again</a>.</li></ul></section>
      <section id="returns"><h2>Cancel, return, refund</h2><ul><li>Cancel free of charge until printing starts.</li><li>Damaged or wrong item: send a photo within 7 days and we replace it or refund you.</li><li>Changed your mind: return shop items unused within 7 days. Return delivery is on you.</li><li>Custom and bulk items are made only for you, so they cannot be returned unless they are damaged or wrong.</li><li>Refunds go back the way you paid. For cash on delivery we use your UPI or bank account.</li></ul></section>
      <section id="contact"><h2>Contact</h2><p>WhatsApp: {settings.whatsapp ? <a className="link" href={`https://wa.me/${settings.whatsapp}`}>+{settings.whatsapp}</a> : '[your number]'}<br />Email: {settings.email ? <a className="link" href={`mailto:${settings.email}`}>{settings.email}</a> : '[your email]'}<br />Address: {settings.address ? <>{settings.legalName && `${settings.legalName}, `}{settings.address.replace(/\n/g, ', ')}{settings.state && `, ${settings.state}`}</> : '[your business address]'}{settings.gstin && <><br />GSTIN: {settings.gstin}</>}</p><p>Complaints: [name of the person in charge]. We answer within 48 hours.</p></section>
      <section id="privacy"><h2>Privacy</h2><p>We keep your name, address, phone and order history so we can deliver and support your order. Card and UPI details go straight to Razorpay and never reach us. Files you send with a request are private and used only for your order. We take the place and time out of photos before they reach us, and delete all files when nothing has happened in the request for 90 days.</p><p>Emails about your order are sent through Resend, and the courier gets your name, address and phone. We do not send you ads by email.</p><p>If you write a review, we show your first name, the first letter of your last name, and the colour you bought. Nothing else.</p><p>Write to us to get a copy of your data or to have it deleted. Invoices are kept as long as tax law asks.</p></section>
      <section id="terms"><h2>Terms</h2><p>Colours can look slightly different on your screen. Fine layer lines are part of 3D printing. Send only designs you have the right to print.</p></section>
    </div></div></Shell>
  )
}

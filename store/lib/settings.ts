/* Shop rules. The ones in Rules come from the database (Admin > Settings); the values here are only the starting ones. */
export const settings = {
  name: 'Twinix 3D',
  mark: 'twinix',
  whatsapp: '', // e.g. 919876543210. Empty = the button opens the contact page.
  freeShippingFrom: 999,
  shipping: 59,
  codLimit: 2000,
  prepaidOff: 5, // percent
  legalName: '', address: '', state: '', email: '', complaints: '', gstin: '', hsn: '3926', gstRate: 18, // the business, as on invoices. No GSTIN = not registered, so GST is not mentioned anywhere
  bulk: [{ from: 20, off: 10 }, { from: 50, off: 18 }, { from: 100, off: 25 }],
}
export type Rules = Pick<typeof settings, 'name' | 'whatsapp' | 'freeShippingFrom' | 'shipping' | 'codLimit' | 'prepaidOff' | 'legalName' | 'address' | 'state' | 'email' | 'complaints' | 'gstin' | 'hsn' | 'gstRate'>
/* a business without GST registration may not send goods to another state. '' = everywhere */
export const onlyIn = (r: Pick<Rules, 'state' | 'gstin'>) => r.gstin ? '' : r.state
/* Closed until the site is built with NEXT_PUBLIC_SHOP_OPEN=yes: before that nothing is sold or charged, and Google may not list it. "npm run check:live" says what is still missing. */
export const isPreview = process.env.NEXT_PUBLIC_SHOP_OPEN !== 'yes'
export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
/* ₹50, or ₹50.50 when there are paise */
export const rupees = (n: number) => Math.round(n * 100) % 100 ? inr2(n) : inr(n)
/* with paise, for invoices */
export const inr2 = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

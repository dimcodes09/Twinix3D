/* Shop rules. The six in Rules come from the database (Admin > Settings); the values here are only the starting ones. */
export const settings = {
  name: 'Twinix 3D',
  mark: 'twinix',
  whatsapp: '', // e.g. 919876543210. Empty = the button opens the contact page.
  freeShippingFrom: 999,
  shipping: 59,
  codLimit: 2000,
  prepaidOff: 5, // percent
  coupons: { FIRST10: 10 } as Record<string, number>, // percent
  bulk: [{ from: 20, off: 10 }, { from: 50, off: 18 }, { from: 100, off: 25 }],
}
export type Rules = Pick<typeof settings, 'name' | 'whatsapp' | 'freeShippingFrom' | 'shipping' | 'codLimit' | 'prepaidOff'>
export const isPreview = true // until step 10: nothing is sold or charged
export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

/* Couriers the admin can choose. Links are only ever made from this list, so nobody can put another address into a customer's email.
   fills: the courier's page opens with the number filled in. On the others the customer pastes it. */
export const couriers: { name: string; link?: (n: string) => string; fills?: true }[] = [
  { name: 'Delhivery', link: n => 'https://www.delhivery.com/track-v2/package/' + n, fills: true },
  { name: 'Blue Dart', link: n => 'https://www.bluedart.com/web/guest/trackdartresultthirdparty?trackFor=0&trackNo=' + n, fills: true },
  { name: 'DTDC', link: n => 'https://www.dtdc.com/track-your-shipment/?awb=' + n, fills: true },
  { name: 'India Post', link: () => 'https://www.indiapost.gov.in/' },
  { name: 'Xpressbees', link: () => 'https://www.xpressbees.com/shipment/tracking' },
  { name: 'Ekart', link: n => 'https://ekartlogistics.com/shipmenttrack/' + n, fills: true },
  { name: 'Shadowfax', link: () => 'https://www.shadowfax.in/track' },
  { name: 'Shiprocket', link: n => 'https://shiprocket.co/tracking/' + n, fills: true },
  { name: 'Other courier' },
  { name: 'We bring it ourselves' },
]
export const own = 'We bring it ourselves'
/* what a customer reads */
export const courierName = (c: string) => c === 'Other courier' ? 'a courier' : c
export const okTracking = (v: string) => /^[A-Z0-9-]{4,40}$/.test(v)
export function tracking(courier?: string | null, n?: string | null) { const c = couriers.find(c => c.name === courier), url = n ? c?.link?.(encodeURIComponent(n)) : undefined; return url ? { url, fills: !!c!.fills } : undefined }

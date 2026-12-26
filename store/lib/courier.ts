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
/* what the customer reads about the newest scan. Couriers write things like "RTO INITIATED", so we go by the number */
export const scanned = (code: number | null) => ({ 42: 'picked up from us', 6: 'with the courier', 38: 'close to you now', 17: 'out for delivery', 21: 'the courier could not deliver it and tries again', 22: 'a little late', 39: 'a little late', 9: 'on its way back to us', 40: 'on its way back to us', 41: 'on its way back to us', 46: 'on its way back to us' } as Record<number, string>)[code ?? 0] ?? 'on the way'
export const own = 'We bring it ourselves'
/* booked with Shiprocket: "Delhivery Surface via Shiprocket" */
const via = / via Shiprocket$/
/* what a courier would take for one parcel */
export type Price = { id: number; name: string; rate: number; days: string; rating: number }
/* what a customer reads */
export const courierName = (c: string) => c === 'Other courier' ? 'a courier' : c.replace(via, '')
export const okTracking = (v: string) => /^[A-Z0-9-]{4,40}$/.test(v)
export function tracking(courier?: string | null, n?: string | null) { const c = couriers.find(c => c.name === (via.test(courier ?? '') ? 'Shiprocket' : courier)), url = n ? c?.link?.(encodeURIComponent(n)) : undefined; return url ? { url, fills: !!c!.fills } : undefined }

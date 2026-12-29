import 'server-only'
import { settings, type Rules } from '@/lib/settings'

/* Shop rules from the database. Pages keep a copy, which Admin > Settings throws away on save. */
export async function shopRules(fresh = false): Promise<Rules> {
  try {
    const key = process.env.SUPABASE_PUBLISHABLE_KEY!, r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/shop_settings?select=name,whatsapp,freeShippingFrom:free_shipping_from,shipping,codLimit:cod_limit,prepaidOff:prepaid_off,legalName:legal_name,address,state,email,complaints,gstin,hsn,gstRate:gst_rate`, { headers: { apikey: key }, ...(fresh ? { cache: 'no-store' as const } : { next: { tags: ['rules'], revalidate: 300 } }) })
    if (!r.ok) throw Error('status ' + r.status)
    return (await r.json())[0]
  } catch (e) {
    // building without a database is fine: pages ask again within about 10 minutes. On the running site, keep the last good page instead.
    if (process.env.NEXT_PHASE !== 'phase-production-build' && process.env.NODE_ENV === 'production') throw e
    console.warn('Shop rules: database not reachable, using the starting values.', String(e))
    const { name, whatsapp, freeShippingFrom, shipping, codLimit, prepaidOff, legalName, address, state, email, complaints, gstin, hsn, gstRate } = settings
    return { name, whatsapp, freeShippingFrom, shipping, codLimit, prepaidOff, legalName, address, state, email, complaints, gstin, hsn, gstRate }
  }
}

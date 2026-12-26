import 'server-only'
import { cache } from 'react'
export type Shown = { name: string; stars: number; say: string; colour: string; reply: string; at: string }
export type Rating = { many: number; average: number; list: Shown[] }
/* Read as a stranger, so a review that waits or is hidden can never get in. Kept until the owner checks another one. */
export const reviewsOf = cache(async (id: string): Promise<Rating> => {
  const none = { many: 0, average: 0, list: [] }; if (!/^[0-9a-f-]{36}$/.test(id)) return none
  try {
    const get = async (path: string) => { const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! }, next: { tags: ['reviews'], revalidate: 300 } }); if (!r.ok) throw Error('status ' + r.status); return r.json() }
    const [[sum], list] = await Promise.all([get(`ratings?select=many,average&product_id=eq.${id}`), get(`reviews?select=name,stars,say,colour,reply,at:created_at&status=eq.shown&product_id=eq.${id}&order=created_at.desc&limit=60`)])
    return sum ? { ...sum, list } : none
  } catch (e) { console.error('reviewsOf', String(e)); return none } // a product page works without them
})

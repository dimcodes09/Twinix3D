import 'server-only'
import { cache } from 'react'
import type { Product } from '@/lib/products'
import { starters } from '@/lib/starters'

/* one place that says which database columns make a Product */
export const FIELDS = 'id,slug,name,what,about,price,was,cat,tag,hero,toOrder:to_order,days,grams,hours,colour,light,plant,sizes,mats:materials,theme,shot,model,form,photos,share,ready:product_stock(colour,size,mat,qty)'
export const building = process.env.NEXT_PHASE === 'phase-production-build'

/* Everything on sale, best placed first. Pages keep a copy until a product is saved. Read as a stranger, so hidden products can never get in. */
export const shelf = cache(async (): Promise<Product[]> => {
  try {
    const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/products?select=${FIELDS}&live=is.true&order=place.desc,created_at.desc`, { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! }, next: { tags: ['products'], revalidate: 300 } })
    if (!r.ok) throw Error('status ' + r.status)
    return await r.json()
  } catch (e) {
    if (!building && process.env.NODE_ENV === 'production') throw e // keep showing the last good page
    console.warn('Products: database not reachable, using the samples.', String(e)); return starters
  }
})

import type { Metadata } from 'next'
import { Staff } from '@/components/Staff'
import type { Product } from '@/lib/products'
import { FIELDS } from '@/lib/server/shelf'
import { need } from '@/lib/server/staff'
import { Stock, type Fil, type Move, type Shelf } from './Stock'
export const metadata: Metadata = { title: 'Stock' }
export default async function Page() {
  const s = await need('stock'), [list, fil, moves, shelf] = await Promise.all([s.db.from('products').select(FIELDS + ',live').order('place', { ascending: false }).returns<(Product & { live: boolean })[]>(), s.db.rpc('filament_now'), s.db.from('filament_moves').select('id, mat, colour, grams, why, say, at').order('id', { ascending: false }).limit(40).returns<Move[]>(), s.db.from('shelf_prints').select('id, name, colour, mat, qty, grams, at, void_at').order('id', { ascending: false }).limit(20).returns<Shelf[]>()])
  const bad = list.error ?? fil.error ?? moves.error ?? shelf.error; if (bad) throw bad
  return <Staff value={s.staff}><Stock list={list.data!} fil={fil.data as Fil[]} moves={moves.data!} shelf={shelf.data!} /></Staff>
}

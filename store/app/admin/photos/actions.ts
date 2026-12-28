'use server'
import { revalidatePath } from 'next/cache'
import { okId } from '@/lib/requests'
import { DOWN } from '@/lib/server/codes'
import { makerOn, shared } from '@/lib/server/maker'
import { tidyPhotos } from '@/lib/server/photo3d'
import { needToAct } from '@/lib/server/staff'

export async function savePhotos(on: boolean, daily: number) {
  try {
    const { db } = await needToAct('photos'); if (typeof on !== 'boolean' || !Number.isInteger(daily) || daily < 0 || daily > 50) return 'It can be 0 to 50 a day.'
    if (on && !makerOn) return 'No 3D maker is connected yet. The README says how.'
    if (on && shared) return 'The 3D maker you use belongs to somebody else, so customers\' photos may not go there. Make your own copy first. The README says how.'
    const { error, count } = await db.from('shop_settings').update({ photo3d: on, photo3d_daily: daily }, { count: 'exact' }).eq('id', true); if (error || count !== 1) throw error ?? Error('nothing saved')
    revalidatePath('/admin/photos')
  } catch (e) { console.error('savePhotos', e); return DOWN }
}
export async function removePhoto(id: string) {
  try {
    const { db } = await needToAct('photos'); if (!okId(id)) return DOWN
    const { error } = await db.rpc('remove_photo', { p_id: id }); if (error?.message === 'not_possible') return 'This one belongs to a request, or is gone already.'; if (error) throw error
    await tidyPhotos(20); revalidatePath('/admin/photos')
  } catch (e) { console.error('removePhoto', e); return DOWN }
}

'use server'
import { revalidatePath, updateTag } from 'next/cache'
import { DOWN } from '@/lib/server/codes'
import { needToAct } from '@/lib/server/staff'
export async function judge(id: string, seen: string, to: { status: 'shown' | 'hidden'; why: string; reply: string }) {
  try {
    const { db } = await needToAct('reviews'), reply = String(to.reply ?? '').replace(/[^\S\n]+/g, ' ').trim()
    if (!['shown', 'hidden'].includes(to.status) || (to.status === 'hidden' && !['abuse', 'private', 'fake', 'other'].includes(to.why))) return 'Choose why you hide it.'
    if (reply.length > 600) return 'Keep the reply under 600 letters.'
    const { error } = await db.rpc('judge_review', { p_id: id, p_seen: seen, p_status: to.status, p_why: to.status === 'hidden' ? to.why : '', p_reply: reply })
    updateTag('reviews'); revalidatePath('/admin', 'layout')
    if (error?.message === 'changed_elsewhere') return 'The customer has just changed this review. Read it once more.'
    if (error) throw error
  } catch (e) { console.error('judge', e); return DOWN }
}

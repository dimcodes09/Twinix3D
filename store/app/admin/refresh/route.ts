import { refresh } from '@/lib/server/supabase'
export const GET = (req: Request) => refresh('admin', req)

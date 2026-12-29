import 'server-only'
/* The only file that talks to the login system and holds its keys. Nothing here ever reaches the browser. */
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { address } from './address'
import { allow, visitor } from './limit'

const env = (k: string) => { const v = process.env[k]; if (!v) throw Error(`${k} is missing. Copy .env.example to .env.local, or run: npm run db`); return v }

/* The login service counts tries per address, and all our visitors come from one: this server. With SUPABASE_FORWARD_IP=yes it is told the visitor's own. That has to be switched on there too (Authentication > Rate Limits > IP address forwarding).
   It believes only the secret key, so for these calls, and no others, that key stands in the place of the public one. Who somebody is still comes from their own session. */
const forward = process.env.SUPABASE_FORWARD_IP === 'yes'
async function call(url: RequestInfo | URL, init?: RequestInit) {
  const at = String(url instanceof Request ? url.url : url), h = new Headers(init?.headers), ip = forward && at.startsWith(env('SUPABASE_URL') + '/auth/v1/') && await address()
  if (ip) { h.set('apikey', env('SUPABASE_SECRET_KEY')); h.set('sb-forwarded-for', ip) }
  return fetch(url, { ...init, headers: h, cache: 'no-store' })
}
/* Customers and staff have separate sessions. The staff one is only ever sent to /admin. */
export type Door = 'shop' | 'admin'
const jar = { shop: { name: 'tx-shop', path: '/', home: '/account', maxAge: 60 * 24 * 3600 }, admin: { name: 'tx-admin', path: '/admin', home: '/admin', maxAge: 12 * 3600 } }

async function open(door: Door, canWrite: boolean) {
  const store = await cookies(), j = jar[door], seen = { stale: false, busy: false }
  const db = createServerClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookieOptions: { name: j.name },
    cookies: {
      getAll: () => store.getAll(),
      setAll: list => { if (canWrite && !seen.busy) for (const { name, value, options } of list) store.set(name, value, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: j.path, maxAge: value && options.maxAge !== 0 ? j.maxAge : 0 }) },
    },
    global: {
      // A page cannot save cookies, so renewing a session there would lose the new one. Stop it, and send the visitor through /refresh.
      fetch: async (url, init) => {
        const renews = String(url).includes('grant_type=refresh_token'); if (!canWrite && renews) { seen.stale = true; return Response.json({}, { status: 400 }) }
        // Too many renewals say nothing about this session, but the login library would throw it away. So the cookies stay as they are (setAll above). Ours are counted per visitor, or one person with made-up cookies could use up what is for everybody
        const r = renews && !await allow('renew-ip', await visitor(), 120, 10) ? new Response('{}', { status: 429 }) : await call(url, init); if (renews && r.status === 429) seen.busy = true; return r
      },
    },
  })
  return { db, seen }
}

/* in a page: who is signed in, or null */
export const who = cache(async (door: Door, at: string) => {
  const { db, seen } = await open(door, false), { data: { user } } = await db.auth.getUser()
  if (seen.stale) redirect(`${jar[door].home}/refresh?to=${encodeURIComponent(at)}`)
  return user && { db, user }
})
/* in an action: a client that may change the session */
export const writer = async (door: Door) => (await open(door, true)).db

/* renews a session, then goes back to the page that asked */
export async function refresh(door: Door, req: Request) {
  const { home, name, path } = jar[door], asked = new URL(req.url).searchParams.get('to') ?? '', to = asked === home || (door === 'shop' && asked === '/checkout') || (asked.startsWith(home + '/') && /^[\w/-]+$/.test(asked)) ? asked : home
  const { db, seen } = await open(door, true), { data: { user }, error } = await db.auth.getUser()
  if (!user) {
    if (seen.busy || error && (!error.status || error.status >= 500)) return new Response('We cannot reach the login service. Please try again in a minute.', { status: 503 })
    const store = await cookies(); for (const c of store.getAll()) if (c.name.startsWith(name)) store.set(c.name, '', { path, maxAge: 0 })
  }
  redirect(to)
}

/* sends codes without touching anyone's session */
export const post = () => createClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: call } })
/* full access: only for attempt limits, the log, staff accounts, and orders (guests have no session of their own) */
export const office = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })

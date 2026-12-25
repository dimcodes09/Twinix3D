/* npm run owner -- you@example.com          gives that email full access to the admin
   npm run owner -- you@example.com --reset  also clears a lost authenticator, so it can be set up again */
import { createClient } from '@supabase/supabase-js'
const email = (process.argv[2] ?? '').trim().toLowerCase()
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('Write it like this: npm run owner -- you@example.com'); process.exit(1) }
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }), ok = ({ data, error }) => { if (error) { console.error(error.message); process.exit(1) } return data }
const id = ok(await db.rpc('user_id_of', { p_email: email })) ?? ok(await db.auth.admin.createUser({ email, email_confirm: true })).user.id
ok(await db.from('staff').upsert({ user_id: id, email, role: 'owner', active: true }))
if (process.argv.includes('--reset')) for (const f of ok(await db.auth.admin.mfa.listFactors({ userId: id })).factors) ok(await db.auth.admin.mfa.deleteFactor({ userId: id, id: f.id }))
console.log(`${email} is an owner. Sign in at /admin.`)

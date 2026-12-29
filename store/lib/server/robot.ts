import 'server-only'
/* Is this a person? Cloudflare Turnstile looks at the browser and gives a token that counts once; here we ask Cloudflare whether it is real. Off until both keys are set. */
const secret = process.env.TURNSTILE_SECRET_KEY, on = !!(secret && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)
export const ROBOT = 'We could not check that you are a person. Reload the page or switch off an ad blocker for it, then try again. You can also message us on WhatsApp.'
export async function person(token: unknown, what: string): Promise<boolean> {
  if (!on) return true
  const t = typeof token === 'string' ? token : ''; if (!t || t.length > 2048) return false
  const once = crypto.randomUUID()
  for (let i = 0; i < 2; i++) try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret, response: t, idempotency_key: once }), cache: 'no-store', signal: AbortSignal.timeout(6000) }), a = await r.json() as { success: boolean; action?: string; 'error-codes'?: string[] }
    if (a.success) return !a.action || a.action === what // a token made for another form does not count here
    const why = a['error-codes'] ?? []; if (!why.some(c => /secret|internal/.test(c))) return false
    console.error('robot check', why.join(', ')); if (why.some(c => /secret/.test(c))) return true
  } catch (e) { console.error('robot check', String(e)) }
  return true // Cloudflare did not answer, or our key is wrong. That says nothing about this customer, and the limits on tries still count
}

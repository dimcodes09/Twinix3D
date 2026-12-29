import type { NextConfig } from 'next'
import path from 'node:path'

/* What a page may load and whom it may talk to. Anything not listed is refused by the browser, so a stray script cannot send a customer's address anywhere.
   'unsafe-inline' for scripts: finished pages carry Next's own small scripts, which change with every page. */
const dev = process.env.NODE_ENV === 'development', bank = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.RAZORPAY_URL ?? '') && process.env.RAZORPAY_URL, robot = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && 'https://challenges.cloudflare.com'
const only: Record<string, (string | false | undefined)[]> = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", 'https://checkout.razorpay.com', robot, bank, dev && "'unsafe-eval'"], // wasm: unpacks the 3D models
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'", 'data:'],
  'media-src': ["'self'", 'blob:'],
  'connect-src': ["'self'", 'data:', 'blob:', 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', bank, dev && 'ws:'],
  'worker-src': ["'self'", 'blob:'],
  'frame-src': ['https://api.razorpay.com', 'https://checkout.razorpay.com', robot],
  'form-action': ["'self'", 'https://api.razorpay.com'], // some banks open through a Razorpay form
  'frame-ancestors': ["'none'"], 'object-src': ["'none'"], 'base-uri': ["'self'"], // nobody can put our pages inside theirs
}
const safe = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }, // a bank's own window may still answer the payment window
  { key: 'Content-Security-Policy', value: Object.entries(only).map(([k, v]) => `${k} ${v.filter(Boolean).join(' ')}`).join('; ') },
]
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root: path.resolve(import.meta.dirname) },
  headers: async () => [{ source: '/:path*', headers: safe }, ...['models', 'shots'].map(d => ({ source: `/${d}/:file*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] })), // a day from the phone itself, then checked again in the background
    { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }],
}
export default config

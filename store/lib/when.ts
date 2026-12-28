/* Dates in Indian time, written by hand: Safari, Chrome and the server each put a date and a time together in their own way, and React then finds two different pages. */
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const india = (t: string | Date) => new Date(+new Date(t) + 5.5 * 36e5), month = (d: Date, short: boolean) => short ? months[d.getUTCMonth()].slice(0, 3) : months[d.getUTCMonth()]
/* 27 December */
export const dayOf = (t: string | Date, short = false) => { const d = india(t); return `${d.getUTCDate()} ${month(d, short)}` }
/* December 2026 */
export const monthOf = (t: string | Date) => { const d = india(t); return `${month(d, false)} ${d.getUTCFullYear()}` }
/* 27 December 2026 */
export const dateOf = (t: string | Date) => `${india(t).getUTCDate()} ${monthOf(t)}`
/* 1:05 am */
const clock = (t: string | Date) => { const d = india(t), h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
/* 27 December at 1:05 am, or 27 Dec, 1:05 am */
export const timeOf = (t: string | Date, short = false) => dayOf(t, short) + (short ? ', ' : ' at ') + clock(t)
/* 27 Dec, also for a plain day like 2026-12-27. An order made at 1 am is not from the day before */
export const day = (iso: string) => dayOf(iso.length > 10 ? iso : iso + 'T00:00:00+05:30', true)
/* December 2026, from 2026-12 */
export const monthName = (m: string) => monthOf(m.slice(0, 7) + '-01T00:00:00+05:30')

/* used by the forms, and again on the server */
export const tidyPhone = (v: string) => v.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '')
export const okPhone = (v: string) => /^[6-9]\d{9}$/.test(tidyPhone(v))
export const okEmail = (v: string) => /^[\w.%+'-]{1,64}@([a-z\d-]+\.)+[a-z\d-]{2,}$/i.test(v.trim()) && v.trim().length <= 254
export const okPin = (v: string) => /^[1-9]\d{5}$/.test(v)
/* A shop that may only deliver at home also checks the pincode, or somebody far away could just pick our state. Only states we know the pincodes of; others pass. 49 is Chhattisgarh */
const pinsOf: Record<string, RegExp> = { 'Madhya Pradesh': /^4[5-8]/ }
export const pinIn = (pin: string, state: string) => pinsOf[state]?.test(pin) ?? true
/* the last letter of a GSTIN is worked out from the others, so a typing mistake shows */
export function okGstin(v: string) {
  const g = v.trim().toUpperCase(), abc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z]$/.test(g)) return false
  const sum = [...g.slice(0, 14)].reduce((a, c, i) => { const x = abc.indexOf(c) * (i % 2 + 1); return a + Math.floor(x / 36) + x % 36 }, 0); return abc[(36 - sum % 36) % 36] === g[14]
}
/* finds the first field with a problem, marks and focuses it, and returns the message. <Wrong> writes it under that field */
export function firstProblem(form: HTMLFormElement, rules: Record<string, [(v: string) => boolean, string]>) {
  const d = new FormData(form); form.querySelectorAll('[data-wrong]').forEach(e => { e.removeAttribute('data-wrong'); e.removeAttribute('aria-invalid') })
  for (const [k, [ok, msg]] of Object.entries(rules)) if (!ok(String(d.get(k) ?? ''))) { const el = form.elements.namedItem(k); if (el instanceof HTMLElement) { el.dataset.wrong = ''; el.setAttribute('aria-invalid', 'true'); el.focus() } return msg }
  return ''
}
/* the day somebody needs it by: from today, in India, to the end of the year after next */
export const dayNow = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)
export const dayLast = () => `${+dayNow().slice(0, 4) + 2}-12-31`
export const dayWrong = (v: string) => !v ? '' : !/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(+new Date(v)) ? 'Check the day you need it by.' : v < dayNow() ? 'The day you need it by has already passed.' : v > dayLast() ? 'That day is very far away. Leave it empty and write it in the notes.' : ''
export const filled = (v: string) => v.trim().length > 1
/* letters that cannot be seen, or that turn text around */
export const plain = (v: string) => v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
/* Names go into emails, so nobody may hide a web address or a phone number in one. "Dr.Rao" becomes "Dr. Rao", which also stops "prize.com" from turning into a link */
export const tidyName = (v: string) => plain(v).replace(/\.(?=[\p{L}\d]{2})/gu, '. ')
export const okName = (v: string) => filled(v) && !/[@<>]|:\/\/|\d{5}/.test(v)
export const states = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry']
/* the state numbers GST uses, also the first two digits of every GSTIN */
export const stateCode: Record<string, string> = { 'Jammu and Kashmir': '01', 'Himachal Pradesh': '02', Punjab: '03', Chandigarh: '04', Uttarakhand: '05', Haryana: '06', Delhi: '07', Rajasthan: '08', 'Uttar Pradesh': '09', Bihar: '10', Sikkim: '11', 'Arunachal Pradesh': '12', Nagaland: '13', Manipur: '14', Mizoram: '15', Tripura: '16', Meghalaya: '17', Assam: '18', 'West Bengal': '19', Jharkhand: '20', Odisha: '21', Chhattisgarh: '22', 'Madhya Pradesh': '23', Gujarat: '24', 'Dadra and Nagar Haveli and Daman and Diu': '26', Maharashtra: '27', Karnataka: '29', Goa: '30', Lakshadweep: '31', Kerala: '32', 'Tamil Nadu': '33', Puducherry: '34', 'Andaman and Nicobar Islands': '35', Telangana: '36', 'Andhra Pradesh': '37', Ladakh: '38' }

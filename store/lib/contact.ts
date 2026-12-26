/* used by the forms, and again on the server */
export const tidyPhone = (v: string) => v.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '')
export const okPhone = (v: string) => /^[6-9]\d{9}$/.test(tidyPhone(v))
export const okEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
export const okPin = (v: string) => /^[1-9]\d{5}$/.test(v)
export const okGstin = (v: string) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z]$/.test(v.trim().toUpperCase())
/* finds the first field with a problem, focuses it and returns the message */
export function firstProblem(form: HTMLFormElement, rules: Record<string, [(v: string) => boolean, string]>) {
  const d = new FormData(form)
  for (const [k, [ok, msg]] of Object.entries(rules)) if (!ok(String(d.get(k) ?? ''))) { const el = form.elements.namedItem(k); if (el instanceof HTMLElement) el.focus(); return msg }
  return ''
}
export const filled = (v: string) => v.trim().length > 1
export const states = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry']

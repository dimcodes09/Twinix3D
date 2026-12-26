import { myDetails } from '@/app/request/actions'
import { dayLast, dayNow } from './contact'
import { saved } from './store'
export const NET = 'We could not reach the shop. Check your internet and press the button again. You cannot ask twice by mistake.'
/* fills empty fields of a form with what a signed-in customer has saved */
export async function fillIn(form: HTMLFormElement | null) {
  const by = form?.elements.namedItem('by'); if (by instanceof HTMLInputElement) { by.min = dayNow(); by.max = dayLast() } // here and not in the page, because the page is made ahead of time
  if (!form || !saved().member) return; const me = await myDetails().catch(() => null)
  if (me) for (const [k, v] of Object.entries(me)) { const f = form.elements.namedItem(k); if (f instanceof HTMLInputElement && !f.value) f.value = v }
}

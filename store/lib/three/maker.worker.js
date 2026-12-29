/* Makes shapes beside the page: fetches or computes one, and sends back plain numbers. The page never waits for the maths. */
import { footing } from './footing.js'
import { forms } from './shapes.js'
import { unpackRaw } from './unpack.js'
export async function make({ form, url }) {
  let g; if (form) g = forms[form](); else { const r = await fetch(url); if (!r.ok) throw Error('model ' + url); g = await unpackRaw(await r.arrayBuffer()) }
  g.footing = footing(g); return g
}
if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = async ({ data }) => {
  try { const g = await make(data); self.postMessage({ id: data.id, g }, [g.position, g.normal ?? g.normal8, g.index, g.footing.contact, g.footing.path].map(a => a.buffer)) } catch (e) { self.postMessage({ id: data.id, bad: String(e) }) }
}

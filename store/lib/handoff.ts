/* files picked on the home page, waiting for the custom page */
let files: File[] = []
type W = { __go?: unknown }
const KEY = 'twinix-hand'
/* The shared preview reloads between pages, so a small file travels through the tab's storage there. */
export async function give(f: File[]) {
  files = f
  if (!(window as W).__go) return
  try {
    const all = await Promise.all(f.map(x => new Promise<string[]>((ok, no) => { const r = new FileReader(); r.onload = () => ok([x.name, r.result as string]); r.onerror = no; r.readAsDataURL(x) })))
    sessionStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* too big to carry over: the custom page asks again */ }
}
export async function take(): Promise<File[]> {
  if (files.length || !(window as W).__go) { const f = files; files = []; return f }
  try {
    const all = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[][]; sessionStorage.removeItem(KEY)
    return all.map(([name, url]) => { const [h, b] = url.split(','), s = atob(b), a = Uint8Array.from(s, c => c.charCodeAt(0)); return new File([a], name, { type: h.slice(5).split(';')[0] }) })
  } catch { return [] }
}

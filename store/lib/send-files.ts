/* Browser side of sending files with a request or a message. One at a time, with the share that has arrived, so a slow connection shows where it is. */
import { shrink } from './upload'
export const LIMIT = 50e6 // the most the file storage takes
export const isModel = (f: { name: string }) => /\.(stl|3mf|obj)$/i.test(f.name)
export const isPhoto = (f: { name: string; type: string }) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name)
/* id: it has arrived. small: the photo as it is sent, without the place and time a phone hides in it */
export type Up = { file: File; url?: string; id?: string; small?: Blob }
export const free = (l: Up[]) => l.forEach(u => u.url && URL.revokeObjectURL(u.url))
/* what may be added to a list, and what to say about the rest */
export async function pick(files: File[], have: number, most: number): Promise<[Up[], string]> {
  const ok: Up[] = [], bad: string[] = []
  for (const file of files) {
    if (!isModel(file) && !isPhoto(file)) bad.push(`${file.name} will not work here. Use STL, 3MF, OBJ, JPG, PNG or WebP.`)
    else if (!file.size) bad.push(`${file.name} is empty.`)
    else if (file.size > LIMIT) bad.push(`${file.name} is over 50 MB. Export a lighter one.`)
    else if (have + ok.length >= most) { bad.push(`Up to ${most} files at once.`); break }
    else if (isModel(file)) ok.push({ file })
    else try { (await createImageBitmap(file)).close(); ok.push({ file, url: URL.createObjectURL(file) }) } catch { bad.push(`${file.name} could not be opened. Take a screenshot of it and send that.`) }
  }
  return [ok, bad.slice(0, 3).join(' ') + (bad.length > 3 ? ` And ${bad.length - 3} more.` : '')]
}
function put(key: string, name: string, body: Blob, look: boolean, step: (sent: number) => void) {
  return new Promise<string>((ok, no) => {
    const x = new XMLHttpRequest(), lost = () => no(Error('The connection dropped. Press the button again, what has arrived is not sent twice.'))
    x.open('PUT', '/request/files'); x.setRequestHeader('X-Key', key); x.setRequestHeader('X-Name', encodeURIComponent(name)); if (look) x.setRequestHeader('X-Look', '1')
    x.upload.onprogress = e => step(e.loaded); x.onerror = x.onabort = lost
    x.onload = () => { try { if (x.status === 200) ok(JSON.parse(x.responseText).id); else no(Error(x.status < 500 && x.responseText.length < 200 ? x.responseText : 'The shop did not answer. Wait a moment and press the button again.')) } catch { lost() } }
    x.send(body)
  })
}
/* sends what has not arrived yet and gives back every id, in the same order */
export async function sendFiles(key: string, list: Up[], step: (percent: number) => void, look?: Up): Promise<string[]> {
  const all = look ? [...list, look] : list
  for (const u of all) if (!u.id && !u.small && isPhoto(u.file)) u.small = u === look ? u.file : await shrink(u.file, 3000)
  const size = (u: Up) => (u.small ?? u.file).size, whole = all.reduce((s, u) => s + size(u), 0) || 1; let done = 0
  for (const u of all) {
    const name = u.small && u !== look ? u.file.name.replace(/\.[^.]+$/, '') + (u.small.type === 'image/webp' ? '.webp' : '.jpg') : u.file.name
    u.id ??= await put(key, name, u.small ?? u.file, u === look, n => step(Math.min(99, Math.floor((done + n) / whole * 100))))
    done += size(u); step(Math.min(99, Math.floor(done / whole * 100)))
  }
  return all.map(u => u.id!)
}

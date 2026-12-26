/* Browser side of saving product files. Pictures are redrawn first: smaller, and without the place and time a phone hides in them. */
export async function shrink(f: Blob, most = 1600): Promise<Blob> {
  const im = await createImageBitmap(f), k = Math.min(1, most / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k))
  c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); im.close()
  const as = (type: string) => new Promise<Blob | null>(ok => c.toBlob(ok, type, .84)), b = await as('image/webp'), out = b?.type === 'image/webp' ? b : await as('image/jpeg') // Safari cannot write WebP
  if (!out) throw Error('could not redraw'); return out
}
export const blobOf = async (url: string) => (await fetch(url)).blob()
export async function put(box: 'shop' | 'originals', at: string, body: Blob) {
  const r = await fetch(`/admin/files?box=${box}&at=${at}`, { method: 'PUT', body }).catch(() => null)
  if (!r) throw Error('The connection dropped. Your changes are still here, try again.'); if (!r.ok) throw Error(await r.text())
}

/* A model made from a photo, as the page knows it: pictures from all sides on one sheet, and its measures. The model itself is not here, and no address for it exists. */
export const SIDES = 36, AROUND = 6, FRAME = 480 // pictures, pictures in a row, dots per picture
export type Made = { id: string; status: 'waiting' | 'making' | 'drawing' | 'ready' | 'failed'; name: string; box: number[] | null; vol: number | null; area: number | null; ahead: number | null }
/* no: why a new one cannot be started. '' = it can */
export type PhotoState = { open: boolean; me: boolean; practice: boolean; no: '' | 'closed' | 'busy' | 'today' | 'unsent' | 'full'; models: Made[] }
export const going = (m?: Made | null) => !!m && m.status !== 'ready' && m.status !== 'failed'
export const SMALL = 40, LARGE = 250 // mm, the longest side
export const whyNot: Record<string, string> = {
  busy: 'We are already making one for you. It takes about a minute.', today: 'You can turn one photo a day into 3D here. Send us this one as it is, and we make the model for you.',
  unsent: 'You have made three models here already. Ask for a price for one of them, or send us this photo as it is.', full: 'Our 3D maker has done all it can for today. Send us the photo as it is, and we make the model for you.', closed: 'This is not open right now. Send us the photo as it is, and we make the model for you.',
}
/* width, depth and height in mm when its longest side is this long */
export const sizeAt = (box: number[], mm: number) => [box[0], box[2], box[1]].map(v => Math.max(1, Math.round(v * mm / 100)))
/* the same estimate as for a 3D file: 1.2 mm walls and 15% infill */
export const gramsAt = (m: Pick<Made, 'vol' | 'area'>, mm: number) => { const k = mm / 100, vol = (m.vol ?? 0) * k ** 3, wall = Math.min(vol, (m.area ?? 0) * k * k * .12); return Math.max(1, Math.round((wall + (vol - wall) * .15) * 1.24)) }

/* Filament colours. Placeholders until the real spool list arrives: change names and hex codes here only. */
export type Colour = { id: string; name: string; hex: string; family: string }

const list: [string, string, string, string][] = [
  ['mango', 'Mango', '#ff8a0a', 'Warm'], ['kesar', 'Kesar', '#ff5a1f', 'Warm'], ['haldi', 'Haldi', '#ffc21a', 'Warm'], ['nimbu', 'Nimbu', '#e8e337', 'Warm'], ['aaru', 'Aaru', '#ffb48a', 'Warm'],
  ['mirch', 'Mirch', '#d9202f', 'Red and pink'], ['rani', 'Rani', '#f5247a', 'Red and pink'], ['gulaab', 'Gulaab', '#f58fb5', 'Red and pink'], ['anaar', 'Anaar', '#8e1537', 'Red and pink'],
  ['jamun', 'Jamun', '#6a2fb5', 'Purple'], ['lavender', 'Lavender', '#b79cf0', 'Purple'], ['baingan', 'Baingan', '#43205c', 'Purple'],
  ['neel', 'Neel', '#2348f5', 'Blue'], ['aasmaan', 'Aasmaan', '#5bb9ee', 'Blue'], ['firozi', 'Firozi', '#12b3ae', 'Blue'], ['raat', 'Raat', '#1b2658', 'Blue'],
  ['neem', 'Neem', '#12934a', 'Green'], ['pista', 'Pista', '#a9d47c', 'Green'], ['mehendi', 'Mehendi', '#6c7a28', 'Green'], ['mor', 'Mor', '#0b6e74', 'Green'],
  ['doodh', 'Doodh', '#fff6e6', 'Neutral'], ['moti', 'Moti', '#ddd3c0', 'Neutral'], ['raakh', 'Raakh', '#8c8f97', 'Neutral'], ['koyla', 'Koyla', '#2a2a30', 'Neutral'],
  ['chai', 'Chai', '#b98050', 'Earth and metal'], ['coffee', 'Coffee', '#593823', 'Earth and metal'], ['tamba', 'Tamba', '#c0693a', 'Earth and metal'], ['sona', 'Sona', '#cda434', 'Earth and metal'],
]
export const colours: Colour[] = list.map(([id, name, hex, family]) => ({ id, name, hex, family }))
export const families = [...new Set(colours.map(c => c.family))]
const byId = new Map(colours.map(c => [c.id, c]))
export const colour = (id: string): Colour => byId.get(id) ?? colours[0]
/* a filament colour for thin lines on white: pale filaments fall back to ink so the line stays visible */
export function lineColour(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })
  return 1.05 / (.2126 * r + .7152 * g + .0722 * b + .05) >= 2.4 ? hex : '#1c1420'
}

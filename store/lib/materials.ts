/* What we print with. Prices per product are set in Admin > Products. */
export type MatId = 'pla' | 'petg' | 'resin'
export type Material = { id: MatId; name: string; say: string; care: string }
export const materials: Material[] = [
  { id: 'pla', name: 'PLA', say: 'Best for decor and gifts', care: 'PLA, a plant-based plastic. Fine lines from the printer are part of the look. Keep it away from heat above 50°C, such as a car dashboard in summer.' },
  { id: 'petg', name: 'PETG', say: 'Tougher, fine with sun and water', care: 'PETG, a tough plastic that handles sun, rain and up to about 70°C. Slightly glossy, with fine printer lines.' },
  { id: 'resin', name: 'Resin', say: 'Smoothest, for fine detail', care: 'Resin, cured with light. The lines are almost invisible and small details stay sharp. It can chip if it falls, so keep it out of strong sun and away from food.' },
]
export const material = (id: string) => materials.find(m => m.id === id) ?? materials[0]

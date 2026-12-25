import * as rules from './theme-rules'
export type Theme = { kind: 'Match' | 'Neighbour' | 'Contrast' | 'Night'; bg: string; ink: string; word: string; onInk: string; name: string }
export const themesFor = rules.themesFor as (hex: string, recent?: string[], o?: { glow?: boolean }) => Theme[]
export const pickFilament = rules.pickFilament as (list: string[], recent?: string[]) => number
export const colourFromPixels = rules.colourFromPixels as (px: Uint8ClampedArray, w: number, h: number) => string | null

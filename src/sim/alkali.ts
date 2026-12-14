import type { MetalId } from '../store/alkali'

/**
 * How each Group 1 metal behaves on water (KSSM Kimia T4, Bab 4).
 * Reactivity increases going down the group: Li < Na < K.
 *  - Li: floats, fizzes slowly, moves slowly, does not melt, no flame
 *  - Na: melts into a shiny ball, darts around with a hiss; can catch fire (yellow) if big / hot water
 *  - K : melts, moves very fast, burns with a lilac flame, crackles; may explode at the end
 * Times are shortened for the simulation (real lithium can take a minute or more).
 */
export const METAL_INFO: Record<
  MetalId,
  { base: number; melts: boolean; speed: number; time: number; sound: 'fizz' | 'hiss' | 'crackle' }
> = {
  Li: { base: 1, melts: false, speed: 0.12, time: 16, sound: 'fizz' },
  Na: { base: 3, melts: true, speed: 0.75, time: 8, sound: 'hiss' },
  K: { base: 7, melts: true, speed: 1.25, time: 4.5, sound: 'crackle' },
}

export type Flame = 'none' | 'yellow' | 'lilac'

export interface ReactionParams {
  intensity: number
  /** seconds the piece lasts on the water */
  duration: number
  /** surface speed, scene units / s */
  speed: number
  /** 0..1, how much fizz / spray */
  fizz: number
  flame: Flame
  explodes: boolean
  melts: boolean
}

/** Above this intensity the piece explodes at the end and spits hot alkali. */
export const EXPLODE_AT = 14
/** Sodium catches fire above this intensity. */
export const NA_FLAME_AT = 7

export function reactionFor(metal: MetalId, sizeMm: number, tempC: number, vary = 1): ReactionParams {
  const info = METAL_INFO[metal]
  const sizeF = sizeMm / 3 // 3 mm (rice grain) is the "normal" size
  const tempF = Math.pow(2, (tempC - 27) / 20) // ~2× more vigorous every 20 °C hotter
  const intensity = info.base * Math.pow(sizeF, 1.3) * tempF
  // vary: natural differences between goes (shape of the piece, oxide layer, ...)
  const duration = Math.min(40, Math.max(2, (vary * info.time * Math.pow(sizeF, 0.8)) / Math.sqrt(tempF)))
  const speed = (info.speed * Math.min(1.8, Math.pow(sizeF, 0.4) * Math.sqrt(tempF))) / Math.sqrt(vary)
  const flame: Flame = metal === 'K' ? 'lilac' : metal === 'Na' && intensity >= NA_FLAME_AT ? 'yellow' : 'none'
  // lithium is never violent enough to explode in a school-sized piece
  const explodes = metal !== 'Li' && intensity >= EXPLODE_AT
  return {
    intensity,
    duration,
    speed,
    fizz: Math.min(1, 0.25 + intensity / 10),
    flame,
    explodes,
    melts: info.melts,
  }
}

/** What the student saw, saved with the trial (used for the results table and report). */
export interface ReactionResult {
  melted: boolean
  flame: Flame
  exploded: boolean
  movement: 'slow' | 'fast' | 'veryFast'
  sound: 'fizz' | 'hiss' | 'crackle'
  durationS: number
}

export function resultFor(metal: MetalId, p: ReactionParams): ReactionResult {
  return {
    melted: p.melts,
    flame: p.flame,
    exploded: p.explodes,
    movement: metal === 'Li' ? 'slow' : metal === 'Na' ? 'fast' : 'veryFast',
    sound: METAL_INFO[metal].sound,
    durationS: Math.round(p.duration),
  }
}

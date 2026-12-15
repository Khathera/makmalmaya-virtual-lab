/**
 * Real-World Error Engine — mistake definitions and detection rules.
 * Each rule looks at the lab state as acid is added and reports a mistake once per trial.
 */
import { endPointVolume } from './titration'
import type { Flow } from './titration'

export type MistakeId = 'fastNearEnd' | 'overshoot' | 'noSwirl' | 'parallax' | 'stoppedEarly' | 'pipetteVolume'

/** How many cm³ past the end point counts as overshooting (about 4 drops). */
export const OVERSHOOT_TOLERANCE = 0.2
/** Adding more than this without swirling is a mistake. */
export const SWIRL_LIMIT = 3.0
/** Within this many cm³ of the end point you should be going drop by drop. */
export const NEAR_END = 2.0

export interface TickInput {
  prevReading: number
  reading: number
  flow: Flow
  addedSinceSwirl: number
  already: Set<MistakeId>
}

/** Returns the mistakes that happen during this tick (each only once per trial). */
export function detectMistakes(i: TickInput): MistakeId[] {
  const E = endPointVolume()
  const found: MistakeId[] = []
  const add = (id: MistakeId) => {
    if (!i.already.has(id) && !found.includes(id)) found.push(id)
  }

  // Pouring fast in the last 2 cm³ before the end point
  if (i.flow === 'fast' && i.reading >= E - NEAR_END && i.prevReading < E + OVERSHOOT_TOLERANCE) add('fastNearEnd')

  // Went past the end point by more than a few drops
  if (i.reading > E + OVERSHOOT_TOLERANCE) add('overshoot')

  // Added a lot of acid without swirling
  if (i.addedSinceSwirl > SWIRL_LIMIT) add('noSwirl')

  return found
}

/**
 * Unmixed acid sits near the drop point, so the solution there loses its pink early.
 * Without swirling, the flask looks like it reached the end point too soon (a "false end point").
 * Returns the volume of acid whose pH the student *sees*.
 */
export function apparentVolume(reading: number, unmixed: number) {
  return reading + 0.45 * Math.min(unmixed, 6)
}

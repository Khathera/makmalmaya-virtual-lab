import { SAMPLE, TITRATION } from '../config/titration'

/**
 * NaOH actually pipetted into the flask for the current trial (cm³). It is 25.00 when the
 * student fills the pipette exactly to the line; a careless fill changes it (and the end point).
 */
export const flaskAlkali = { volume: TITRATION.alkali.volume }

/** True end point (cm³ of acid) for this session's unknown NaOH sample. */
export function endPointVolume(alkaliVolume = flaskAlkali.volume) {
  const { acid, ratio } = TITRATION
  const molAlkali = (SAMPLE.concentration * alkaliVolume) / 1000
  const molAcid = (molAlkali * ratio.acid) / ratio.alkali
  return (molAcid / acid.concentration) * 1000
}

/**
 * pH of the flask after adding `acidVolume` cm³ of acid.
 * Strong acid + strong base (HCl + NaOH).
 */
export function phAfter(acidVolume: number) {
  const { acid } = TITRATION
  const vb = flaskAlkali.volume
  const molOH = (SAMPLE.concentration * vb) / 1000
  const molH = (acid.concentration * Math.max(0, acidVolume)) / 1000
  const totalL = (vb + Math.max(0, acidVolume)) / 1000
  const diff = molOH - molH
  if (Math.abs(diff) < 1e-9) return 7
  if (diff > 0) {
    const pOH = -Math.log10(diff / totalL)
    return 14 - pOH
  }
  return -Math.log10(-diff / totalL)
}

/**
 * How pink phenolphthalein looks at a given pH: 1 = full pink, 0 = colourless.
 * It changes over roughly pH 8.2 – 10.
 */
export function pinkness(pH: number) {
  const t = (pH - 8.2) / (10 - 8.2)
  return Math.min(1, Math.max(0, t))
}

const PINK = [242, 124, 160]
const CLEAR = [236, 242, 246]

/** Flask liquid colour as a hex string, from pinkness 0–1. */
export function flaskColor(pink: number) {
  const c = CLEAR.map((v, i) => Math.round(v + (PINK[i] - v) * pink))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export type Flow = 'closed' | 'drop' | 'slow' | 'fast'

/** Flow rate in cm³ per second for each tap setting. */
export const FLOW_RATE: Record<Flow, number> = {
  closed: 0,
  drop: 0.1, // about 2 drops per second, 0.05 cm³ per drop
  slow: 0.5,
  fast: 2.0,
}

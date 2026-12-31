/**
 * Simple pendulum (KSSM Physics Form 4, 1.2.3: the Simple Pendulum Experiment).
 *
 * Period T = 2π √(l / g), with l measured from the pivot to the CENTRE of the bob.
 * A big swing makes the period a little longer (the small-angle formula only holds below about 10°).
 * From a graph of T² against l the gradient k = 4π² / g, so g = 4π² / k.
 */

export type Planet = 'earth' | 'moon' | 'mars' | 'jupiter'
export const PLANETS: Planet[] = ['earth', 'moon', 'mars', 'jupiter']
/** gravitational field strength (N kg⁻¹ = m s⁻²) */
export const G: Record<Planet, number> = { earth: 9.81, moon: 1.62, mars: 3.71, jupiter: 24.79 }

/** Bob: a steel ball 2.5 cm across. */
export const BOB_R = 0.0125
/** String lengths the clamp can be set to (cm, pivot to the top of the bob). */
export const STRING_MIN = 20
export const STRING_MAX = 100
export const STRING_STEP = 10
/** The pendulum length to the centre of the bob (m). */
export const lengthOf = (stringCm: number) => stringCm / 100 + BOB_R

export const AMPS = [5, 10, 20, 40] as const
export type Amp = (typeof AMPS)[number]
export const AMP_MAX_OK = 10

/** The real period, including the large-swing correction. */
export function truePeriod(lM: number, g: number, ampDeg: number) {
  const th = (ampDeg * Math.PI) / 180
  const T0 = 2 * Math.PI * Math.sqrt(lM / g)
  return T0 * (1 + (th * th) / 16 + (11 * th ** 4) / 3072)
}

/** The ruler reading (cm) for where the student lines up their eye. */
export type MeasurePoint = 'top' | 'centre' | 'bottom'
export type Eye = 'above' | 'level' | 'below'
export const PARALLAX_CM = 0.8
export function rulerReading(stringCm: number, point: MeasurePoint, eye: Eye) {
  const centre = stringCm + BOB_R * 100
  const p = point === 'top' ? stringCm : point === 'bottom' ? centre + BOB_R * 100 : centre
  const e = eye === 'above' ? -PARALLAX_CM : eye === 'below' ? PARALLAX_CM : 0
  return Math.round((p + e) * 10) / 10
}

/** Best straight line through the origin: T² = k l. Returns k (s² m⁻¹) and g. */
export function fitG(points: { l: number; T2: number }[]) {
  if (points.length < 2) return null
  const sxy = points.reduce((s, p) => s + p.l * p.T2, 0)
  const sxx = points.reduce((s, p) => s + p.l * p.l, 0)
  if (sxx <= 0) return null
  const k = sxy / sxx
  return { k, g: (4 * Math.PI * Math.PI) / k }
}

export type MissionId = 'five' | 'g' | 'planet' | 'gate'
export const MISSIONS: MissionId[] = ['five', 'g', 'planet', 'gate']

/** Size of a sensible timing error: anything more than this is "a slip with the stopwatch". */
export const TIMING_TOLERANCE = 0.04
export const MIN_SWINGS = 10

/**
 * Rate of reaction: the "disappearing X" practical (KSSM Chemistry, 7.2.1:
 * factors affecting the rate of reaction, here concentration and temperature).
 *
 *   Na₂S₂O₃(aq) + H₂SO₄(aq) → Na₂SO₄(aq) + S(s) + SO₂(g) + H₂O(l)
 *
 * The yellow sulphur makes the mixture cloudy until the X under the flask can't be seen.
 * At school level, 1/time is directly proportional to the concentration of sodium thiosulphate,
 * and the rate roughly doubles for every 10 °C rise.
 */

/** Concentration of the sodium thiosulphate in the bottle (mol dm⁻³). */
export const THIO_M = 0.2
/** Acid added each time: 5 cm³ of 1.0 mol dm⁻³ sulphuric acid. */
export const ACID_CM3 = 5
export const ACID_M = 1.0
/** Total volume of thiosulphate + water kept the same in every run (fair test). */
export const TOTAL_CM3 = 50
/** Room temperature of a Malaysian school lab (°C). */
export const ROOM_C = 28

/** Seconds × mol dm⁻³: 0.20 mol dm⁻³ at room temperature takes 40 s. */
const K = 8

/** Concentration of sodium thiosulphate after diluting with water (M1V1 = M2V2). */
export function concentration(vThio: number, vWater: number) {
  const v = vThio + vWater
  return v > 0 ? (THIO_M * vThio) / v : 0
}

/** Time for the X to disappear, seen from above, for a clean flask that was swirled (s). */
export function baseTime(conc: number, tempC: number) {
  if (conc <= 0) return Infinity
  return (K / conc) * Math.pow(2, -(tempC - ROOM_C) / 10)
}

/** Sulphur left in an unrinsed flask makes the mixture cloudy sooner. */
export const DIRTY_FACTOR = 0.85
/** Without swirling the acid is not mixed in at once, so the X takes longer to go. */
export const NO_SWIRL_FACTOR = 1.12
/** Looking from the side, the light goes through more of the mixture: the X seems to go too early. */
export const SIDE_FACTOR = 0.7
/** How far off the recorded time can be and still count as accurate. */
export const TIME_TOLERANCE = 0.12
/**
 * The stopwatch must be started within this many lab seconds of adding the acid
 * (6 lab seconds = 1.5 real seconds, enough time to move from the acid to the stopwatch).
 */
export const START_TOLERANCE = 6
/** Swirling counts when it is done within this many lab seconds of adding the acid. */
export const SWIRL_WINDOW = 20

/** How cloudy the mixture is (1 = the X just can't be seen from above). */
export function cloudiness(elapsed: number, tX: number) {
  if (elapsed <= 0 || !isFinite(tX)) return 0
  return Math.min(1.6, Math.pow(elapsed / tX, 1.3))
}

export type MissionId = 'conc' | 'temp'
export const MISSIONS: MissionId[] = ['conc', 'temp']

export const round = (x: number, dp: number) => {
  const k = Math.pow(10, dp)
  return Math.round(x * k) / k
}

/**
 * Photosynthesis (KSSM Biology Form 5, 17.4: factors that affect the rate of photosynthesis).
 *
 * A sprig of Hydrilla sits in a boiling tube of water with some sodium hydrogen carbonate (it gives CO₂),
 * inside a beaker water bath, with a lamp along a metre rule. The oxygen it makes comes out of the cut
 * stem as bubbles: more bubbles a minute means faster photosynthesis.
 *
 *   carbon dioxide + water  —(light, chlorophyll)→  glucose + oxygen
 *
 * The rate is set by whichever factor is in shortest supply (the limiting factor):
 *   light term   grows with light intensity, ≈ 1/d², and depends on the light colour
 *   CO₂ term     grows with the amount of hydrogen carbonate, then levels off
 *   temperature  the enzymes work faster when warmer, best near 35 °C, then are damaged
 * Respiration uses a little oxygen all the time: in very dim light photosynthesis only just pays for
 * it (the compensation point) and no bubbles come out.
 */

export type Filter = 'white' | 'red' | 'blue' | 'green'
export const FILTERS: Filter[] = ['white', 'red', 'blue', 'green']
export const FILTER_COLOUR: Record<Filter, string> = { white: '#fff6cf', red: '#ff5a5f', blue: '#4f8dff', green: '#4cd07d' }
/** how much of each light the chlorophyll can use (green is mostly reflected: that's why leaves look green) */
export const ABSORB: Record<Filter, number> = { white: 1, red: 0.82, blue: 0.9, green: 0.18 }

export const D_MIN = 10
export const D_MAX = 60
export const SPOONS_MAX = 5
export const T_MIN = 10
export const T_MAX = 50
export const T_STEP = 5

/** lab seconds per real second: a one-minute count takes 8 s on screen */
export const SPEED = 7.5
/** after a change, wait this long (lab s) for the bubbling to settle */
export const SETTLE_LAB_S = 30

/** light intensity relative to the lamp at 10 cm (inverse square) */
export const intensity = (d: number) => (D_MIN / d) ** 2

export const lightTerm = (d: number, filter: Filter) => 1 - Math.exp(-intensity(d) * ABSORB[filter] * 2.6)
export const co2Term = (spoons: number) => 1 - Math.exp(-(0.35 + spoons) * 0.95)
/** enzymes: rise to a best temperature, then fall fast as they are damaged */
export function tempTerm(t: number) {
  const best = 34
  return t <= best ? Math.exp(-(((t - best) / 15) ** 2)) : Math.exp(-(((t - best) / 7) ** 2))
}

/** the most bubbles a minute this sprig can make */
const GROSS_MAX = 44
/** oxygen the plant uses for its own respiration (bubbles' worth a minute) */
const RESPIRATION = 2.2

/** which factor is holding the rate back right now */
export type Limit = 'light' | 'co2' | 'temp'
export function limiting(d: number, filter: Filter, spoons: number, t: number): Limit {
  const L = lightTerm(d, filter)
  const C = co2Term(spoons)
  const T = tempTerm(t)
  if (T < 0.55 && T < Math.min(L, C)) return 'temp'
  return L <= C ? 'light' : 'co2'
}

/** gross rate (all the oxygen made) and the bubbles you see (after respiration), per minute */
export function rates(d: number, filter: Filter, spoons: number, t: number) {
  const gross = GROSS_MAX * tempTerm(t) * Math.min(lightTerm(d, filter), co2Term(spoons))
  return { gross, bubbles: Math.max(0, gross - RESPIRATION) }
}

/** a lamp close by heats the water unless there is a heat shield (°C it would add) */
export const lampHeat = (d: number, shield: boolean) => (shield ? 0 : Math.min(16, 15 * intensity(d)))

export function poisson(mean: number) {
  if (mean <= 0) return 0
  if (mean > 40) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gauss()))
  const L = Math.exp(-mean)
  let k = 0
  let p = 1
  do {
    k++
    p *= Math.random()
  } while (p > L)
  return k - 1
}
function gauss() {
  const u = 1 - Math.random()
  const v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/* ---------- levels ---------- */

export type PsLevel = 'light' | 'co2' | 'temp' | 'colour'
export const PS_LEVELS: PsLevel[] = ['light', 'co2', 'temp', 'colour']
export type PsMission = PsLevel
/** the answer to each level's question */
export const ANSWER: Record<PsLevel, string> = { light: 'more', co2: 'levels', temp: 'peak', colour: 'green' }
export const CHOICES: Record<PsLevel, string[]> = {
  light: ['more', 'less', 'same'],
  co2: ['levels', 'forever', 'less'],
  temp: ['peak', 'rise', 'fall'],
  colour: ['red', 'blue', 'green'],
}

/**
 * Radioactivity (KSSM Physics Form 5, Chapter 6 Nuclear Physics: radioactive decay).
 *
 * A Geiger–Müller counter counts the radiation that reaches it. Some of the counts are always there:
 * the background radiation (rocks, the air, space), so a real reading is
 *   corrected count = count − background count.
 * Alpha is stopped by a sheet of paper (and by a few cm of air), beta by a few mm of aluminium,
 * and gamma is only cut down by thick lead. Further from the source, fewer counts (about 1 / d²).
 * Half-life: the time for the count rate of a sample to fall to half.
 */

export type Ray = 'alpha' | 'beta' | 'gamma'
export const RAYS: Ray[] = ['alpha', 'beta', 'gamma']
export type Shield = 'none' | 'paper' | 'aluminium' | 'lead'
export const SHIELDS: Shield[] = ['paper', 'aluminium', 'lead']
/** what is in the source holder */
export type Source = Ray | 'mystery' | null

/** the colour of each source's cap */
export const RAY_COLOUR: Record<Ray | 'mystery', string> = { alpha: '#e63946', beta: '#2a7fd0', gamma: '#2fbf71', mystery: '#ffb703' }
export const RAY_SYMBOL: Record<Ray, string> = { alpha: 'α', beta: 'β', gamma: 'γ' }

/** background radiation, counts per second (about 30 a minute) */
export const BACKGROUND_RATE = 0.5
/** one count lasts 10 s of lab time */
export const COUNT_SECONDS = 10
/** the counter on its rail: distance from the source (cm) */
export const D_MIN = 2
export const D_MAX = 30
/** alpha only travels a few cm in air */
export const ALPHA_RANGE = 5

/** counts per second at 2 cm with nothing in the way */
const STRENGTH: Record<Ray | 'mystery', number> = { alpha: 32, beta: 40, gamma: 26, mystery: 60 }

/** how much of each ray gets through each shield (the rest is stopped) */
export const PASS: Record<Shield, Record<Ray, number>> = {
  none: { alpha: 1, beta: 1, gamma: 1 },
  paper: { alpha: 0, beta: 0.92, gamma: 1 },
  aluminium: { alpha: 0, beta: 0.01, gamma: 0.93 },
  lead: { alpha: 0, beta: 0, gamma: 0.22 },
}

/** the shield that stops each ray (for gamma: the one that cuts it down the most) */
export const STOPPED_BY: Record<Ray, Shield> = { alpha: 'paper', beta: 'aluminium', gamma: 'lead' }

/** counts per second from the source reaching the counter (no background) */
export function sourceRate(src: Source, shield: Shield, d: number, activity = 1) {
  if (!src) return 0
  const ray: Ray = src === 'mystery' ? 'beta' : src
  if (ray === 'alpha' && d > ALPHA_RANGE) return 0
  // alpha gets weaker quickly as it uses up its energy in the air
  const air = ray === 'alpha' ? Math.max(0, 1 - (d - D_MIN) / (ALPHA_RANGE - D_MIN + 1)) : 1
  return STRENGTH[src] * (D_MIN / d) ** 2 * PASS[shield][ray] * air * activity
}

/** a random count for a rate over some seconds (Poisson) */
export function poisson(mean: number) {
  if (mean <= 0) return 0
  if (mean > 50) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gauss()))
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

/* ---------- Level 4: the mystery sample and its half-life ---------- */

export type Isotope = 'radon' | 'protactinium' | 'barium'
export const ISOTOPES: Isotope[] = ['radon', 'protactinium', 'barium']
/** half-lives in seconds */
export const HALF_LIFE: Record<Isotope, number> = { radon: 56, protactinium: 72, barium: 153 }
/** the stopwatch runs this many times faster than real time, so a half-life doesn't take minutes */
export const SPEED = 8
/** the sample's count rate at the start (counts in 10 s, above background) */
export const MYSTERY_START = 400

/** corrected counts in 10 s from the sample at lab time t (s) */
export const mysteryCount = (iso: Isotope, t: number) => MYSTERY_START * 2 ** (-t / HALF_LIFE[iso])

/* ---------- levels and missions ---------- */

export type RaMission = 'bg' | 'alpha' | 'beta' | 'gamma' | 'mystery'
export const RA_MISSIONS: RaMission[] = ['bg', 'alpha', 'beta', 'gamma', 'mystery']
/** what the student must measure for each ray (with nothing in the way first) */
export const NEED: Record<Ray, Shield[]> = {
  alpha: ['none', 'paper'],
  beta: ['none', 'paper', 'aluminium'],
  gamma: ['none', 'aluminium', 'lead'],
}

/** stars for a reading: 3 = worked out right first time, 2 = on the second go, 1 = after a hint */
export const starsForTries = (tries: number) => (tries <= 0 ? 3 : tries === 1 ? 2 : 1)

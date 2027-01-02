/**
 * Real and apparent depth (KSSM Physics Form 4, 6.1.6: refractive index of a medium using real depth and
 * apparent depth).
 *
 * Looking straight down, a coin under H cm of liquid seems to be only h = H / n deep.
 * Looking at an angle θ it seems even shallower: h = H n² cos³θ / (n² − sin²θ)^(3/2).
 * The student finds the image with a search pin and the no-parallax method, then n = H / h
 * (or 1 / gradient of the h – H graph).
 */

export type Liquid = 'water' | 'oil' | 'mystery'
export const LIQUIDS: Liquid[] = ['water', 'oil', 'mystery']
/** what the mystery liquid can really be (the student works it out from n) */
export type Candidate = 'water' | 'ethanol' | 'syrup' | 'oil'
export const CANDIDATES: Candidate[] = ['water', 'ethanol', 'syrup', 'oil']
export const CANDIDATE_N: Record<Candidate, number> = { water: 1.33, ethanol: 1.36, syrup: 1.44, oil: 1.47 }
export const MYSTERY_CHOICES: Candidate[] = ['ethanol', 'syrup']
export const N: Record<Liquid, number> = { water: 1.33, oil: 1.47, mystery: 1.36 }
export const LIQUID_COLOUR: Record<Liquid, string> = { water: '#5fb8ef', oil: '#f1c84b', mystery: '#b48cf0' }

/** depths the jar can be filled to (cm) */
export const DEPTH_MIN = 0
export const DEPTH_MAX = 16
/** the jug pours (and the tap drains) 1 cm at a time while you hold it */
export const DEPTH_STEP = 1
/** jar height (cm) */
export const JAR_H = 20

export const ANGLES = [0, 30] as const
export type Angle = (typeof ANGLES)[number]

export function apparentDepth(H: number, n: number, angleDeg = 0) {
  const th = (angleDeg * Math.PI) / 180
  const s2 = Math.sin(th) ** 2
  return (H * n * n * Math.cos(th) ** 3) / Math.pow(n * n - s2, 1.5)
}

/** h against H through the origin: h = m H, so n = 1 / m */
export function fitN(points: { H: number; h: number }[]) {
  if (points.length < 2) return null
  const sxy = points.reduce((s, p) => s + p.H * p.h, 0)
  const sxx = points.reduce((s, p) => s + p.H * p.H, 0)
  if (sxx <= 0) return null
  const m = sxy / sxx
  return { m, n: 1 / m }
}

/** careful depths needed per liquid to find n and open the next level */
export const DEPTHS_NEEDED = 2

export type MissionId = 'five' | 'n' | 'liquid' | 'mystery' | 'fish'
export const MISSIONS: MissionId[] = ['five', 'n', 'liquid', 'mystery', 'fish']

/** levels unlock one after the other */
export const LEVEL_OF: Record<Liquid, number> = { water: 1, oil: 2, mystery: 3 }
export const FISH_TO_WIN = 3

/** stars for a reading: 3 = spot on, 2 = within the no-parallax range, 1 = a mistake */
export function starsFor(err: number, clean: boolean) {
  if (!clean) return 1
  return Math.abs(err) <= 0.15 ? 3 : 2
}

/** the pin has to be within this of the image (cm) for "no parallax" */
export const PARALLAX_TOL = 0.3
/** the liquid settles this long after pouring (ms) */
export const SETTLE_MS = 3000

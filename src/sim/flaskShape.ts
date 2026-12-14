import { LAYOUT } from '../config/titration'

/**
 * Inner shape of the conical flask, used to work out how high the liquid
 * stands for a given volume. Heights are scene units from the flask base.
 */
const H = LAYOUT.flaskHeight
const BASE_Y = 0.03 // inner bottom
const CONE_START = 0.1
const NECK_Y = H * 0.72
const R_BOTTOM = 0.7
const R_CONE = 0.71
const R_NECK = 0.2

/** Inner radius of the flask at height y. */
export function innerRadius(y: number) {
  if (y <= CONE_START) return R_BOTTOM + ((R_CONE - R_BOTTOM) * (y - BASE_Y)) / (CONE_START - BASE_Y)
  if (y <= NECK_Y) return R_CONE - ((R_CONE - R_NECK) * (y - CONE_START)) / (NECK_Y - CONE_START)
  return 0.18
}

/** Volume (scene units³) of liquid filled up to height h. */
function volumeUpTo(h: number) {
  const steps = 120
  let v = 0
  const dy = (h - BASE_Y) / steps
  for (let i = 0; i < steps; i++) {
    const r = innerRadius(BASE_Y + (i + 0.5) * dy)
    v += Math.PI * r * r * dy
  }
  return Math.max(0, v)
}

/** The flask holds about this many cm³ below the neck (like a 100 cm³ flask, drawn generously). */
const CAPACITY_CM3 = 90
const UNITS_PER_CM3 = volumeUpTo(NECK_Y) / CAPACITY_CM3

/** Liquid surface height for a volume in cm³ (found by bisection). */
export function heightForVolume(cm3: number) {
  if (cm3 <= 0) return BASE_Y
  const target = Math.min(cm3, CAPACITY_CM3) * UNITS_PER_CM3
  let lo = BASE_Y
  let hi = NECK_Y
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (volumeUpTo(mid) < target) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Outline points (radius, height) of the liquid body up to height h, for a LatheGeometry. */
export function liquidOutline(h: number): [number, number][] {
  const pts: [number, number][] = [[0, BASE_Y]]
  const samples = [BASE_Y, CONE_START, ...[0.25, 0.5, 0.75].map((f) => CONE_START + f * (NECK_Y - CONE_START))]
  for (const y of samples) if (y < h) pts.push([innerRadius(y) - 0.01, y])
  pts.push([innerRadius(h) - 0.01, h])
  pts.push([0, h])
  return pts
}

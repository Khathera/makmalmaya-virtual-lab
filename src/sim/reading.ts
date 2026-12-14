import { LAYOUT, readingToY } from '../config/titration'

/** Where the eye was compared with the meniscus when the reading was taken. */
export type EyePosition = 'level' | 'above' | 'below'

export type ReadingResult =
  | { status: 'tooFar' }
  | { status: 'ok'; value: number; trueValue: number; eye: EyePosition; angleDeg: number }

/** Burette readings are recorded to the nearest 0.05 cm³ (2 decimal places). */
export function round05(v: number) {
  return Math.round(v * 20) / 20
}

/** Closest the eye must be to read the scale (scene units). */
export const MAX_READ_DISTANCE = 3.6
/** Within this angle the eye counts as level with the meniscus. */
export const LEVEL_TOLERANCE_DEG = 4

/**
 * Reads the burette the way a student would, from the camera ("eye") position.
 * The printed scale sits on the outside of the tube, in front of the meniscus,
 * so looking from above makes the line appear lower on the scale (reading too low),
 * and looking from below makes the reading too high.
 */
export function takeReading(trueReading: number, eye: { x: number; y: number; z: number }): ReadingResult {
  const levelY = readingToY(trueReading)
  const horizontal = Math.hypot(eye.x - LAYOUT.buretteX, eye.z - LAYOUT.buretteZ)
  const dy = eye.y - levelY
  if (Math.hypot(horizontal, dy) > MAX_READ_DISTANCE) return { status: 'tooFar' }

  const angleDeg = (Math.atan2(dy, Math.max(horizontal, 0.01)) * 180) / Math.PI
  if (Math.abs(angleDeg) <= LEVEL_TOLERANCE_DEG) {
    return { status: 'ok', value: round05(trueReading), trueValue: trueReading, eye: 'level', angleDeg }
  }
  // Shift grows with the angle (about 0.3 cm³ at 30°), like a real 50 cm³ burette
  const tan = Math.max(-1.6, Math.min(1.6, Math.tan((angleDeg * Math.PI) / 180)))
  const shifted = Math.max(0, trueReading - 0.55 * tan)
  return {
    status: 'ok',
    value: round05(shifted),
    trueValue: trueReading,
    eye: angleDeg > 0 ? 'above' : 'below',
    angleDeg,
  }
}

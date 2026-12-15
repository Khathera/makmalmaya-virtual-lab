/**
 * Turns a finished trial into a diagnosis: what went wrong, how it changed the result,
 * a technique score, and whether the accurate trials are concordant.
 */
import type { TrialResult } from '../store/lab'
import { OVERSHOOT_TOLERANCE, type MistakeId } from './errors'
import { endPointVolume } from './titration'

export type Effect = 'tooHigh' | 'tooLow' | 'uncertain' | 'none'

export interface Finding {
  id: MistakeId | 'parallaxInitial' | 'parallaxFinal'
  /** How this mistake moved the titre (volume used) */
  effect: Effect
  /** Numbers to show, e.g. how far past the end point */
  amount?: number
  /** In the rough trial, speed and overshooting are expected */
  allowedInRough?: boolean
}

export interface TechniqueCheck {
  key: 'pipette' | 'eyeLevel' | 'swirl' | 'slowNearEnd' | 'endPoint'
  ok: boolean
  /** Not counted (rough trial) */
  skipped?: boolean
}

export interface Diagnosis {
  findings: Finding[]
  checks: TechniqueCheck[]
  score: number
  outOf: number
  /** recorded titre − true end point volume */
  error: number
}

export function diagnose(r: TrialResult): Diagnosis {
  const E = endPointVolume(r.alkaliVolume ?? 25)
  const rough = r.n === 0
  const findings: Finding[] = []
  const has = (id: MistakeId) => r.mistakes.includes(id)

  if (has('pipetteVolume'))
    findings.push({ id: 'pipetteVolume', effect: (r.alkaliVolume ?? 25) > 25 ? 'tooHigh' : 'tooLow', amount: Math.abs((r.alkaliVolume ?? 25) - 25) })
  if (has('noSwirl')) findings.push({ id: 'noSwirl', effect: 'uncertain' })
  if (has('fastNearEnd')) findings.push({ id: 'fastNearEnd', effect: 'tooHigh', allowedInRough: rough })
  if (has('overshoot')) findings.push({ id: 'overshoot', effect: 'tooHigh', amount: r.trueVolume - E, allowedInRough: rough })
  if (has('stoppedEarly')) findings.push({ id: 'stoppedEarly', effect: 'tooLow', amount: E - r.trueVolume })
  if (r.initial.eye !== 'level') {
    // initial read too low (eye above) → titre too big, and vice versa
    findings.push({
      id: 'parallaxInitial',
      effect: r.initial.eye === 'above' ? 'tooHigh' : 'tooLow',
      amount: Math.abs(r.initial.value - r.initial.trueValue),
    })
  }
  if (r.final.eye !== 'level') {
    findings.push({
      id: 'parallaxFinal',
      effect: r.final.eye === 'above' ? 'tooLow' : 'tooHigh',
      amount: Math.abs(r.final.value - r.final.trueValue),
    })
  }

  const parallax = r.initial.eye !== 'level' || r.final.eye !== 'level'
  const checks: TechniqueCheck[] = [
    { key: 'pipette', ok: !has('pipetteVolume') },
    { key: 'eyeLevel', ok: !parallax },
    { key: 'swirl', ok: !has('noSwirl') },
    { key: 'slowNearEnd', ok: !has('fastNearEnd'), skipped: rough },
    { key: 'endPoint', ok: !has('overshoot') && !has('stoppedEarly'), skipped: rough },
  ]
  const counted = checks.filter((c) => !c.skipped)
  return {
    findings,
    checks,
    score: counted.filter((c) => c.ok).length,
    outOf: counted.length,
    error: r.volume - E,
  }
}

/** Stopped clearly before the end point (e.g. fooled by a false end point). */
export function stoppedEarly(trueVolume: number) {
  return trueVolume < endPointVolume() - OVERSHOOT_TOLERANCE
}

export interface Concordance {
  /** Accurate (non-rough) trials */
  count: number
  /** The closest pair of accurate titres */
  pair: [TrialResult, TrialResult] | null
  diff: number | null
  concordant: boolean
  /** Average of the concordant pair (2 d.p.) */
  average: number | null
}

/** KSSM rule: repeat until two accurate titres agree within 0.10 cm³; average those. */
export function concordance(results: TrialResult[]): Concordance {
  const acc = results.filter((r) => r.n > 0)
  let best: [TrialResult, TrialResult] | null = null
  let bestDiff = Infinity
  for (let i = 0; i < acc.length; i++)
    for (let j = i + 1; j < acc.length; j++) {
      const d = Math.abs(acc[i].volume - acc[j].volume)
      if (d < bestDiff - 1e-9) {
        bestDiff = d
        best = [acc[i], acc[j]]
      }
    }
  const concordant = best !== null && bestDiff <= 0.1 + 1e-9
  return {
    count: acc.length,
    pair: best,
    diff: best ? Math.round(bestDiff * 100) / 100 : null,
    concordant,
    average: concordant && best ? Math.round(((best[0].volume + best[1].volume) / 2) * 100) / 100 : null,
  }
}

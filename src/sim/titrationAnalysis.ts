/**
 * The student's own calculation from their recorded results, compared with the
 * true value of this session's unknown NaOH sample.
 */
import { SAMPLE, TITRATION } from '../config/titration'
import type { TrialResult } from '../store/lab'
import { concordance } from './diagnosis'
import { endPointVolume } from './titration'

export type Accuracy = 'excellent' | 'good' | 'fair' | 'poor'

export interface TitrationAnalysis {
  accurate: TrialResult[]
  /** trials used for the average (the concordant pair, or all accurate trials) */
  used: TrialResult[]
  concordant: boolean
  avg: number
  molAcid: number
  molAlkali: number
  /** concentration of NaOH calculated by the student */
  Mb: number
  trueConc: number
  trueEnd: number
  /** |student − true| ÷ true × 100 */
  percentError: number
  accuracy: Accuracy
}

export function accuracyOf(percentError: number): Accuracy {
  if (percentError <= 0.5) return 'excellent'
  if (percentError <= 1.5) return 'good'
  if (percentError <= 3) return 'fair'
  return 'poor'
}

export function analyseTitration(results: TrialResult[]): TitrationAnalysis | null {
  const accurate = results.filter((r) => r.n > 0)
  if (accurate.length === 0) return null
  const c = concordance(results)
  const used = c.concordant && c.pair ? c.pair : accurate
  const avg =
    c.concordant && c.average !== null
      ? c.average
      : Math.round((used.reduce((a, r) => a + r.volume, 0) / used.length) * 100) / 100
  const Ma = TITRATION.acid.concentration
  const Vb = TITRATION.alkali.volume
  const molAcid = (Ma * avg) / 1000
  const molAlkali = (molAcid * TITRATION.ratio.alkali) / TITRATION.ratio.acid
  const Mb = molAlkali / (Vb / 1000)
  const trueConc = SAMPLE.concentration
  const percentError = (Math.abs(Mb - trueConc) / trueConc) * 100
  return {
    accurate,
    used,
    concordant: c.concordant,
    avg,
    molAcid,
    molAlkali,
    Mb,
    trueConc,
    trueEnd: endPointVolume(TITRATION.alkali.volume),
    percentError,
    accuracy: accuracyOf(percentError),
  }
}

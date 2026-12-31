import { validRun, type ClMistake, type ClRun } from '../store/cell'
import { theoryV, type Metal } from './cell'

export const CL_PENALTY: Record<ClMistake, number> = {
  clNoGoggles: 20,
  clDirty: 10,
  clNoBridge: 10,
  clDryBridge: 10,
  clSwapped: 10,
}

export interface ClBar {
  metal: Metal
  measured: number | null
  theory: number
}

export interface ClDiagnosis {
  score: number
  mistakes: ClMistake[]
  /** trustworthy readings: clean strips, wet bridge, right way round, one fresh cell */
  good: ClRun[]
  /** voltage of each metal against copper */
  bars: ClBar[]
  /** metals ranked from the student's own readings against copper (most electropositive first) */
  ranking: Metal[]
}

const AGAINST_CU: Metal[] = ['Mg', 'Zn', 'Fe', 'Pb']

export function diagnoseCell(runs: ClRun[], mistakes: ClMistake[]): ClDiagnosis {
  const good = runs.filter((r) => validRun(r) && !r.series && r.hours === 0)
  const bars: ClBar[] = AGAINST_CU.map((metal) => {
    const mine = good.filter((r) => r.plus === 'Cu' && r.minus === metal).slice(-1)[0]
    return { metal, measured: mine?.volts ?? null, theory: theoryV(metal, 'Cu') }
  })
  const ranking = bars
    .filter((b) => b.measured != null)
    .sort((a, b) => (b.measured as number) - (a.measured as number))
    .map((b) => b.metal)
  const lost = mistakes.reduce((s, m) => s + CL_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => CL_PENALTY[b] - CL_PENALTY[a]),
    good,
    bars,
    ranking,
  }
}

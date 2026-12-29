import { validRun, type HnMistake, type HnRun } from '../store/heat'
import { pairOf, trueDH, type PairId } from './heat'

export const HN_PENALTY: Record<HnMistake, number> = {
  hnNoGoggles: 20,
  hnCup: 10,
  hnNoInitial: 10,
  hnNoStir: 10,
  hnEarly: 10,
  hnLate: 10,
}

export interface HnBar {
  pair: PairId
  measured: number | null
  theory: number
  runId: number | null
}

export interface HnDiagnosis {
  score: number
  mistakes: HnMistake[]
  recorded: HnRun[]
  /** one bar per acid–alkali pair: the student's best trustworthy value (polystyrene cup if possible) */
  bars: HnBar[]
}

const PAIRS: { pair: PairId; acid: 'HCl' | 'CH3COOH'; alkali: 'NaOH' | 'NH3' }[] = [
  { pair: 'ss', acid: 'HCl', alkali: 'NaOH' },
  { pair: 'ws', acid: 'CH3COOH', alkali: 'NaOH' },
  { pair: 'sw', acid: 'HCl', alkali: 'NH3' },
  { pair: 'ww', acid: 'CH3COOH', alkali: 'NH3' },
]

export function diagnoseHeat(runs: HnRun[], mistakes: HnMistake[]): HnDiagnosis {
  const recorded = runs.filter((r) => r.recorded != null)
  const bars: HnBar[] = PAIRS.map(({ pair, acid, alkali }) => {
    const mine = recorded.filter((r) => pairOf(r.acid, r.alkali) === pair && validRun(r))
    const best = mine.filter((r) => r.cup === 'poly').slice(-1)[0] ?? mine.slice(-1)[0]
    return { pair, measured: best?.dh ?? null, theory: trueDH(acid, alkali), runId: best?.id ?? null }
  })
  const lost = mistakes.reduce((s, m) => s + HN_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => HN_PENALTY[b] - HN_PENALTY[a]),
    recorded,
    bars,
  }
}

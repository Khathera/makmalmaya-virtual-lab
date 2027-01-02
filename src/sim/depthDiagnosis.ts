import { goodRun, nFrom, type RdMistake, type RdRun } from '../store/depth'
import { CANDIDATE_N, LIQUIDS, N, type Candidate, type Liquid } from './depth'

export const RD_PENALTY: Record<RdMistake, number> = { rdParallax: 15, rdAngle: 10, rdRipples: 10 }

export interface RdFit {
  liquid: Liquid
  /** gradient of h against H */
  m: number
  n: number
  errPct: number
}

export function diagnoseDepth(runs: RdRun[], mistakes: RdMistake[], mysteryIs?: Candidate) {
  const fits: RdFit[] = []
  for (const liquid of LIQUIDS) {
    const f = nFrom(runs, liquid)
    const real = liquid === 'mystery' && mysteryIs ? CANDIDATE_N[mysteryIs] : N[liquid]
    if (f) fits.push({ liquid, m: f.m, n: f.n, errPct: (Math.abs(f.n - real) / real) * 100 })
  }
  const lost = mistakes.reduce((s, m) => s + RD_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => RD_PENALTY[b] - RD_PENALTY[a]),
    fits,
    good: runs.filter(goodRun),
  }
}

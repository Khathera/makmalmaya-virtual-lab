import type { RaMistake, RaRun } from '../store/radio'

export const RA_PENALTY: Record<RaMistake, number> = { raHand: 20, raBackground: 10, raDistance: 10 }

export function diagnoseRadio(runs: RaRun[], mistakes: RaMistake[]) {
  const lost = mistakes.reduce((s, m) => s + RA_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => RA_PENALTY[b] - RA_PENALTY[a]),
    stars: runs.reduce((a, r) => a + r.stars, 0),
  }
}

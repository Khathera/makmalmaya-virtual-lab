import type { PsMistake, PsRun } from '../store/photo'

export const PS_PENALTY: Record<PsMistake, number> = { psFair: 15, psHeat: 10, psRush: 10 }

export function diagnosePhoto(runs: PsRun[], mistakes: PsMistake[]) {
  const lost = mistakes.reduce((s, m) => s + PS_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => PS_PENALTY[b] - PS_PENALTY[a]),
    stars: runs.reduce((a, r) => a + r.stars, 0),
  }
}

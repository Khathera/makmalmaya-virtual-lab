import { gFrom, goodRun, type PdMistake, type PdRun } from '../store/pendulum'
import { G, PLANETS, type Planet } from './pendulum'

export const PD_PENALTY: Record<PdMistake, number> = {
  pdAmplitude: 10,
  pdFewSwings: 15,
  pdLength: 10,
  pdParallax: 10,
  pdTiming: 10,
}

export interface PdFit {
  planet: Planet
  /** gradient of T² against l (s² m⁻¹) */
  k: number
  g: number
  errPct: number
  points: number
}

export interface PdDiagnosis {
  /** accuracy score (this lab has no safety mistakes) */
  score: number
  mistakes: PdMistake[]
  fits: PdFit[]
  good: PdRun[]
}

export function diagnosePendulum(runs: PdRun[], mistakes: PdMistake[]): PdDiagnosis {
  const fits: PdFit[] = []
  for (const planet of PLANETS) {
    const f = gFrom(runs, planet)
    if (!f) continue
    fits.push({
      planet,
      k: f.k,
      g: f.g,
      errPct: (Math.abs(f.g - G[planet]) / G[planet]) * 100,
      points: runs.filter((r) => r.planet === planet && goodRun(r)).length,
    })
  }
  const lost = mistakes.reduce((s, m) => s + PD_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => PD_PENALTY[b] - PD_PENALTY[a]),
    fits,
    good: runs.filter(goodRun),
  }
}

import type { RrMistake, RrRun } from '../store/rate'
import { volumeOk } from '../store/rate'
import { ROOM_C } from './rate'

export const RR_PENALTY: Record<RrMistake, number> = {
  rrNoGoggles: 20,
  rrVolume: 10,
  rrDirty: 10,
  rrNoSwirl: 10,
  rrTimerStart: 10,
  rrSideView: 10,
  rrEarlyStop: 10,
  rrLateStop: 10,
}

export interface RrPoint {
  runId: number
  x: number
  y: number
  /** made with a mistake that changes the time */
  doubtful: boolean
}

export interface RrDiagnosis {
  score: number
  mistakes: RrMistake[]
  recorded: RrRun[]
  /** 1/t against concentration, room-temperature runs */
  concPoints: RrPoint[]
  /** 1/t against temperature, for the concentration used most */
  tempPoints: RrPoint[]
  tempConc: number | null
}

const TIME_ISSUES: RrMistake[] = ['rrDirty', 'rrNoSwirl', 'rrTimerStart', 'rrSideView', 'rrEarlyStop', 'rrLateStop', 'rrVolume']

export function diagnoseRate(runs: RrRun[], mistakes: RrMistake[]): RrDiagnosis {
  const recorded = runs.filter((r) => r.recorded != null && r.recorded > 0)
  const pt = (r: RrRun, x: number): RrPoint => ({
    runId: r.id,
    x,
    y: 1 / (r.recorded as number),
    doubtful: r.issues.some((m) => TIME_ISSUES.includes(m)),
  })
  const concPoints = recorded.filter((r) => volumeOk(r) && Math.abs(r.tempC - ROOM_C) <= 2).map((r) => pt(r, r.conc))
  // temperature graph: the concentration with the most runs at different temperatures
  const groups: RrRun[][] = []
  for (const r of recorded.filter(volumeOk)) {
    const g = groups.find((x) => Math.abs(x[0].conc - r.conc) < 0.005)
    if (g) g.push(r)
    else groups.push([r])
  }
  const spread = (g: RrRun[]) => new Set(g.map((r) => Math.round(r.tempC / 4))).size
  const best = groups.sort((a, b) => spread(b) - spread(a))[0]
  const tempPoints = best && spread(best) >= 2 ? best.map((r) => pt(r, r.tempC)) : []
  const lost = mistakes.reduce((s, m) => s + RR_PENALTY[m], 0)
  return {
    score: Math.max(0, 100 - lost),
    mistakes: [...mistakes].sort((a, b) => RR_PENALTY[b] - RR_PENALTY[a]),
    recorded,
    concPoints,
    tempPoints,
    tempConc: tempPoints.length ? best[0].conc : null,
  }
}

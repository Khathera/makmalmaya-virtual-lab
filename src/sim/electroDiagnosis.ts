import { productAt, type Side } from './electro'
import type { ElMistake, ElRun } from '../store/electro'

export const EL_PENALTY: Record<ElMistake, number> = {
  elNoGoggles: 20,
  elWrongRecord: 15,
  elLiveChange: 10,
  elKeyAnode: 10,
  elNotCleaned: 10,
  elHighCurrent: 10,
  elSpill: 10,
}

export interface ElDiagnosis {
  score: number
  mistakes: ElMistake[]
  /** records that don't match what really happened */
  wrong: { runId: number; side: Side }[]
  recorded: number
}

export function diagnoseElectro(runs: ElRun[], mistakes: ElMistake[]): ElDiagnosis {
  const wrong: { runId: number; side: Side }[] = []
  let recorded = 0
  for (const r of runs) {
    for (const side of ['anode', 'cathode'] as Side[]) {
      const rec = r.records[side]
      if (!rec) continue
      recorded++
      if (rec !== productAt(side, r.solution, side === 'anode' ? r.anode : r.cathode)) wrong.push({ runId: r.id, side })
    }
  }
  const all = [...mistakes]
  if (wrong.length && !all.includes('elWrongRecord')) all.push('elWrongRecord')
  const lost = all.reduce((s, m) => s + EL_PENALTY[m], 0)
  return { score: Math.max(0, 100 - lost), mistakes: all.sort((a, b) => EL_PENALTY[b] - EL_PENALTY[a]), wrong, recorded }
}

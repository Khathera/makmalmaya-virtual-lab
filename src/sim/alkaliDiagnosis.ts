import type { AkMistake, AlkaliTrial, MetalId } from '../store/alkali'

/** Points lost for each kind of mistake (counted once per session, however often it happened). */
export const PENALTY: Record<AkMistake, number> = {
  akNoGoggles: 20,
  akHand: 20,
  akTooBig: 15,
  akUnfair: 15,
  akNotDried: 10,
  akHotWater: 10,
  akExploded: 10,
  akTooFull: 5,
}

/** Correct order, most → least reactive (reactivity increases down Group 1). */
export const CORRECT_RANKING: MetalId[] = ['K', 'Na', 'Li']

export interface AkDiagnosis {
  score: number
  /** each mistake once, with the metals it happened with */
  mistakes: { id: AkMistake; metals: MetalId[] }[]
  testedMetals: MetalId[]
  allTested: boolean
  litmusAll: boolean
  fair: boolean
  safe: boolean
}

export function diagnoseAlkali(trials: AlkaliTrial[]): AkDiagnosis {
  const done = trials.filter((t) => t.result)
  const map = new Map<AkMistake, MetalId[]>()
  for (const t of done) {
    for (const m of t.mistakes) {
      const list = map.get(m) ?? []
      if (!list.includes(t.metal)) list.push(t.metal)
      map.set(m, list)
    }
  }
  const mistakes = [...map.entries()]
    .map(([id, metals]) => ({ id, metals }))
    .sort((a, b) => PENALTY[b.id] - PENALTY[a.id])
  const lost = mistakes.reduce((sum, m) => sum + PENALTY[m.id], 0)
  const testedMetals = [...new Set(done.map((t) => t.metal))]
  // latest trial for each metal decides whether its litmus was tested
  const latest = new Map<MetalId, AlkaliTrial>()
  for (const t of done) latest.set(t.metal, t)
  return {
    score: Math.max(0, 100 - lost),
    mistakes,
    testedMetals,
    allTested: testedMetals.length === 3,
    litmusAll: testedMetals.length > 0 && [...latest.values()].every((t) => !!t.litmus),
    fair: !map.has('akUnfair'),
    safe: !['akNoGoggles', 'akHand', 'akTooBig', 'akExploded'].some((m) => map.has(m as AkMistake)),
  }
}

export function rankingCorrect(r: MetalId[]) {
  return r.length === 3 && r.every((m, i) => m === CORRECT_RANKING[i])
}

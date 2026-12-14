import { recordCorrect, REAGENTS, type Ion, type Notebook, type Reagent } from './salt'
import type { SlMistake } from '../store/salt'

export const SL_PENALTY: Record<SlMistake, number> = {
  slNoGoggles: 20,
  slMixed: 15,
  slWrongRecord: 15,
  slTooFast: 10,
  slNoShake: 10,
  slWrongAnswer: 10,
  slTooMuch: 5,
}

export interface SaltDiagnosis {
  score: number
  mistakes: SlMistake[]
  /** reagents whose written observation does not match what really happens with the sample */
  wrongRecords: Reagent[]
  recorded: Reagent[]
  complete: boolean
}

export function diagnoseSalt(ion: Ion, notebook: Notebook, mistakes: SlMistake[], answers: Ion[]): SaltDiagnosis {
  const recorded = REAGENTS.filter((r) => notebook[r]?.few)
  const wrongRecords = recorded.filter((r) => !recordCorrect(ion, r, notebook[r]!))
  const all = [...mistakes]
  if (wrongRecords.length && !all.includes('slWrongRecord')) all.push('slWrongRecord')
  const wrongAnswers = answers.filter((a) => a !== ion).length
  let lost = all.filter((m) => m !== 'slWrongAnswer').reduce((s, m) => s + SL_PENALTY[m], 0)
  lost += Math.min(30, wrongAnswers * SL_PENALTY.slWrongAnswer)
  const complete =
    !!notebook.NaOH?.few && !!notebook.NaOH?.excess && !!notebook.NH3?.few && !!notebook.NH3?.excess && !!notebook.KI?.few
  return {
    score: Math.max(0, 100 - lost),
    mistakes: all.sort((a, b) => SL_PENALTY[b] - SL_PENALTY[a]),
    wrongRecords,
    recorded,
    complete,
  }
}

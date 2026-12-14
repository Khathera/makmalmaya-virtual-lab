// Change the app name here and it updates everywhere.
export const APP_NAME = 'MakmalMaya'

export type ExperimentId =
  | 'titration'
  | 'alkali-metals'
  | 'rate-of-reaction'
  | 'free-fall'
  | 'radioactivity'
  | 'microorganisms'

export type Subject = 'chemistry' | 'physics' | 'biology'

/** ready = playable, building = in progress (playable but unfinished), soon = card only */
export type ExperimentStatus = 'ready' | 'building' | 'soon'

/** Why the lab matters when a school has no lab / can't do it safely. */
export type WhyVirtual = 'noLab' | 'dangerous' | 'impossible' | 'slow'

export interface ExperimentCard {
  id: ExperimentId
  status: ExperimentStatus
  subject: Subject
  /** Subject shown on the card, e.g. Kimia / Sains */
  form: number
  why: WhyVirtual
  emoji: string
}

export const SUBJECTS: Subject[] = ['chemistry', 'physics', 'biology']

export const EXPERIMENTS: ExperimentCard[] = [
  { id: 'titration', status: 'ready', subject: 'chemistry', form: 4, why: 'noLab', emoji: '🧪' },
  { id: 'alkali-metals', status: 'building', subject: 'chemistry', form: 4, why: 'dangerous', emoji: '🔥' },
  { id: 'rate-of-reaction', status: 'soon', subject: 'chemistry', form: 5, why: 'noLab', emoji: '⏱️' },
  { id: 'free-fall', status: 'soon', subject: 'physics', form: 4, why: 'noLab', emoji: '🌍' },
  { id: 'radioactivity', status: 'soon', subject: 'physics', form: 5, why: 'impossible', emoji: '☢️' },
  { id: 'microorganisms', status: 'soon', subject: 'biology', form: 5, why: 'slow', emoji: '🦠' },
]

export const isPlayable = (e: ExperimentCard) => e.status !== 'soon'

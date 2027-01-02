// Change the app name here and it updates everywhere.
export const APP_NAME = 'MakmalMaya'

export type ExperimentId =
  | 'titration'
  | 'alkali-metals'
  | 'mystery-salt'
  | 'electrolysis'
  | 'rate-of-reaction'
  | 'neutralisation'
  | 'voltaic-cell'
  | 'pendulum'
  | 'real-depth'
  | 'free-fall'
  | 'radioactivity'
  | 'microorganisms'
  | 'photosynthesis'

export type Subject = 'chemistry' | 'physics' | 'biology'

/** ready = playable, building = in progress (playable but unfinished), soon = card only */
export type ExperimentStatus = 'ready' | 'building' | 'soon'

/** Why the lab matters when a school has no lab / can't do it safely. */
export type WhyVirtual = 'noLab' | 'dangerous' | 'impossible' | 'slow' | 'unreliable'

export interface ExperimentCard {
  id: ExperimentId
  status: ExperimentStatus
  subject: Subject
  /** Subject shown on the card, e.g. Kimia / Sains */
  form: number
  why: WhyVirtual
}

export const SUBJECTS: Subject[] = ['chemistry', 'physics', 'biology']

export const EXPERIMENTS: ExperimentCard[] = [
  { id: 'titration', status: 'ready', subject: 'chemistry', form: 4, why: 'noLab' },
  { id: 'alkali-metals', status: 'ready', subject: 'chemistry', form: 4, why: 'dangerous' },
  { id: 'mystery-salt', status: 'ready', subject: 'chemistry', form: 4, why: 'dangerous' },
  { id: 'electrolysis', status: 'ready', subject: 'chemistry', form: 5, why: 'noLab' },
  { id: 'rate-of-reaction', status: 'ready', subject: 'chemistry', form: 4, why: 'noLab' },
  { id: 'neutralisation', status: 'ready', subject: 'chemistry', form: 5, why: 'noLab' },
  { id: 'voltaic-cell', status: 'ready', subject: 'chemistry', form: 4, why: 'noLab' },
  { id: 'pendulum', status: 'ready', subject: 'physics', form: 4, why: 'noLab' },
  { id: 'real-depth', status: 'ready', subject: 'physics', form: 4, why: 'noLab' },
  { id: 'radioactivity', status: 'ready', subject: 'physics', form: 5, why: 'dangerous' },
  { id: 'free-fall', status: 'soon', subject: 'physics', form: 4, why: 'noLab' },
  { id: 'photosynthesis', status: 'ready', subject: 'biology', form: 5, why: 'unreliable' },
  { id: 'microorganisms', status: 'soon', subject: 'biology', form: 5, why: 'slow' },
]

export const isPlayable = (e: ExperimentCard) => e.status !== 'soon'

// Change the app name here and it updates everywhere.
export const APP_NAME = 'MakmalMaya 3D'

export type ExperimentId = 'titration' | 'free-fall'

export interface ExperimentCard {
  id: ExperimentId
  available: boolean
  subject: 'chemistry' | 'physics'
  form: number
}

export const EXPERIMENTS: ExperimentCard[] = [
  { id: 'titration', available: true, subject: 'chemistry', form: 4 },
  { id: 'free-fall', available: false, subject: 'physics', form: 4 },
]

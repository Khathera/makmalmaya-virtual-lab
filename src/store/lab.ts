import { create } from 'zustand'
import { TITRATION } from '../config/titration'
import { detectMistakes, type MistakeId } from '../sim/errors'
import { FLOW_RATE, phAfter, type Flow } from '../sim/titration'

export type CameraView = 'overview' | 'burette' | 'flask' | 'free'

/** Preparing the flask: empty → alkali pipetted in → indicator added (ready to titrate). */
export type Prep = 'empty' | 'alkali' | 'ready'

export interface CurvePoint {
  v: number
  pH: number
}

interface LabState {
  prep: Prep
  /** 0→1 animation of the alkali being pipetted in */
  alkaliFill: number
  /** 0→1 animation of the indicator colour spreading */
  indicatorFill: number

  /** Volume of acid run out of the burette (cm³) = the true burette reading. */
  reading: number
  flow: Flow
  curve: CurvePoint[]
  swirlAt: number
  addedSinceSwirl: number

  /** Mistakes made in this trial (Real-World Error Engine) */
  mistakes: MistakeId[]
  /** Pop-up alerts waiting to be read */
  alerts: { id: number; type: MistakeId }[]

  view: CameraView
  showLabels: boolean
  /** Bumped by the ＋/－ buttons; the scene zooms by this factor once */
  zoomRequest: { factor: number; id: number }
  /** Bumped by the ▲/▼ buttons; the scene moves the view up/down by dy once */
  panRequest: { dy: number; id: number }

  addAlkali: () => void
  addIndicator: () => void
  setFlow: (f: Flow) => void
  swirl: () => void
  tick: (dt: number) => void
  resetTrial: () => void
  dismissAlert: (id: number) => void
  setView: (v: CameraView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dy: number) => void
}

let alertSeq = 0

const startCurve = (): CurvePoint[] => [{ v: 0, pH: phAfter(0) }]

export const useLab = create<LabState>((set, get) => ({
  prep: 'empty',
  alkaliFill: 0,
  indicatorFill: 0,

  reading: 0,
  flow: 'closed',
  curve: startCurve(),
  swirlAt: 0,
  addedSinceSwirl: 0,

  mistakes: [],
  alerts: [],

  view: 'overview',
  showLabels: true,
  zoomRequest: { factor: 1, id: 0 },
  panRequest: { dy: 0, id: 0 },

  addAlkali: () => {
    if (get().prep === 'empty') set({ prep: 'alkali', alkaliFill: 0.0001 })
  },
  addIndicator: () => {
    const s = get()
    if (s.prep === 'alkali' && s.alkaliFill >= 1) set({ prep: 'ready', indicatorFill: 0.0001 })
  },

  setFlow: (flow) => {
    if (get().prep !== 'ready') return
    set({ flow })
  },

  swirl: () => set({ swirlAt: performance.now(), addedSinceSwirl: 0 }),

  tick: (dt) => {
    const s = get()
    // preparation animations
    if (s.alkaliFill > 0 && s.alkaliFill < 1) set({ alkaliFill: Math.min(1, s.alkaliFill + dt / 1.4) })
    if (s.indicatorFill > 0 && s.indicatorFill < 1) set({ indicatorFill: Math.min(1, s.indicatorFill + dt / 1.0) })

    if (s.flow === 'closed') return
    const cap = TITRATION.buretteCapacity
    const added = Math.min(FLOW_RATE[s.flow] * dt, cap - s.reading)
    if (added <= 0) {
      set({ flow: 'closed' })
      return
    }
    const next = s.reading + added
    const addedSinceSwirl = s.addedSinceSwirl + added
    const last = s.curve[s.curve.length - 1]
    const curve = next - last.v >= 0.05 ? [...s.curve, { v: next, pH: phAfter(next) }] : s.curve

    // Real-World Error Engine
    const found = detectMistakes({
      prevReading: s.reading,
      reading: next,
      flow: s.flow,
      addedSinceSwirl,
      already: new Set(s.mistakes),
    })
    const extra = found.length
      ? {
          mistakes: [...s.mistakes, ...found],
          alerts: [...s.alerts, ...found.map((type) => ({ id: ++alertSeq, type }))],
        }
      : {}
    set({ reading: next, curve, addedSinceSwirl, ...extra })
  },

  // A new trial uses a fresh, empty flask (and the burette is refilled to 0.00)
  resetTrial: () =>
    set({
      prep: 'empty',
      alkaliFill: 0,
      indicatorFill: 0,
      reading: 0,
      flow: 'closed',
      curve: startCurve(),
      addedSinceSwirl: 0,
      swirlAt: 0,
      mistakes: [],
      alerts: [],
    }),

  dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),

  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  zoom: (factor) => set((s) => ({ zoomRequest: { factor, id: s.zoomRequest.id + 1 } })),
  pan: (dy) => set((s) => ({ panRequest: { dy, id: s.panRequest.id + 1 } })),
}))

/** Total liquid in the flask (cm³). */
export function flaskVolume(s: { alkaliFill: number; reading: number }) {
  return TITRATION.alkali.volume * s.alkaliFill + s.reading
}

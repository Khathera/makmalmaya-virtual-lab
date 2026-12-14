import { create } from 'zustand'
import { TITRATION } from '../config/titration'
import { FLOW_RATE, phAfter, type Flow } from '../sim/titration'

export type CameraView = 'overview' | 'burette' | 'flask' | 'free'

export interface CurvePoint {
  v: number
  pH: number
}

interface LabState {
  /** Volume of acid run out of the burette (cm³) = the true burette reading. */
  reading: number
  flow: Flow
  /** pH vs volume points for the live graph */
  curve: CurvePoint[]
  /** Time (performance.now) of the last swirl, for the wobble animation */
  swirlAt: number
  /** Volume added since the flask was last swirled */
  addedSinceSwirl: number

  view: CameraView
  showLabels: boolean

  setFlow: (f: Flow) => void
  swirl: () => void
  tick: (dt: number) => void
  resetTrial: () => void
  setView: (v: CameraView) => void
  toggleLabels: () => void
}

const startCurve = (): CurvePoint[] => [{ v: 0, pH: phAfter(0) }]

export const useLab = create<LabState>((set, get) => ({
  reading: 0,
  flow: 'closed',
  curve: startCurve(),
  swirlAt: 0,
  addedSinceSwirl: 0,

  view: 'overview',
  showLabels: true,

  setFlow: (flow) => set({ flow }),

  swirl: () => set({ swirlAt: performance.now(), addedSinceSwirl: 0 }),

  tick: (dt) => {
    const { flow, reading, curve, addedSinceSwirl } = get()
    if (flow === 'closed') return
    const cap = TITRATION.buretteCapacity
    const added = Math.min(FLOW_RATE[flow] * dt, cap - reading)
    if (added <= 0) {
      set({ flow: 'closed' })
      return
    }
    const next = reading + added
    const last = curve[curve.length - 1]
    // record a graph point every 0.05 cm³ (finer near the end point is automatic at slow flow)
    const newCurve = next - last.v >= 0.05 ? [...curve, { v: next, pH: phAfter(next) }] : curve
    set({ reading: next, curve: newCurve, addedSinceSwirl: addedSinceSwirl + added })
  },

  resetTrial: () =>
    set({ reading: 0, flow: 'closed', curve: startCurve(), addedSinceSwirl: 0, swirlAt: 0 }),

  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
}))

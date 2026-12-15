import { create } from 'zustand'
import { makeSample, SAMPLE, TITRATION } from '../config/titration'
import { stoppedEarly } from '../sim/diagnosis'
import { detectMistakes, type MistakeId } from '../sim/errors'
import type { EyePosition } from '../sim/reading'
import { FLOW_RATE, flaskAlkali, phAfter, type Flow } from '../sim/titration'

export type CameraView = 'overview' | 'burette' | 'flask' | 'bench' | 'free'

/** Hands-on: what the student is holding. */
export type TitHeld = 'pipette' | 'dropper' | null

/** The pipette is "on the line" when it holds 25.00 cm³ within this much (cm³). */
export const PIPETTE_TOLERANCE = 0.06
/** Most the pipette (bulb + stem) can hold. */
export const PIPETTE_MAX = 28

/** Preparing the flask: empty → alkali pipetted in → indicator added (ready to titrate). */
export type Prep = 'empty' | 'alkali' | 'ready'

export interface RecordedReading {
  value: number
  trueValue: number
  eye: EyePosition
}

export interface TrialResult {
  /** 0 = rough trial, then 1, 2, 3… */
  n: number
  initial: RecordedReading
  final: RecordedReading
  /** Volume used, from the recorded readings (what the student wrote down) */
  volume: number
  /** Volume actually added */
  trueVolume: number
  mistakes: MistakeId[]
  /** NaOH actually pipetted into the flask for this trial (cm³) */
  alkaliVolume: number
}

export type AlertType = MistakeId | 'parallaxAbove' | 'parallaxBelow' | 'tooFar'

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
  /** NaOH in the pipette (cm³); 0 = empty */
  pipetteVol: number
  /** pressing: drawing NaOH up into the pipette, or letting it out back into the beaker */
  pipetteAction: 'draw' | 'out' | null
  /** NaOH pipetted into the flask in this trial (cm³) */
  alkaliVolume: number
  /** where the student's eye is in the burette close-up */
  eye: EyePosition

  /** Volume of acid run out of the burette (cm³) = the true burette reading. */
  reading: number
  flow: Flow
  curve: CurvePoint[]
  swirlAt: number
  addedSinceSwirl: number

  /** Mistakes made in this trial (Real-World Error Engine) */
  mistakes: MistakeId[]
  /** Pop-up alerts waiting to be read */
  alerts: { id: number; type: AlertType; detail?: string }[]

  /** Trial number of the current trial (0 = rough) */
  trialNo: number
  initial: RecordedReading | null
  final: RecordedReading | null
  results: TrialResult[]
  /** Teacher/demo option: show the true burette reading */
  showTrue: boolean

  view: CameraView
  showLabels: boolean
  /** Bumped by the ＋/－ buttons; the scene zooms by this factor once */
  zoomRequest: { factor: number; id: number }
  /** Bumped by the ▲/▼ buttons; the scene moves the view up/down by dy once */
  panRequest: { dy: number; id: number }

  /** hands-on */
  held: TitHeld
  /** a short hint shown for a few seconds (e.g. "Record the initial reading first") */
  notice: { key: string; at: number } | null
  panelOpen: boolean
  panelTab: 'guide' | 'results'
  /** the student opened the hidden answer (shown in the report for the teacher) */
  answerViewed: boolean
  /** when this lab session started (for the report) */
  startedAt: number
  viewAnswer: () => void
  hold: (h: TitHeld) => void
  setPipetteAction: (a: 'draw' | 'out' | null) => void
  /** one drop out of the pipette (−0.05 cm³) */
  pipetteDrop: () => void
  setEye: (e: EyePosition) => void
  notify: (key: string) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void

  addAlkali: () => void
  addIndicator: () => void
  setFlow: (f: Flow) => void
  swirl: () => void
  tick: (dt: number) => void
  resetTrial: () => void
  /** start the whole lab again with a new unknown sample */
  resetAll: () => void
  dismissAlert: (id: number) => void
  pushAlert: (type: AlertType, detail?: string) => void
  recordReading: (rec: RecordedReading) => void
  toggleShowTrue: () => void
  setView: (v: CameraView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dy: number) => void
}

let alertSeq = 0

function resetFlaskAlkali() {
  flaskAlkali.volume = TITRATION.alkali.volume
  return TITRATION.alkali.volume
}

const startCurve = (): CurvePoint[] => [{ v: 0, pH: phAfter(0) }]

export const useLab = create<LabState>((set, get) => ({
  prep: 'empty',
  alkaliFill: 0,
  indicatorFill: 0,
  pipetteVol: 0,
  pipetteAction: null,
  alkaliVolume: TITRATION.alkali.volume,
  eye: 'above',

  reading: 0,
  flow: 'closed',
  curve: startCurve(),
  swirlAt: 0,
  addedSinceSwirl: 0,

  mistakes: [],
  alerts: [],

  trialNo: 0,
  initial: null,
  final: null,
  results: [],
  showTrue: false,

  view: 'bench',
  showLabels: false,
  zoomRequest: { factor: 1, id: 0 },
  panRequest: { dy: 0, id: 0 },

  held: null,
  notice: null,
  panelOpen: false,
  panelTab: 'guide',
  answerViewed: false,
  startedAt: Date.now(),
  viewAnswer: () => set({ answerViewed: true }),
  // putting the pipette down pours what is in it back into the beaker
  hold: (h) => set(h === 'pipette' ? { held: h } : { held: h, pipetteVol: 0, pipetteAction: null }),
  setPipetteAction: (a) => {
    if (a && get().held !== 'pipette') return
    set({ pipetteAction: a })
  },
  pipetteDrop: () => {
    const s = get()
    if (s.held === 'pipette' && s.pipetteVol > 0) set({ pipetteVol: Math.max(0, Math.round((s.pipetteVol - 0.05) * 100) / 100) })
  },
  setEye: (eye) => set({ eye }),
  notify: (key) => set({ notice: { key, at: Date.now() } }),
  togglePanel: (open, tab) =>
    set((s) => ({
      panelOpen: open ?? (tab && tab !== s.panelTab ? true : !s.panelOpen),
      panelTab: tab ?? s.panelTab,
    })),

  // Let the pipette run into the flask. Whatever is in it goes in, so it must be exactly 25.00 cm³.
  addAlkali: () => {
    const s = get()
    if (s.prep !== 'empty' || s.held !== 'pipette' || s.pipetteVol <= 0) return
    const vol = Math.round(s.pipetteVol * 100) / 100
    flaskAlkali.volume = vol
    const off = Math.abs(vol - TITRATION.alkali.volume) > PIPETTE_TOLERANCE
    set({
      prep: 'alkali',
      alkaliFill: 0.0001,
      alkaliVolume: vol,
      pipetteVol: 0,
      pipetteAction: null,
      held: null,
      curve: startCurve(),
      ...(off && !s.mistakes.includes('pipetteVolume')
        ? {
            mistakes: [...s.mistakes, 'pipetteVolume' as MistakeId],
            alerts: [...s.alerts, { id: ++alertSeq, type: 'pipetteVolume' as AlertType, detail: vol.toFixed(2) }],
          }
        : {}),
    })
  },
  addIndicator: () => {
    const s = get()
    // ready to titrate: show the tap and the flask (the close-up shows the burette level)
    if (s.prep === 'alkali' && s.alkaliFill >= 1) set({ prep: 'ready', indicatorFill: 0.0001, view: 'flask' })
  },

  setFlow: (flow) => {
    const s = get()
    // Real procedure: prepare the flask and record the initial reading before titrating
    if (s.prep !== 'ready' || !s.initial || s.final) return
    set({ flow })
  },

  swirl: () => set({ swirlAt: performance.now(), addedSinceSwirl: 0 }),

  tick: (dt) => {
    const s = get()
    // drawing NaOH up into the pipette (fast at first, slowly near the line) or letting it out
    if (s.pipetteAction && s.held === 'pipette') {
      const v = s.pipetteVol
      const next =
        s.pipetteAction === 'draw'
          ? Math.min(PIPETTE_MAX, v + dt * (v < 22 ? 7 : 0.9))
          : Math.max(0, v - dt * 0.3)
      if (next !== v) set({ pipetteVol: next })
    }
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
          alerts: [...s.alerts, ...found.map((type) => ({ id: ++alertSeq, type: type as AlertType }))],
        }
      : {}
    set({ reading: next, curve, addedSinceSwirl, ...extra })
  },

  // A new trial uses a fresh, empty flask (and the burette is refilled to 0.00)
  resetTrial: () =>
    set((s) => ({
      trialNo: s.final ? s.trialNo + 1 : s.trialNo,
      initial: null,
      final: null,
      prep: 'empty',
      alkaliFill: 0,
      indicatorFill: 0,
      pipetteVol: 0,
      pipetteAction: null,
      alkaliVolume: resetFlaskAlkali(),
      reading: 0,
      flow: 'closed',
      curve: startCurve(),
      addedSinceSwirl: 0,
      swirlAt: 0,
      mistakes: [],
      alerts: [],
      held: null,
    })),

  resetAll: () => {
    Object.assign(SAMPLE, makeSample())
    set({
      prep: 'empty',
      alkaliFill: 0,
      indicatorFill: 0,
      pipetteVol: 0,
      pipetteAction: null,
      alkaliVolume: resetFlaskAlkali(),
      reading: 0,
      flow: 'closed',
      curve: startCurve(),
      swirlAt: 0,
      addedSinceSwirl: 0,
      mistakes: [],
      alerts: [],
      trialNo: 0,
      initial: null,
      final: null,
      results: [],
      showTrue: false,
      view: 'bench',
      held: null,
      notice: null,
      answerViewed: false,
      startedAt: Date.now(),
    })
  },

  dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
  pushAlert: (type, detail) => set((s) => ({ alerts: [...s.alerts, { id: ++alertSeq, type, detail }] })),

  recordReading: (rec) => {
    const s = get()
    const parallax = rec.eye !== 'level'
    const mistakes = parallax && !s.mistakes.includes('parallax') ? [...s.mistakes, 'parallax' as MistakeId] : s.mistakes
    const alerts = parallax
      ? [
          ...s.alerts,
          {
            id: ++alertSeq,
            type: (rec.eye === 'above' ? 'parallaxAbove' : 'parallaxBelow') as AlertType,
            detail: `${rec.value.toFixed(2)}|${rec.trueValue.toFixed(2)}`,
          },
        ]
      : s.alerts

    if (!s.initial) {
      set({ initial: rec, mistakes, alerts })
      return
    }
    if (s.final || s.flow !== 'closed' || s.reading <= 0) return
    let finalMistakes = mistakes
    let finalAlerts = alerts
    if (stoppedEarly(s.reading) && !finalMistakes.includes('stoppedEarly')) {
      finalMistakes = [...finalMistakes, 'stoppedEarly']
      finalAlerts = [...finalAlerts, { id: ++alertSeq, type: 'stoppedEarly' as AlertType }]
    }
    const result: TrialResult = {
      n: s.trialNo,
      initial: s.initial,
      final: rec,
      volume: Math.round((rec.value - s.initial.value) * 100) / 100,
      trueVolume: s.reading,
      mistakes: finalMistakes,
      alkaliVolume: s.alkaliVolume,
    }
    set({ final: rec, mistakes: finalMistakes, alerts: finalAlerts, results: [...s.results, result] })
  },

  toggleShowTrue: () => set((s) => ({ showTrue: !s.showTrue })),

  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  zoom: (factor) => set((s) => ({ zoomRequest: { factor, id: s.zoomRequest.id + 1 } })),
  pan: (dy) => set((s) => ({ panRequest: { dy, id: s.panRequest.id + 1 } })),
}))

/** Total liquid in the flask (cm³). */
export function flaskVolume(s: { alkaliFill: number; reading: number; alkaliVolume: number }) {
  return s.alkaliVolume * s.alkaliFill + s.reading
}

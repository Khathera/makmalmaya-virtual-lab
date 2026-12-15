import { create } from 'zustand'
import {
  EXCESS_DROPS,
  FEW_DROPS,
  MAX_DROPS,
  MAX_SAMPLE_CM3,
  makeSample,
  type ExcessObs,
  type FewObs,
  type Ion,
  type Notebook,
  type Reagent,
  type TubeContents,
} from '../sim/salt'

export type SaltView = 'overview' | 'tubes' | 'bottles' | 'free'
/** What is in the student's hand: a dropper from one of the bottles. */
export type SaltHeld = 'sample' | Reagent | null

/**
 * Mistakes the Error Engine catches in this lab.
 *  slNoGoggles   – no goggles when adding reagents
 *  slTooMuch     – more than about 3 cm³ of sample in a tube
 *  slMixed       – two different reagents in the same test tube (contaminated test)
 *  slTooFast     – squirted many drops at once instead of drop by drop
 *  slNoShake     – added excess without shaking the test tube
 *  slWrongRecord – wrote down an observation that doesn't match what happened
 *  slWrongAnswer – named the wrong ion
 */
export type SlMistake = 'slNoGoggles' | 'slTooMuch' | 'slMixed' | 'slTooFast' | 'slNoShake' | 'slWrongRecord' | 'slWrongAnswer'
export type SlAlertType = SlMistake | 'slSolved' | 'slNoSample' | 'slShakeFirst' | 'slFull' | 'slKiEnough'

export interface SlAlert {
  id: number
  type: SlAlertType
  good?: boolean
}

export const TUBE_COUNT = 4

const emptyTube = (): TubeContents => ({ sampleCm3: 0, drops: { NaOH: 0, NH3: 0, KI: 0 }, shaken: false })

interface SaltState {
  sample: { ion: Ion; code: string }
  startedAt: number
  view: SaltView
  showLabels: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  goggles: boolean
  gogglesPutOnAt: number
  held: SaltHeld
  tubes: TubeContents[]
  /** last drop: which tube and when (for the drop animation) */
  lastDrop: { tube: number; at: number; what: SaltHeld } | null
  shakeAt: number[]
  notebook: Notebook
  mistakes: SlMistake[]
  alerts: SlAlert[]
  hurtAt: number
  /** answers the student submitted, in order */
  answers: Ion[]
  solved: boolean
  rinses: number

  setView: (v: SaltView) => void
  toggleLabels: () => void
  zoom: (f: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  toggleGoggles: () => void
  hold: (h: SaltHeld) => void
  /** one squeeze of the dropper into a tube; `burst` = several drops squirted at once */
  addToTube: (i: number, burst?: number) => void
  shake: (i: number) => void
  rinse: () => void
  record: (r: Reagent, part: 'few' | 'excess', v: FewObs | ExcessObs | undefined) => void
  submit: (ion: Ion) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

let seq = 0
const mk = (type: SlAlertType, good?: boolean): SlAlert => ({ id: ++seq, type, good })

const freshRun = () => ({
  sample: makeSample(),
  startedAt: Date.now(),
  goggles: false,
  gogglesPutOnAt: 0,
  held: null as SaltHeld,
  tubes: Array.from({ length: TUBE_COUNT }, emptyTube),
  lastDrop: null as SaltState['lastDrop'],
  shakeAt: Array.from({ length: TUBE_COUNT }, () => 0),
  notebook: {} as Notebook,
  mistakes: [] as SlMistake[],
  alerts: [] as SlAlert[],
  hurtAt: 0,
  answers: [] as Ion[],
  solved: false,
  rinses: 0,
})

export const useSalt = create<SaltState>((set, get) => {
  const addMistake = (m: SlMistake, alert = true) => {
    const s = get()
    set({
      mistakes: s.mistakes.includes(m) ? s.mistakes : [...s.mistakes, m],
      alerts: alert ? [...s.alerts, mk(m)] : s.alerts,
    })
  }
  return {
    ...freshRun(),
    view: 'overview',
    showLabels: false,
    zoomRequest: { factor: 1, id: 0 },
    panRequest: { dx: 0, id: 0 },
    panelOpen: false,
    panelTab: 'guide',

    setView: (view) => set({ view }),
    toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
    zoom: (factor) => set((s) => ({ zoomRequest: { factor, id: s.zoomRequest.id + 1 } })),
    pan: (dx) => set((s) => ({ panRequest: { dx, id: s.panRequest.id + 1 } })),
    togglePanel: (open, tab) =>
      set((s) => ({ panelOpen: open ?? (tab && tab !== s.panelTab ? true : !s.panelOpen), panelTab: tab ?? s.panelTab })),
    toggleGoggles: () => set((s) => (s.goggles ? { goggles: false } : { goggles: true, gogglesPutOnAt: Date.now() })),
    hold: (h) => set((s) => ({ held: s.held === h ? null : h })),

    addToTube: (i, burst = 1) => {
      const s = get()
      const h = s.held
      if (!h) return
      const tube = s.tubes[i]
      const tubes = s.tubes.map((t) => ({ ...t, drops: { ...t.drops } }))
      const t = tubes[i]
      if (h === 'sample') {
        t.sampleCm3 = Math.min(8, t.sampleCm3 + 1)
        set({ tubes, lastDrop: { tube: i, at: Date.now(), what: h } })
        if (t.sampleCm3 > MAX_SAMPLE_CM3 && tube.sampleCm3 <= MAX_SAMPLE_CM3) addMistake('slTooMuch')
        return
      }
      if (t.sampleCm3 <= 0) {
        set({ alerts: [...s.alerts, mk('slNoSample')] })
        return
      }
      const other = (Object.keys(t.drops) as Reagent[]).some((r) => r !== h && t.drops[r] > 0)
      const before = t.drops[h]
      const info = (type: SlAlertType) => {
        // a hint, shown once until it is dismissed
        if (!s.alerts.some((a) => a.type === type)) set({ alerts: [...s.alerts, mk(type)] })
      }
      // KI: a few drops are all that is needed
      if (h === 'KI' && before >= FEW_DROPS) return info('slKiEnough')
      // after a few drops: stop, shake and look before adding more
      if (before === FEW_DROPS && !t.shaken) return info('slShakeFirst')
      if (before >= MAX_DROPS) return info('slFull')
      t.drops[h] = before < FEW_DROPS ? Math.min(FEW_DROPS, before + burst) : Math.min(MAX_DROPS, before + burst)
      // a new drop means the tube needs shaking again
      t.shaken = false
      set({ tubes, lastDrop: { tube: i, at: Date.now(), what: h } })
      if (!get().goggles) {
        if (!get().mistakes.includes('slNoGoggles')) addMistake('slNoGoggles')
        // ammonia and alkali can spit: no goggles → hurt flash now and then
        if (burst > 1) set({ hurtAt: Date.now() })
      }
      if (other && !get().mistakes.includes('slMixed')) addMistake('slMixed')
      if (burst > 3 && !get().mistakes.includes('slTooFast')) addMistake('slTooFast')
      // reached "excess" without shaking since the first drops
      if (before < EXCESS_DROPS && t.drops[h] >= EXCESS_DROPS && !tube.shaken && !get().mistakes.includes('slNoShake')) {
        // only a mistake if the tube was never shaken during this test
        const everShaken = get().shakeAt[i] > 0
        if (!everShaken) addMistake('slNoShake')
      }
    },

    shake: (i) =>
      set((s) => ({
        tubes: s.tubes.map((t, j) => (j === i ? { ...t, shaken: true } : t)),
        shakeAt: s.shakeAt.map((v, j) => (j === i ? Date.now() : v)),
      })),

    rinse: () =>
      set((s) => ({
        tubes: Array.from({ length: TUBE_COUNT }, emptyTube),
        shakeAt: Array.from({ length: TUBE_COUNT }, () => 0),
        rinses: s.rinses + 1,
        held: null,
      })),

    record: (r, part, v) =>
      set((s) => ({ notebook: { ...s.notebook, [r]: { ...(s.notebook[r] ?? {}), [part]: v } } })),

    submit: (ion) => {
      const s = get()
      if (s.solved) return
      const ok = ion === s.sample.ion
      set({ answers: [...s.answers, ion], solved: ok })
      if (ok) set({ alerts: [...get().alerts, mk('slSolved', true)] })
      else addMistake('slWrongAnswer')
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

/** Total liquid in a tube (cm³): sample + 0.05 cm³ per drop. */
export function tubeVolume(t: TubeContents) {
  return t.sampleCm3 + 0.05 * (t.drops.NaOH + t.drops.NH3 + t.drops.KI)
}

import { create } from 'zustand'
import { brush, chime, click, setMuted } from '../sim/sound'
import {
  AMP_MAX_OK,
  fitG,
  G,
  lengthOf,
  MIN_SWINGS,
  rulerReading,
  STRING_MAX,
  STRING_MIN,
  STRING_STEP,
  TIMING_TOLERANCE,
  truePeriod,
  type Amp,
  type Eye,
  type MeasurePoint,
  type MissionId,
  type Planet,
} from '../sim/pendulum'

export type PdView = 'overview' | 'close' | 'free'
export type BobState = 'rest' | 'pulled' | 'swinging'

/**
 * Mistakes the Error Engine catches in this lab.
 *  pdAmplitude – released from more than 10°: the period formula no longer holds
 *  pdFewSwings – timed fewer than 10 swings: reaction time spoils the period
 *  pdLength    – measured to the top or bottom of the bob, not its centre
 *  pdParallax  – eye not level with the ruler mark
 *  pdTiming    – the stopwatch reading is far from the real time (started or stopped at the wrong moment)
 */
export type PdMistake = 'pdAmplitude' | 'pdFewSwings' | 'pdLength' | 'pdParallax' | 'pdTiming'
export type PdAlertType = PdMistake | `pdM.${MissionId}`

export interface PdAlert {
  id: number
  type: PdAlertType
  good?: boolean
}

export interface PdRun {
  id: number
  planet: Planet
  /** length the student measured (cm) */
  l: number
  /** swings timed and the stopwatch reading (s) */
  n: number
  t: number
  T: number
  T2: number
  amp: number
  /** the light gate's period, if it was on */
  gateT: number | null
  issues: PdMistake[]
}

export interface Measured {
  stringCm: number
  point: MeasurePoint
  eye: Eye
  reading: number
}

/** The swinging itself: changed every frame by the 3D scene, not stored in React state. */
export const phys = {
  theta: 0,
  omega: 0,
  /** lab time (s) */
  t: 0,
  /** stopwatch reference: the bob's angle and direction when it was started */
  /** swing phase since the stopwatch started (radians, one turn = one swing) */
  phase: 0,
  prevPhase: 0,
  count: 0,
  /** light gate: time of the last pass through the middle going right, and the last period */
  lastPass: -1,
  gatePeriod: 0,
}

let seq = 0
let runSeq = 0
const mk = (type: PdAlertType, good?: boolean): PdAlert => ({ id: ++seq, type, good })

const freshRun = () => ({
  startedAt: Date.now(),
  planet: 'earth' as Planet,
  stringCm: 50,
  amp: 10 as Amp,
  bob: 'rest' as BobState,
  /** the angle it was really let go from */
  releasedAmp: 0,
  measured: null as Measured | null,
  measureOpen: false,
  watch: { running: false, start: 0, value: 0, n: 0 },
  /** swings counted since the stopwatch started (updated once per swing) */
  count: 0,
  gate: false,
  gatePeriod: 0,
  speed: 1,
  runs: [] as PdRun[],
  missions: { five: false, g: false, planet: false, gate: false } as Record<MissionId, boolean>,
  mistakes: [] as PdMistake[],
  alerts: [] as PdAlert[],
  notice: null as { key: string; at: number; value?: string } | null,
})

type Fresh = ReturnType<typeof freshRun>

interface PdState extends Fresh {
  view: PdView
  showLabels: boolean
  soundOn: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: PdView) => void
  toggleLabels: () => void
  toggleSound: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  setPlanet: (p: Planet) => void
  changeLength: (dir: 1 | -1) => void
  setAmp: (a: Amp) => void
  setSpeed: (s: number) => void
  clickBob: () => void
  clickWatch: () => void
  toggleGate: () => void
  openMeasure: (open: boolean) => void
  measure: (point: MeasurePoint, eye: Eye) => void
  record: () => void
  /** called by the scene once per full swing */
  onSwing: (count: number) => void
  onGate: (period: number) => void
  /** test helper: pretend the stopwatch was used for n swings with a timing error (s) */
  testTime: (n: number, err?: number) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

export const goodRun = (r: PdRun) => r.issues.length === 0

/** g from the student's own good runs on a planet (needs 3 or more lengths). */
export function gFrom(runs: PdRun[], planet: Planet) {
  const good = runs.filter((r) => r.planet === planet && goodRun(r))
  const lengths = new Set(good.map((r) => r.l))
  if (lengths.size < 3) return null
  return fitG(good.map((r) => ({ l: r.l / 100, T2: r.T2 })))
}

export const usePendulum = create<PdState>((set, get) => {
  const notify = (key: string, value?: string) => set({ notice: { key, at: Date.now(), value } })
  const addMistake = (m: PdMistake) => {
    const s = get()
    if (s.mistakes.includes(m)) return
    set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const completeMission = (m: MissionId) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, alerts: [...s.alerts, mk(`pdM.${m}`, true)] })
    chime(true)
  }
  /** stop the bob and the stopwatch (changing the set-up) */
  const stopAll = () => {
    phys.theta = 0
    phys.omega = 0
    phys.lastPass = -1
    set({ bob: 'rest', watch: { running: false, start: 0, value: 0, n: 0 }, count: 0, gatePeriod: 0 })
  }

  return {
    ...freshRun(),
    view: 'overview',
    showLabels: false,
    soundOn: true,
    zoomRequest: { factor: 1, id: 0 },
    panRequest: { dx: 0, id: 0 },
    panelOpen: false,
    panelTab: 'guide',

    setView: (view) => set({ view }),
    toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
    toggleSound: () =>
      set((s) => {
        setMuted(s.soundOn)
        return { soundOn: !s.soundOn }
      }),
    zoom: (factor) => set((s) => ({ zoomRequest: { factor, id: s.zoomRequest.id + 1 } })),
    pan: (dx) => set((s) => ({ panRequest: { dx, id: s.panRequest.id + 1 } })),
    togglePanel: (open, tab) =>
      set((s) => ({ panelOpen: open ?? (tab && tab !== s.panelTab ? true : !s.panelOpen), panelTab: tab ?? s.panelTab })),

    setPlanet: (planet) => {
      if (get().planet === planet) return
      stopAll()
      set({ planet })
      brush('soak')
      notify(`travel.${planet}`)
    },

    changeLength: (dir) => {
      const s = get()
      const next = Math.min(STRING_MAX, Math.max(STRING_MIN, s.stringCm + dir * STRING_STEP))
      if (next === s.stringCm) return notify(dir > 0 ? 'longest' : 'shortest')
      stopAll()
      set({ stringCm: next, measured: null })
      click(0.5)
      notify('lengthChanged')
    },

    setAmp: (amp) => {
      const s = get()
      set({ amp })
      if (s.bob === 'pulled') phys.theta = (amp * Math.PI) / 180
    },

    setSpeed: (speed) => set({ speed }),

    clickBob: () => {
      const s = get()
      if (s.bob === 'rest') {
        phys.theta = (s.amp * Math.PI) / 180
        phys.omega = 0
        set({ bob: 'pulled' })
        return notify('pulled', String(s.amp))
      }
      if (s.bob === 'pulled') {
        phys.omega = 0
        phys.lastPass = -1
        set({ bob: 'swinging', releasedAmp: s.amp })
        return notify(s.amp > AMP_MAX_OK ? 'releasedBig' : 'released')
      }
      // catch the bob
      stopAll()
      notify('caught')
    },

    clickWatch: () => {
      const s = get()
      if (s.watch.running) {
        const value = Math.round((phys.t - s.watch.start) * 100) / 100
        set({ watch: { running: false, start: s.watch.start, value, n: phys.count } })
        click(1)
        return notify('stopped', `${phys.count}`)
      }
      if (s.bob !== 'swinging') return notify('releaseFirst')
      const w0 = Math.sqrt(G[s.planet] / lengthOf(s.stringCm))
      phys.prevPhase = Math.atan2(-phys.omega / w0, phys.theta)
      phys.phase = 0
      phys.count = 0
      set({ watch: { running: true, start: phys.t, value: 0, n: 0 }, count: 0 })
      click(1)
      notify('started')
    },

    toggleGate: () => {
      const s = get()
      set({ gate: !s.gate, gatePeriod: 0 })
      phys.lastPass = -1
      click(0.7)
      notify(s.gate ? 'gateOff' : 'gateOn')
    },

    openMeasure: (measureOpen) => set({ measureOpen }),

    measure: (point, eye) => {
      const s = get()
      const reading = rulerReading(s.stringCm, point, eye)
      set({ measured: { stringCm: s.stringCm, point, eye, reading }, measureOpen: false })
      click(0.4)
      notify('measured', reading.toFixed(1))
    },

    record: () => {
      const s = get()
      if (!s.measured || s.measured.stringCm !== s.stringCm) return notify('measureFirst')
      if (s.watch.running) return notify('stopFirst')
      if (s.watch.value <= 0 || s.watch.n <= 0) return notify('timeFirst')
      const { n, value: t } = s.watch
      const T = Math.round((t / n) * 1000) / 1000
      const issues: PdMistake[] = []
      const flag = (m: PdMistake) => {
        if (!issues.includes(m)) issues.push(m)
        addMistake(m)
      }
      if (s.releasedAmp > AMP_MAX_OK) flag('pdAmplitude')
      if (n < MIN_SWINGS) flag('pdFewSwings')
      if (s.measured.point !== 'centre') flag('pdLength')
      if (s.measured.eye !== 'level') flag('pdParallax')
      const real = truePeriod(lengthOf(s.stringCm), G[s.planet], s.releasedAmp)
      if (Math.abs(T - real) / real > TIMING_TOLERANCE) flag('pdTiming')
      const r: PdRun = {
        id: ++runSeq,
        planet: s.planet,
        l: s.measured.reading,
        n,
        t,
        T,
        T2: Math.round(T * T * 1000) / 1000,
        amp: s.releasedAmp,
        gateT: s.gate && s.gatePeriod > 0 ? Math.round(s.gatePeriod * 1000) / 1000 : null,
        issues,
      }
      const runs = [...s.runs, r]
      set({ runs, watch: { running: false, start: 0, value: 0, n: 0 } })
      click(0.4)
      notify('recorded', T.toFixed(2))
      // missions
      const earth = runs.filter((x) => x.planet === 'earth' && goodRun(x))
      if (new Set(earth.map((x) => x.l)).size >= 5) {
        completeMission('five')
        const fit = gFrom(runs, 'earth')
        if (fit && Math.abs(fit.g - G.earth) / G.earth <= 0.05) completeMission('g')
      }
      for (const p of ['moon', 'mars', 'jupiter'] as Planet[]) if (gFrom(runs, p)) completeMission('planet')
      if (r.gateT != null && goodRun(r)) completeMission('gate')
    },

    onSwing: (count) => set({ count }),
    onGate: (gatePeriod) => set({ gatePeriod }),

    testTime: (n, err = 0) => {
      const s = get()
      const real = truePeriod(lengthOf(s.stringCm), G[s.planet], s.releasedAmp || s.amp)
      if (s.bob !== 'swinging') set({ releasedAmp: s.amp, bob: 'swinging' })
      set({ watch: { running: false, start: 0, value: Math.round((n * real + err) * 100) / 100, n }, gatePeriod: s.gate ? real : 0 })
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => {
      phys.theta = 0
      phys.omega = 0
      phys.count = 0
      set({ ...freshRun(), view: 'overview' })
    },
  }
})

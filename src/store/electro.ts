import { create } from 'zustand'
import {
  ELECTRODES,
  gasOf,
  MATERIAL,
  productAt,
  testResult,
  type ElectrodeId,
  type Gas,
  type MissionId,
  type PlateQuality,
  type Product,
  type Side,
  type Solution,
  type Tester,
  type TestResult,
} from '../sim/electro'

export type ElView = 'overview' | 'cell' | 'supply' | 'free'
/** What is in the student's hand. */
export type ElHeld = ElectrodeId | 'tube' | Tester | 'sandpaper' | null

/**
 * Mistakes the Error Engine catches in this lab.
 *  elNoGoggles    – handling acid / switching on without goggles
 *  elLiveChange   – changing the set-up while the power is on
 *  elKeyAnode     – the key connected to the positive terminal: it dissolves instead of being plated
 *  elNotCleaned   – plating a key that wasn't cleaned with sandpaper: patchy coat
 *  elHighCurrent  – plating with a high current: dark, powdery coat that rubs off
 *  elWrongRecord  – a notebook record that doesn't match what happened (report only)
 */
export type ElMistake = 'elNoGoggles' | 'elLiveChange' | 'elKeyAnode' | 'elNotCleaned' | 'elHighCurrent' | 'elWrongRecord'
export type ElAlertType = ElMistake | `elM.${MissionId}`

export interface ElAlert {
  id: number
  type: ElAlertType
  good?: boolean
}

export interface GasTube {
  fill: number
  gas: Gas | null
}

export interface ElTest {
  side: Side
  tester: Tester
  gas: Gas
  result: TestResult
}

export interface ElRun {
  id: number
  solution: Solution
  anode: ElectrodeId
  cathode: ElectrodeId
  /** seconds the power was on for this set-up */
  seconds: number
  highCurrent: boolean
  tests: ElTest[]
  records: Partial<Record<Side, Product>>
}

/** Small info messages (not mistakes), shown in the status chip. */
export type ElNoticeKey =
  | 'needSolution'
  | 'needCircuit'
  | 'needTube'
  | 'notEnoughGas'
  | 'tubeNeedsElectrode'
  | 'cleaned'
  | 'switchOff'
  | 'platePoor'
  | `test.${TestResult}`

export const RATE = { low: 1, high: 2.2 }
/** 1 real second of power = this many simulated seconds (for the "time" shown to students). */
export const TIME_SCALE = 15

let seq = 0
let runSeq = 0
const mk = (type: ElAlertType, good?: boolean): ElAlert => ({ id: ++seq, type, good })

const zero = (): Record<ElectrodeId, number> => ({ carbonA: 0, carbonB: 0, copper: 0, key: 0 })

const freshRun = () => ({
  startedAt: Date.now(),
  goggles: false,
  gogglesPutOnAt: 0,
  held: null as ElHeld,
  solution: null as Solution | null,
  /** 0..1 pour animation */
  pourAt: 0,
  /** CuSO4 losing its blue colour (carbon anode) */
  fade: 0,
  /** colourless solution turning blue (copper anode) or pale green (iron key anode) */
  cuTint: 0,
  feTint: 0,
  anode: null as ElectrodeId | null,
  cathode: null as ElectrodeId | null,
  on: false,
  high: false,
  tubes: { anode: null, cathode: null } as Record<Side, GasTube | null>,
  deposit: zero(),
  dissolved: zero(),
  keyCleaned: false,
  plateQuality: null as PlateQuality | null,
  runs: [] as ElRun[],
  runId: null as number | null,
  missions: { water: false, chlorine: false, blue: false, plate: false } as Record<MissionId, boolean>,
  mistakes: [] as ElMistake[],
  alerts: [] as ElAlert[],
  notice: null as { key: ElNoticeKey; at: number } | null,
  lastTest: null as { side: Side; tester: Tester; result: TestResult; at: number } | null,
})

interface ElState extends ReturnType<typeof freshRun> {
  view: ElView
  showLabels: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: ElView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  toggleGoggles: () => void
  hold: (h: ElHeld) => void
  pour: (s: Solution) => void
  /** click on the + or − holder */
  clickPost: (side: Side) => void
  /** click on an electrode lying in the tray (sandpaper cleans the key) */
  clickTray: (e: ElectrodeId) => void
  toggleSwitch: () => void
  setHigh: (high: boolean) => void
  tick: (dt: number) => void
  record: (runId: number, side: Side, p: Product | undefined) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

export const useElectro = create<ElState>((set, get) => {
  const notify = (key: ElNoticeKey) => set({ notice: { key, at: Date.now() } })
  const addMistake = (m: ElMistake) => {
    const s = get()
    if (s.mistakes.includes(m)) return
    set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const completeMission = (m: MissionId) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, alerts: [...s.alerts, mk(`elM.${m}`, true)] })
  }
  /** set-up is about to change: blocked while the power is on */
  const liveCheck = () => {
    if (!get().on) return true
    addMistake('elLiveChange')
    notify('switchOff')
    return false
  }
  const endRun = () => set({ runId: null })
  const run = () => {
    const s = get()
    return s.runs.find((r) => r.id === s.runId) ?? null
  }
  const checkMissions = () => {
    const s = get()
    const r = run()
    if (!r) return
    const carbonBoth = MATERIAL[r.anode] === 'carbon' && MATERIAL[r.cathode] === 'carbon'
    const passed = (side: Side, res: TestResult) => r.tests.some((x) => x.side === side && x.result === res)
    if ((r.solution === 'H2SO4' || r.solution === 'NaClDil') && carbonBoth && passed('anode', 'relights') && passed('cathode', 'pop'))
      completeMission('water')
    if (r.solution === 'NaClConc' && MATERIAL[r.anode] === 'carbon' && passed('anode', 'bleached')) completeMission('chlorine')
    if (r.solution === 'CuSO4' && r.anode === 'copper' && s.deposit[r.cathode] >= 0.6) completeMission('blue')
    if (r.solution === 'CuSO4' && r.cathode === 'key' && s.deposit.key >= 1) {
      if (s.plateQuality === 'shiny') completeMission('plate')
      else if (s.notice?.key !== 'platePoor') notify('platePoor')
    }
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

    pour: (sol) => {
      if (!liveCheck()) return
      if (!get().goggles) addMistake('elNoGoggles')
      endRun()
      set({ solution: sol, pourAt: Date.now(), fade: 0, cuTint: 0, feTint: 0, tubes: { anode: null, cathode: null }, held: null })
    },

    clickPost: (side) => {
      const s = get()
      const here = s[side]
      const h = s.held
      // testing the gas collected in the tube
      if (h === 'glowing' || h === 'lighted' || h === 'litmus') {
        const tube = s.tubes[side]
        if (!tube) return notify('needTube')
        if (!tube.gas || tube.fill < 0.3) return notify('notEnoughGas')
        const result = testResult(h, tube.gas)
        const r = run()
        if (r) {
          const runs = s.runs.map((x) => (x.id === r.id ? { ...x, tests: [...x.tests, { side, tester: h, gas: tube.gas!, result }] } : x))
          set({ runs })
        }
        // the gas is used up by the test: the tube goes back to the rack
        set({ tubes: { ...get().tubes, [side]: null }, lastTest: { side, tester: h, result, at: Date.now() }, held: null })
        notify(`test.${result}`)
        checkMissions()
        return
      }
      if (h === 'tube') {
        if (!s.solution || !here) return notify('tubeNeedsElectrode')
        if (s.tubes[side]) return
        set({ tubes: { ...s.tubes, [side]: { fill: 0, gas: null } }, held: null })
        return
      }
      if (h === 'sandpaper') return
      if (h) {
        // placing an electrode in a holder (swap if one is already there)
        if (!liveCheck()) return
        const other: Side = side === 'anode' ? 'cathode' : 'anode'
        const patch: Partial<ElState> = { [side]: h, held: here ?? null, tubes: { ...s.tubes, [side]: null } }
        if (s[other] === h) patch[other] = null
        endRun()
        set(patch)
        return
      }
      // empty hand: take the electrode out
      if (here) {
        if (!liveCheck()) return
        endRun()
        set({ [side]: null, held: here, tubes: { ...s.tubes, [side]: null } } as Partial<ElState>)
      }
    },

    clickTray: (e) => {
      const s = get()
      if (s.held === 'sandpaper' && e === 'key') {
        // sanding cleans the key (and rubs off any old coat)
        set({ keyCleaned: true, deposit: { ...s.deposit, key: 0 }, plateQuality: null, held: null })
        notify('cleaned')
        return
      }
      if (s.anode === e || s.cathode === e) return
      if (!s.held || ELECTRODES.includes(s.held as ElectrodeId)) set({ held: s.held === e ? null : e })
    },

    toggleSwitch: () => {
      const s = get()
      if (s.on) return set({ on: false })
      if (!s.goggles) addMistake('elNoGoggles')
      set({ on: true })
      if (!s.solution) return notify('needSolution')
      if (!s.anode || !s.cathode) return notify('needCircuit')
      const r = run()
      if (!r) {
        const nr: ElRun = {
          id: ++runSeq,
          solution: s.solution,
          anode: s.anode,
          cathode: s.cathode,
          seconds: 0,
          highCurrent: s.high,
          tests: [],
          records: {},
        }
        set({ runs: [...s.runs, nr], runId: nr.id })
      }
    },

    setHigh: (high) => {
      set({ high })
      const r = run()
      if (r && high) set({ runs: get().runs.map((x) => (x.id === r.id ? { ...x, highCurrent: true } : x)) })
    },

    tick: (dt) => {
      const s = get()
      if (!s.on || !s.solution || !s.anode || !s.cathode) return
      const r = run()
      if (!r) return
      const k = (s.high ? RATE.high : RATE.low) * dt
      const deposit = { ...s.deposit }
      const dissolved = { ...s.dissolved }
      const tubes = { ...s.tubes }
      let { fade, cuTint, feTint, plateQuality } = s
      const pa = productAt('anode', s.solution, s.anode)
      const pc = productAt('cathode', s.solution, s.cathode)

      // cathode
      if (pc === 'Cu') {
        if (s.cathode === 'key') {
          if (deposit.key === 0 || !plateQuality) {
            plateQuality = !s.keyCleaned ? 'patchy' : s.high ? 'powdery' : 'shiny'
            if (!s.keyCleaned) addMistake('elNotCleaned')
          }
          if (s.high && plateQuality === 'shiny') plateQuality = 'powdery'
          if (s.high) addMistake('elHighCurrent')
        }
        deposit[s.cathode] = Math.min(1.4, deposit[s.cathode] + k / 14)
      }
      // anode
      if (pa === 'dissolves') {
        dissolved[s.anode] = Math.min(1, dissolved[s.anode] + k / 60)
        if (s.anode === 'key') {
          addMistake('elKeyAnode')
          feTint = Math.min(1, feTint + k / 30)
        } else if (s.solution !== 'CuSO4') cuTint = Math.min(1, cuTint + k / 40)
      } else if (s.solution === 'CuSO4') {
        // Cu²⁺ ions are used up and not replaced: the blue fades
        fade = Math.min(0.85, fade + k / 45)
      }
      // gas collected in the test tubes
      const fillRate: Record<Gas, number> = { H2: 1 / 9, O2: 1 / 18, Cl2: 1 / 13 }
      for (const [side, p] of [['anode', pa], ['cathode', pc]] as [Side, Product][]) {
        const g = gasOf(p)
        const t = tubes[side]
        if (g && t) tubes[side] = { gas: g, fill: Math.min(1, t.fill + k * fillRate[g]) }
      }
      const runs = s.runs.map((x) => (x.id === r.id ? { ...x, seconds: x.seconds + dt } : x))
      set({ deposit, dissolved, tubes, fade, cuTint, feTint, plateQuality, runs })
      checkMissions()
    },

    record: (runId, side, p) =>
      set((s) => ({ runs: s.runs.map((x) => (x.id === runId ? { ...x, records: { ...x.records, [side]: p } } : x)) })),

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

/** Is the circuit complete and running? */
export function isRunning(s: { on: boolean; solution: Solution | null; anode: ElectrodeId | null; cathode: ElectrodeId | null }) {
  return s.on && !!s.solution && !!s.anode && !!s.cathode
}

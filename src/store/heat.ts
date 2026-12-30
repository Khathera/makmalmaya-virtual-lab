import { create } from 'zustand'
import {
  calcDH,
  CUP,
  isAcid,
  LID_FACTOR,
  MIX_TAU_STIRRED,
  MIX_TAU_UNSTIRRED,
  molesWater,
  ROOM_C,
  THERMO_TAU,
  trueDH,
  type Acid,
  type Alkali,
  type Cup,
  type MissionId,
  type Prediction,
  type Reagent,
} from '../sim/heat'

export type HnView = 'overview' | 'cup' | 'free'
export type ThermoSpot = 'rest' | 'hand' | 'cal' | 'beaker'

/**
 * Mistakes the Error Engine catches in this lab.
 *  hnNoGoggles  – pouring acid or alkali without goggles
 *  hnCup        – the calorimeter is not a polystyrene cup: heat escapes, ΔH too small
 *  hnNoInitial  – the starting temperature of the acid or alkali wasn't measured
 *  hnNoStir     – the mixture wasn't stirred
 *  hnEarly      – the temperature was recorded while it was still rising
 *  hnLate       – the temperature was recorded after it had already dropped
 */
export type HnMistake = 'hnNoGoggles' | 'hnCup' | 'hnNoInitial' | 'hnNoStir' | 'hnEarly' | 'hnLate'
export type HnAlertType = HnMistake | `hnM.${MissionId}` | 'hnPredRight' | 'hnPredWrong'

export interface HnAlert {
  id: number
  type: HnAlertType
  good?: boolean
}

export interface HnRun {
  id: number
  acid: Acid
  alkali: Alkali
  vAcid: number
  vAlkali: number
  cup: Cup
  lid: boolean
  initAcid: number | null
  initAlkali: number | null
  /** lab-clock time of mixing */
  mixedAt: number
  /** heat the reaction really gives out (J) */
  q: number
  stirred: boolean
  recorded: number | null
  /** ΔH the student gets from their own readings (kJ mol⁻¹) */
  dh: number | null
  issues: HnMistake[]
}

export type HnNoticeKey =
  | 'pickCup'
  | 'emptyFirst'
  | 'notThisCup'
  | 'cupFull'
  | 'emptyCup'
  | 'measured'
  | 'thermoIn'
  | 'needBoth'
  | 'stirred'
  | 'recorded'
  | 'notRunning'
  | 'thermoNotIn'
  | 'emptied'
  | 'lidOn'
  | 'lidOff'
  | 'cupChosen'
  | 'mixed'
  | 'holdThermo'
  | 'busy'

/** 1 real second = this many lab seconds */
export const TIME_SCALE = 2
export const POUR_RATE = 12
export const CUP_CAP = 220
/** fill marks drawn on the cups */
export const MARKS = [50, 100]

let seq = 0
let runSeq = 0
const mk = (type: HnAlertType, good?: boolean): HnAlert => ({ id: ++seq, type, good })
/** bottles stand in the lab: a little above or below room temperature */
const bottleTemp = () => Math.round((ROOM_C + (Math.random() - 0.5) * 0.8) * 10) / 10

const freshRun = () => ({
  startedAt: Date.now(),
  goggles: false,
  gogglesPutOnAt: 0,
  simTime: 0,
  /** the calorimeter cup the student chose, and whether its lid is on */
  cup: null as Cup | null,
  lid: false,
  /** alkali goes into the calorimeter, acid into the beaker */
  cal: { reagent: null as Alkali | null, vol: 0, tempC: ROOM_C },
  beaker: { reagent: null as Acid | null, vol: 0, tempC: ROOM_C },
  /** reading measured before mixing */
  initAlkali: null as number | null,
  initAcid: null as number | null,
  thermo: 'rest' as ThermoSpot,
  reading: ROOM_C,
  pouring: null as Reagent | null,
  pourDownAt: 0,
  pourFrom: 0,
  runId: null as number | null,
  /** fraction of the reaction heat already released in this run */
  released: 0,
  stirAt: 0,
  /** highest reading reached in this run, and the reading a moment ago (to see if it's still rising) */
  maxReading: ROOM_C,
  prevReading: ROOM_C,
  /** temperature readings during the run, for the live graph: [lab seconds after mixing, °C] */
  trace: [] as [number, number][],
  runs: [] as HnRun[],
  missions: { strong: false, weakAcid: false, weakAlkali: false, heatTemp: false } as Record<MissionId, boolean>,
  prediction: null as Prediction | null,
  askPrediction: false,
  predictionChecked: false,
  mistakes: [] as HnMistake[],
  alerts: [] as HnAlert[],
  notice: null as { key: HnNoticeKey; at: number; value?: string } | null,
  thermal: false,
  zoomOpen: false,
})

interface HnState extends ReturnType<typeof freshRun> {
  view: HnView
  showLabels: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: HnView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  toggleGoggles: () => void
  toggleThermal: () => void
  setZoomOpen: (open: boolean) => void
  chooseCup: (c: Cup) => void
  toggleLid: () => void
  startPour: (r: Reagent) => void
  stopPour: () => void
  /** Guide buttons: pour an exact volume */
  pourExact: (r: Reagent, vol: number) => void
  clickThermo: () => void
  clickCal: () => void
  clickBeaker: () => void
  /** pour the acid from the beaker into the calorimeter */
  mix: () => void
  stir: () => void
  recordHighest: () => void
  clickSink: () => void
  predict: (p: Prediction) => void
  tick: (dt: number) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

/** A run with a trustworthy ΔH: recorded at the right moment, both starting temperatures measured. */
export const validRun = (r: HnRun) =>
  r.dh != null && !r.issues.includes('hnEarly') && !r.issues.includes('hnLate') && !r.issues.includes('hnNoInitial')

export const useHeat = create<HnState>((set, get) => {
  const notify = (key: HnNoticeKey, value?: string) => set({ notice: { key, at: Date.now(), value } })
  const addMistake = (m: HnMistake) => {
    const s = get()
    if (s.mistakes.includes(m)) return
    set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const alert = (type: HnAlertType, good = false) => set({ alerts: [...get().alerts, mk(type, good)] })
  const completeMission = (m: MissionId) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, alerts: [...s.alerts, mk(`hnM.${m}`, true)] })
  }
  const run = () => {
    const s = get()
    return s.runs.find((r) => r.id === s.runId) ?? null
  }
  const active = () => {
    const r = run()
    return !!r && r.recorded == null
  }
  const patchRun = (id: number, p: Partial<HnRun>) => set({ runs: get().runs.map((r) => (r.id === id ? { ...r, ...p } : r)) })

  const checkMissions = () => {
    const good = get().runs.filter((r) => validRun(r) && r.cup === 'poly')
    const ss = good.filter((r) => r.acid === 'HCl' && r.alkali === 'NaOH')
    if (ss.some((r) => Math.abs((r.dh as number) - trueDH('HCl', 'NaOH')) <= 3)) completeMission('strong')
    if (good.some((r) => r.acid === 'CH3COOH' && r.alkali === 'NaOH')) completeMission('weakAcid')
    if (good.some((r) => r.acid === 'HCl' && r.alkali === 'NH3') && good.some((r) => r.acid === 'CH3COOH' && r.alkali === 'NH3'))
      completeMission('weakAlkali')
    const vols = new Set(ss.map((r) => r.vAcid + r.vAlkali))
    if (vols.has(100) && vols.has(200)) completeMission('heatTemp')
  }

  const target = (r: Reagent) => (isAcid(r) ? 'beaker' : 'cal')

  const finishPour = () => {
    const s = get()
    if (!s.pouring) return
    const where = target(s.pouring)
    const held = (performance.now() - s.pourDownAt) / 1000
    const c = s[where]
    const poured = held < 0.25 ? 1 : Math.round(c.vol - s.pourFrom)
    const vol = Math.min(CUP_CAP, s.pourFrom + Math.max(0, poured))
    set({ [where]: { ...c, vol }, pouring: null } as Partial<HnState>)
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
    toggleThermal: () => set((s) => ({ thermal: !s.thermal })),
    setZoomOpen: (zoomOpen) => set({ zoomOpen }),

    chooseCup: (c) => {
      const s = get()
      if (s.cal.vol > 0 || active()) return notify('emptyFirst')
      set({ cup: c, initAlkali: null })
      notify('cupChosen')
    },
    toggleLid: () => {
      const s = get()
      if (!s.cup) return notify('pickCup')
      set({ lid: !s.lid })
      notify(s.lid ? 'lidOff' : 'lidOn')
    },

    startPour: (r) => {
      const s = get()
      if (s.pouring) return
      if (active()) return notify('busy')
      const where = target(r)
      if (where === 'cal' && !s.cup) return notify('pickCup')
      const c = s[where]
      if (c.reagent && c.reagent !== r && c.vol > 0) return notify('notThisCup')
      if (c.vol >= CUP_CAP) return notify('cupFull')
      if (!s.goggles) addMistake('hnNoGoggles')
      // a weak acid or weak alkali for the first time: make a prediction first
      if (r !== 'HCl' && r !== 'NaOH' && s.prediction == null) set({ askPrediction: true })
      const fresh = c.vol <= 0
      set({
        [where]: { reagent: r, vol: c.vol, tempC: fresh ? bottleTemp() : c.tempC },
        ...(where === 'cal' && fresh ? { initAlkali: null } : {}),
        ...(where === 'beaker' && fresh ? { initAcid: null } : {}),
        pouring: r,
        pourDownAt: performance.now(),
        pourFrom: c.vol,
      } as Partial<HnState>)
    },
    stopPour: finishPour,

    pourExact: (r, vol) => {
      const s = get()
      if (active()) return notify('busy')
      const where = target(r)
      if (where === 'cal' && !s.cup) return notify('pickCup')
      if (!s.goggles) addMistake('hnNoGoggles')
      if (r !== 'HCl' && r !== 'NaOH' && s.prediction == null) set({ askPrediction: true })
      set({
        [where]: { reagent: r, vol, tempC: bottleTemp() },
        ...(where === 'cal' ? { initAlkali: null } : { initAcid: null }),
      } as Partial<HnState>)
    },

    clickThermo: () => {
      const s = get()
      if (s.thermo === 'hand') return set({ thermo: 'rest' })
      if (s.thermo === 'cal' && active()) return notify('busy')
      set({ thermo: 'hand' })
      notify('holdThermo')
    },

    clickCal: () => {
      const s = get()
      if (s.thermo === 'hand') {
        if (!s.cup) return notify('pickCup')
        if (s.cal.vol <= 0) return notify('emptyCup')
        set({ thermo: 'cal', reading: s.cal.tempC })
        if (!active() && s.cal.reagent) {
          const v = Math.round(s.cal.tempC * 10) / 10
          set({ initAlkali: v })
          notify('measured', v.toFixed(1))
        } else notify('thermoIn')
        return
      }
      if (active()) return get().stir()
      if (s.beaker.vol > 0 && s.cal.vol > 0) return get().mix()
    },

    clickBeaker: () => {
      const s = get()
      if (s.thermo === 'hand') {
        if (s.beaker.vol <= 0) return notify('emptyCup')
        const v = Math.round(s.beaker.tempC * 10) / 10
        set({ thermo: 'beaker', reading: s.beaker.tempC, initAcid: v })
        return notify('measured', v.toFixed(1))
      }
      get().mix()
    },

    mix: () => {
      const s = get()
      if (active()) return notify('busy')
      if (!s.cup || s.cal.vol <= 0 || s.beaker.vol <= 0 || !s.cal.reagent || !s.beaker.reagent) return notify('needBoth')
      const vTotal = s.cal.vol + s.beaker.vol
      const n = molesWater(s.beaker.vol, s.cal.vol)
      const q = -trueDH(s.beaker.reagent, s.cal.reagent) * 1000 * n
      const startT = (s.cal.tempC * s.cal.vol + s.beaker.tempC * s.beaker.vol) / vTotal
      const issues: HnMistake[] = []
      if (!s.goggles) issues.push('hnNoGoggles')
      if (s.initAcid == null || s.initAlkali == null) issues.push('hnNoInitial')
      const r: HnRun = {
        id: ++runSeq,
        acid: s.beaker.reagent,
        alkali: s.cal.reagent,
        vAcid: s.beaker.vol,
        vAlkali: s.cal.vol,
        cup: s.cup,
        lid: s.lid,
        initAcid: s.initAcid,
        initAlkali: s.initAlkali,
        mixedAt: s.simTime,
        q,
        stirred: false,
        recorded: null,
        dh: null,
        issues,
      }
      if (s.initAcid == null || s.initAlkali == null) addMistake('hnNoInitial')
      // the thermometer: if it was in the beaker it goes into the calorimeter with the acid
      const thermo: ThermoSpot = s.thermo === 'beaker' ? 'cal' : s.thermo
      set({
        runs: [...s.runs, r],
        runId: r.id,
        released: 0,
        cal: { reagent: s.cal.reagent, vol: vTotal, tempC: startT },
        beaker: { reagent: null, vol: 0, tempC: ROOM_C },
        thermo,
        maxReading: thermo === 'cal' ? s.reading : startT,
        prevReading: thermo === 'cal' ? s.reading : startT,
        trace: [[0, thermo === 'cal' ? s.reading : startT]],
      })
      notify(thermo === 'cal' ? 'mixed' : 'thermoNotIn')
    },

    stir: () => {
      const r = run()
      if (!r || r.recorded != null) return notify('notRunning')
      if (!r.stirred) patchRun(r.id, { stirred: true })
      set({ stirAt: Date.now() })
      notify('stirred')
    },

    recordHighest: () => {
      const s = get()
      const r = run()
      if (!r || r.recorded != null) return notify('notRunning')
      if (s.thermo !== 'cal') return notify('thermoNotIn')
      const value = Math.round(s.reading * 10) / 10
      const issues = [...r.issues]
      const flag = (m: HnMistake) => {
        if (!issues.includes(m)) issues.push(m)
        addMistake(m)
      }
      // still rising: the reading went up by more than 0.1 °C over the last 2 lab seconds
      const now = s.simTime - r.mixedAt
      const back = [...s.trace].reverse().find(([t]) => now - t >= 2)
      const rising = !!back && s.reading - back[1] > 0.1
      if (rising || s.released < 0.6) flag('hnEarly')
      else if (s.maxReading - s.reading > 0.5) flag('hnLate')
      if (!r.stirred) flag('hnNoStir')
      if (r.cup !== 'poly') flag('hnCup')
      let dh: number | null = null
      if (r.initAcid != null && r.initAlkali != null) {
        const init = (r.initAcid + r.initAlkali) / 2
        dh = Math.round(calcDH(value - init, r.vAcid + r.vAlkali, molesWater(r.vAcid, r.vAlkali)) * 10) / 10
      }
      patchRun(r.id, { recorded: value, dh, issues })
      notify('recorded', value.toFixed(1))
      // the prediction about weak acids / alkalis
      const done = get().runs.find((x) => x.id === r.id)!
      const st = get()
      if (!st.predictionChecked && st.prediction && (r.acid !== 'HCl' || r.alkali !== 'NaOH') && validRun(done)) {
        set({ predictionChecked: true })
        alert(st.prediction === 'less' ? 'hnPredRight' : 'hnPredWrong', st.prediction === 'less')
      }
      checkMissions()
    },

    clickSink: () => {
      const s = get()
      if (active()) return notify('busy')
      if (s.cal.vol <= 0 && s.beaker.vol <= 0) return
      set({
        cal: { reagent: null, vol: 0, tempC: ROOM_C },
        beaker: { reagent: null, vol: 0, tempC: ROOM_C },
        initAcid: null,
        initAlkali: null,
        thermo: s.thermo === 'hand' ? 'hand' : 'rest',
        reading: ROOM_C,
        runId: null,
        trace: [],
      })
      notify('emptied')
    },

    predict: (p) => set({ prediction: p, askPrediction: false }),

    tick: (dt) => {
      const s = get()
      const sim = dt * TIME_SCALE
      const patch: Partial<HnState> = { simTime: s.simTime + sim }
      if (s.pouring) {
        const where = target(s.pouring)
        const c = s[where]
        const vol = Math.min(CUP_CAP, c.vol + POUR_RATE * dt)
        ;(patch as Record<string, unknown>)[where] = { ...c, vol }
      }
      // the calorimeter: heat released by the reaction, heat lost to the room
      const cal = { ...(patch.cal ?? s.cal) }
      const r = run()
      let released = s.released
      if (r && s.cup) {
        const tau = r.stirred ? MIX_TAU_STIRRED : MIX_TAU_UNSTIRRED
        const dr = (1 - released) * (1 - Math.exp(-sim / tau))
        released += dr
        const heatCap = cal.vol * 4.2 + CUP[s.cup].heatCap
        cal.tempC += (dr * r.q) / heatCap
      }
      if (s.cup && cal.vol > 0) {
        const k = CUP[s.cup].loss * (s.lid ? LID_FACTOR : 1)
        cal.tempC += (ROOM_C - cal.tempC) * (1 - Math.exp(-k * sim))
      }
      patch.cal = cal
      patch.released = released
      // the thermometer follows the liquid it is in
      const here = s.thermo === 'cal' ? cal.tempC : s.thermo === 'beaker' ? s.beaker.tempC : ROOM_C
      const reading = s.reading + (here - s.reading) * (1 - Math.exp(-sim / THERMO_TAU))
      patch.prevReading = s.reading
      patch.reading = reading
      if (r && r.recorded == null && s.thermo === 'cal') {
        patch.maxReading = Math.max(s.maxReading, reading)
        const t = s.simTime + sim - r.mixedAt
        const last = s.trace[s.trace.length - 1]
        if (!last || t - last[0] >= 0.5) patch.trace = [...s.trace.slice(-300), [t, reading]]
      }
      set(patch)
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

export const isActive = (s: { runs: HnRun[]; runId: number | null }) => {
  const r = s.runs.find((x) => x.id === s.runId)
  return !!r && r.recorded == null
}

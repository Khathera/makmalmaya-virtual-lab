import { create } from 'zustand'
import {
  ACID_CM3,
  baseTime,
  cloudiness,
  concentration,
  DIRTY_FACTOR,
  NO_SWIRL_FACTOR,
  ROOM_C,
  START_TOLERANCE,
  SWIRL_WINDOW,
  TIME_TOLERANCE,
  TOTAL_CM3,
  type MissionId,
} from '../sim/rate'

export type RrView = 'overview' | 'flask' | 'top' | 'free'
export type Liquid = 'thio' | 'water'
export type FlaskSpot = 'paper' | 'plate' | 'hand'

/**
 * Mistakes the Error Engine catches in this lab.
 *  rrNoGoggles  – adding the acid without goggles (sulphur dioxide and acid)
 *  rrVolume     – thiosulphate + water not 50 cm³: not a fair test
 *  rrDirty      – the flask wasn't rinsed: old sulphur makes it cloudy sooner
 *  rrNoSwirl    – the flask wasn't swirled after adding the acid
 *  rrTimerStart – the stopwatch wasn't started at the moment the acid went in
 *  rrSideView   – the X was watched from the side, not from above
 *  rrEarlyStop  – the stopwatch was stopped before the X really disappeared
 *  rrLateStop   – the stopwatch was stopped long after the X disappeared
 */
export type RrMistake =
  | 'rrNoGoggles'
  | 'rrVolume'
  | 'rrDirty'
  | 'rrNoSwirl'
  | 'rrTimerStart'
  | 'rrSideView'
  | 'rrEarlyStop'
  | 'rrLateStop'
export type RrAlertType = RrMistake | `rrM.${MissionId}`

export interface RrAlert {
  id: number
  type: RrAlertType
  good?: boolean
}

export interface RrRun {
  id: number
  vThio: number
  vWater: number
  conc: number
  tempC: number
  /** true time (s) for the X to disappear seen from above */
  tX: number
  dirty: boolean
  swirled: boolean
  /** stopwatch start minus the moment the acid went in (s); null if not started */
  offset: number | null
  /** the stopwatch reading the student stopped at (s) */
  recorded: number | null
  /** time from the acid to the moment the stopwatch was stopped (s) */
  stoppedAfter: number | null
  fromTop: boolean | null
  /** mistakes made in this run */
  issues: RrMistake[]
}

export type RrNoticeKey =
  | 'cylFull'
  | 'cylEmpty'
  | 'putFlaskDown'
  | 'emptyFirst'
  | 'onPaper'
  | 'needSolution'
  | 'swirled'
  | 'swirlLate'
  | 'waitX'
  | 'emptied'
  | 'rinsed'
  | 'onPlate'
  | 'plateOn'
  | 'plateOff'
  | 'watchReset'
  | 'recorded'
  | 'acidIn'
  | 'poured'
  | 'holdFlask'
  | 'alreadyClean'
  | 'startWatch'
  | 'heatFirst'

/** 1 real second = this many lab seconds (the stopwatch shows lab seconds). */
export const TIME_SCALE = 4
/** cm³ per real second while a bottle is pressed */
export const POUR_RATE = 6
/** a quick tap on a bottle adds exactly this much */
export const TAP_CM3 = 1
export const CYL_CAP = 50
/** hot plate: how hot it can make the solution */
export const PLATE_MAX_C = 75

let seq = 0
let runSeq = 0
const mk = (type: RrAlertType, good?: boolean): RrAlert => ({ id: ++seq, type, good })

const freshRun = () => ({
  startedAt: Date.now(),
  goggles: false,
  gogglesPutOnAt: 0,
  /** lab clock (s) */
  simTime: 0,
  held: null as 'flask' | null,
  /** the 50 cm³ measuring cylinder */
  cyl: { thio: 0, water: 0 },
  pouring: null as Liquid | null,
  pourDownAt: 0,
  pourVol: 0,
  /** what was in the cylinder (of the liquid being poured) when the pour started */
  pourFrom: 0,
  flask: {
    thio: 0,
    water: 0,
    acid: false,
    tempC: ROOM_C,
    spot: 'paper' as FlaskSpot,
    /** sulphur left from the last run */
    dirty: false,
    cloud: 0,
  },
  plateOn: false,
  /** the run whose acid is in the flask right now */
  runId: null as number | null,
  acidAt: 0,
  swirlAt: 0,
  /** acid cylinder animation */
  acidPourAt: 0,
  watch: { running: false, startedAt: 0, elapsed: 0 },
  /** camera is looking down at the flask from above (set by the 3D scene) */
  viewTop: false,
  runs: [] as RrRun[],
  missions: { conc: false, temp: false } as Record<MissionId, boolean>,
  mistakes: [] as RrMistake[],
  alerts: [] as RrAlert[],
  notice: null as { key: RrNoticeKey; at: number } | null,
})

interface RrState extends ReturnType<typeof freshRun> {
  view: RrView
  showLabels: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: RrView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  toggleGoggles: () => void
  setViewTop: (top: boolean) => void
  /** press and hold a bottle: pour into the measuring cylinder */
  startPour: (l: Liquid) => void
  stopPour: () => void
  /** Guide buttons: put an exact volume in the measuring cylinder */
  measure: (thio: number, water: number) => void
  emptyCylinder: () => void
  clickCylinder: () => void
  clickAcid: () => void
  clickWatch: () => void
  clickFlask: () => void
  placeFlask: (spot: 'paper' | 'plate') => void
  togglePlate: () => void
  clickSink: () => void
  clickWash: () => void
  tick: (dt: number) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

/** Effective time for the X to disappear in this run (depends on swirling, which can still change). */
export function effectiveTX(r: RrRun) {
  return r.tX * (r.dirty ? DIRTY_FACTOR : 1) * (r.swirled ? 1 : NO_SWIRL_FACTOR)
}

/** A run counts in the graphs and missions when it was recorded with total volume 50 cm³. */
export const volumeOk = (r: RrRun) => Math.abs(r.vThio + r.vWater - TOTAL_CM3) <= 1

export const useRate = create<RrState>((set, get) => {
  const notify = (key: RrNoticeKey) => set({ notice: { key, at: Date.now() } })
  const addMistake = (m: RrMistake) => {
    const s = get()
    if (s.mistakes.includes(m)) return
    set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const completeMission = (m: MissionId) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, alerts: [...s.alerts, mk(`rrM.${m}`, true)] })
  }
  const run = () => {
    const s = get()
    return s.runs.find((r) => r.id === s.runId) ?? null
  }
  const patchRun = (id: number, p: Partial<RrRun>) => set({ runs: get().runs.map((r) => (r.id === id ? { ...r, ...p } : r)) })
  const flaskVolume = () => get().flask.thio + get().flask.water

  const checkMissions = () => {
    const good = get().runs.filter((r) => r.recorded != null && volumeOk(r))
    // concentration: 3 different concentrations at room temperature
    const room = good.filter((r) => Math.abs(r.tempC - ROOM_C) <= 2)
    const concs: number[] = []
    for (const r of room) if (!concs.some((c) => Math.abs(c - r.conc) < 0.015)) concs.push(r.conc)
    if (concs.length >= 3) completeMission('conc')
    // temperature: 3 different temperatures with the same concentration
    const groups: RrRun[][] = []
    for (const r of good) {
      const g = groups.find((x) => Math.abs(x[0].conc - r.conc) < 0.005)
      if (g) g.push(r)
      else groups.push([r])
    }
    for (const g of groups) {
      const temps: number[] = []
      for (const r of g) if (!temps.some((x) => Math.abs(x - r.tempC) < 4)) temps.push(r.tempC)
      if (temps.length >= 3 && temps.some((x) => x > ROOM_C + 4)) completeMission('temp')
    }
  }

  const finishPour = () => {
    const s = get()
    if (!s.pouring) return
    const l = s.pouring
    const held = (performance.now() - s.pourDownAt) / 1000
    const cyl = { ...s.cyl }
    const start = s.pourFrom
    const room = CYL_CAP - start - cyl[l === 'thio' ? 'water' : 'thio']
    // a quick tap adds exactly 1 cm³; a hold pours, rounded to the nearest 0.5 cm³ (the cylinder's precision)
    const poured = held < 0.25 ? TAP_CM3 : Math.round((cyl[l] - start) * 2) / 2
    cyl[l] = start + Math.max(0, Math.min(room, poured))
    set({ cyl, pouring: null, pourVol: 0 })
    if (cyl.thio + cyl.water >= CYL_CAP) notify('cylFull')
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
    setViewTop: (viewTop) => {
      if (get().viewTop !== viewTop) set({ viewTop })
    },

    startPour: (l) => {
      const s = get()
      if (s.pouring) return
      if (s.cyl.thio + s.cyl.water >= CYL_CAP) return notify('cylFull')
      set({ pouring: l, pourDownAt: performance.now(), pourVol: 0, pourFrom: s.cyl[l] })
    },
    stopPour: finishPour,

    measure: (thio, water) => set({ cyl: { thio, water }, pouring: null, pourVol: 0 }),
    emptyCylinder: () => set({ cyl: { thio: 0, water: 0 }, pouring: null, pourVol: 0 }),

    clickCylinder: () => {
      const s = get()
      if (s.cyl.thio + s.cyl.water <= 0) return notify('cylEmpty')
      if (s.held === 'flask') return notify('putFlaskDown')
      if (s.flask.acid) return notify('emptyFirst')
      set({
        flask: { ...s.flask, thio: s.flask.thio + s.cyl.thio, water: s.flask.water + s.cyl.water },
        cyl: { thio: 0, water: 0 },
      })
      notify('poured')
    },

    clickAcid: () => {
      const s = get()
      if (s.held === 'flask') return notify('putFlaskDown')
      if (s.flask.acid) return notify('emptyFirst')
      if (flaskVolume() <= 0) return notify('needSolution')
      if (s.flask.spot !== 'paper') return notify('onPaper')
      if (!s.goggles) addMistake('rrNoGoggles')
      const conc = concentration(s.flask.thio, s.flask.water)
      const tempC = Math.round(s.flask.tempC * 10) / 10
      const issues: RrMistake[] = []
      if (!s.goggles) issues.push('rrNoGoggles')
      const r: RrRun = {
        id: ++runSeq,
        vThio: s.flask.thio,
        vWater: s.flask.water,
        conc,
        tempC,
        tX: baseTime(conc, tempC),
        dirty: s.flask.dirty,
        swirled: false,
        // a stopwatch already running was started before the acid
        offset: s.watch.running ? s.watch.startedAt - s.simTime : null,
        recorded: null,
        stoppedAfter: null,
        fromTop: null,
        issues,
      }
      if (Math.abs(flaskVolume() - TOTAL_CM3) > 1) {
        addMistake('rrVolume')
        r.issues.push('rrVolume')
      }
      if (s.flask.dirty) {
        addMistake('rrDirty')
        r.issues.push('rrDirty')
      }
      set({
        runs: [...s.runs, r],
        runId: r.id,
        acidAt: s.simTime,
        acidPourAt: Date.now(),
        flask: { ...s.flask, acid: true, cloud: 0 },
      })
      if (!s.watch.running) notify('startWatch')
      else notify('acidIn')
    },

    clickWatch: () => {
      const s = get()
      const w = s.watch
      if (w.running) {
        const elapsed = s.simTime - w.startedAt
        set({ watch: { running: false, startedAt: w.startedAt, elapsed } })
        const r = run()
        if (r && r.recorded == null && r.offset != null) {
          const stoppedAfter = s.simTime - s.acidAt
          const tX = effectiveTX(r)
          const issues = [...r.issues]
          const flag = (m: RrMistake) => {
            if (!issues.includes(m)) issues.push(m)
            addMistake(m)
          }
          if (!r.swirled) flag('rrNoSwirl')
          if (Math.abs(r.offset) > START_TOLERANCE) flag('rrTimerStart')
          if (!s.viewTop) flag('rrSideView')
          if (stoppedAfter < tX * (1 - TIME_TOLERANCE)) flag('rrEarlyStop')
          else if (stoppedAfter > tX * (1 + TIME_TOLERANCE)) flag('rrLateStop')
          patchRun(r.id, { recorded: Math.round(elapsed * 10) / 10, stoppedAfter, fromTop: s.viewTop, issues })
          notify('recorded')
          checkMissions()
        }
        return
      }
      if (w.elapsed > 0) {
        set({ watch: { running: false, startedAt: 0, elapsed: 0 } })
        return notify('watchReset')
      }
      set({ watch: { running: true, startedAt: s.simTime, elapsed: 0 } })
      const r = run()
      if (r && r.recorded == null && r.offset == null) patchRun(r.id, { offset: s.simTime - s.acidAt })
    },

    clickFlask: () => {
      const s = get()
      if (s.held === 'flask') return
      const r = run()
      if (r && r.recorded == null) {
        // swirling right after the acid goes in mixes it at once
        if (s.simTime - s.acidAt <= SWIRL_WINDOW) {
          if (!r.swirled) patchRun(r.id, { swirled: true })
          set({ swirlAt: Date.now() })
          return notify('swirled')
        }
        return notify(!r.swirled ? 'swirlLate' : 'heatFirst')
      }
      set({ held: 'flask', flask: { ...s.flask, spot: 'hand' } })
    },

    placeFlask: (spot) => {
      const s = get()
      if (s.held !== 'flask') return
      // a flask with acid in it can't be heated: warm the thiosulphate first
      if (spot === 'plate' && s.flask.acid) return notify('heatFirst')
      set({ held: null, flask: { ...s.flask, spot } })
      if (spot === 'plate') notify('onPlate')
    },

    togglePlate: () => {
      const on = !get().plateOn
      set({ plateOn: on })
      notify(on ? 'plateOn' : 'plateOff')
    },

    clickSink: () => {
      const s = get()
      if (s.held !== 'flask') return notify('holdFlask')
      if (s.flask.thio + s.flask.water <= 0 && !s.flask.acid) return
      const hadReaction = s.flask.acid
      set({
        flask: { ...s.flask, thio: 0, water: 0, acid: false, cloud: 0, tempC: ROOM_C, dirty: s.flask.dirty || hadReaction },
        runId: null,
      })
      notify('emptied')
    },

    clickWash: () => {
      const s = get()
      if (s.flask.thio + s.flask.water > 0 || s.flask.acid) return notify('emptyFirst')
      if (!s.flask.dirty) return notify('alreadyClean')
      set({ flask: { ...s.flask, dirty: false } })
      notify('rinsed')
    },

    tick: (dt) => {
      const s = get()
      const sim = dt * TIME_SCALE
      const simTime = s.simTime + sim
      const patch: Partial<RrState> = { simTime }
      if (s.pouring) {
        const cyl = { ...s.cyl }
        const room = CYL_CAP - cyl.thio - cyl.water
        const add = Math.min(room, POUR_RATE * dt)
        cyl[s.pouring] += add
        patch.cyl = cyl
        patch.pourVol = s.pourVol + add
        if (room - add <= 0) {
          set(patch)
          finishPour()
          return
        }
      }
      // temperature of the solution in the flask
      const f = s.flask
      let tempC = f.tempC
      const hasLiquid = f.thio + f.water > 0
      if (hasLiquid && f.spot === 'plate' && s.plateOn) tempC += 0.5 * sim * Math.max(0, (PLATE_MAX_C - tempC) / (PLATE_MAX_C - ROOM_C))
      else tempC += (ROOM_C - tempC) * 0.004 * sim
      let cloud = f.cloud
      const r = run()
      if (r && f.acid) cloud = cloudiness(simTime - s.acidAt, effectiveTX(r))
      if (tempC !== f.tempC || cloud !== f.cloud) patch.flask = { ...f, tempC, cloud }
      set(patch)
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

/** Stopwatch reading in lab seconds. */
export function watchReading(s: { watch: { running: boolean; startedAt: number; elapsed: number }; simTime: number }) {
  return s.watch.running ? s.simTime - s.watch.startedAt : s.watch.elapsed
}

export { ACID_CM3 }

import { create } from 'zustand'
import { brush, chime, click, setMuted } from '../sim/sound'
import { cellEmf, CONC0, DIRTY_FACTOR, E0, FAN_MIN, LED_MIN, type Metal, type MissionId } from '../sim/cell'

export type ClView = 'overview' | 'cell' | 'free'
export type Side = 'L' | 'R'
export type Lead = 'red' | 'black'
export type Held = { kind: 'strip'; metal: Metal } | { kind: 'bridge' } | { kind: 'lead'; lead: Lead } | null

/**
 * Mistakes the Error Engine catches in this lab.
 *  clNoGoggles – handling the solutions without goggles
 *  clDirty     – a metal strip was not cleaned with sandpaper (the oxide layer lowers the voltage)
 *  clNoBridge  – no salt bridge: the circuit is not complete, the voltmeter reads 0
 *  clDryBridge – the filter paper was not soaked in potassium nitrate: ions cannot move, 0 V
 *  clSwapped   – red and black wires the wrong way round: the voltmeter shows a minus reading
 */
export type ClMistake = 'clNoGoggles' | 'clDirty' | 'clNoBridge' | 'clDryBridge' | 'clSwapped'
export type ClAlertType = ClMistake | `clM.${MissionId}`

export interface ClAlert {
  id: number
  type: ClAlertType
  good?: boolean
}

export interface Beaker {
  metal: Metal
  /** concentration of the metal's ions in this beaker (mol dm⁻³) */
  conc: number
  sanded: boolean
  /** how much of the strip has dissolved (0 – 1) */
  wear: number
}

export interface ClRun {
  id: number
  /** metal clipped to the black (−) wire, and to the red (+) wire */
  minus: Metal
  plus: Metal
  volts: number
  sanded: boolean
  bridge: 'none' | 'dry' | 'wet'
  series: boolean
  /** hours the cell had already been running */
  hours: number
  issues: ClMistake[]
}

let seq = 0
let runSeq = 0
const mk = (type: ClAlertType, good?: boolean): ClAlert => ({ id: ++seq, type, good })

const freshRun = () => ({
  startedAt: Date.now(),
  goggles: false,
  gogglesPutOnAt: 0,
  held: null as Held,
  sanded: { Mg: false, Zn: false, Fe: false, Pb: false, Cu: false } as Record<Metal, boolean>,
  beakers: { L: null as Beaker | null, R: null as Beaker | null },
  /** the filter-paper salt bridge */
  paperWet: false,
  bridgeOn: false,
  leads: { red: null as Side | null, black: null as Side | null },
  fan: false,
  led: false,
  buzzer: false,
  /** a second, identical cell joined in series */
  series: false,
  hours: 0,
  runs: [] as ClRun[],
  missions: { daniell: false, series: false, led: false, flat: false } as Record<MissionId, boolean>,
  mistakes: [] as ClMistake[],
  alerts: [] as ClAlert[],
  notice: null as { key: string; at: number; value?: string } | null,
  zoomOpen: false,
})

type Fresh = ReturnType<typeof freshRun>

interface ClState extends Fresh {
  view: ClView
  showLabels: boolean
  soundOn: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: ClView) => void
  toggleLabels: () => void
  toggleSound: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  setZoomOpen: (open: boolean) => void
  toggleGoggles: () => void
  clickStrip: (m: Metal) => void
  clickSandpaper: () => void
  clickBeaker: (side: Side) => void
  clickPaper: () => void
  clickKno3: () => void
  clickBridge: () => void
  clickLead: (l: Lead) => void
  toggleLoad: (k: 'fan' | 'led' | 'buzzer') => void
  toggleSeries: () => void
  fastForward: () => void
  record: () => void
  clickSink: () => void
  /** Guide button: build a whole half-cell in one go (sanded strip + solution) */
  quickHalf: (side: Side, m: Metal) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

/* ---------- what the voltmeter shows ---------- */

type Reading = Pick<Fresh, 'beakers' | 'leads' | 'bridgeOn' | 'paperWet' | 'series' | 'fan' | 'led'>

/** Everything is joined: two half-cells, a working salt bridge, the voltmeter across both. */
export function circuitOk(s: Reading) {
  const { L, R } = s.beakers
  return !!L && !!R && s.bridgeOn && s.paperWet && !!s.leads.red && !!s.leads.black && s.leads.red !== s.leads.black
}

/** The cell's voltage without any meter (both strips, a wet bridge): + is the higher metal. */
export function emfOf(s: Reading) {
  const { L, R } = s.beakers
  if (!L || !R || !s.bridgeOn || !s.paperWet || L.metal === R.metal) return 0
  const [pos, neg] = E0[L.metal] > E0[R.metal] ? [L, R] : [R, L]
  let v = cellEmf(pos.metal, neg.metal, pos.conc, neg.conc)
  if (!L.sanded) v *= DIRTY_FACTOR[L.metal]
  if (!R.sanded) v *= DIRTY_FACTOR[R.metal]
  // the positive beaker running out of ions: the cell goes flat
  if (pos.conc < 0.06) v *= pos.conc / 0.06
  if (s.series) v *= 2
  return Math.max(0, v)
}

/** Voltmeter reading (V): red minus black. 0 if a wire is loose. */
export function voltsOf(s: Reading) {
  const { leads, beakers } = s
  if (!leads.red || !leads.black || leads.red === leads.black) return 0
  const red = beakers[leads.red]
  const black = beakers[leads.black]
  if (!red || !black) return 0
  const v = emfOf(s)
  return E0[red.metal] >= E0[black.metal] ? v : -v
}

/** The LED and fan are wired across the cell's own terminals (they work whichever way the meter is clipped). */
export const ledLit = (s: Reading) => s.led && emfOf(s) >= LED_MIN
export const fanSpeed = (s: Reading) => (s.fan ? Math.max(0, emfOf(s) - FAN_MIN) : 0)
/** Current flows only when something is using the cell. */
export const drawing = (s: Reading) => emfOf(s) > 0 && (ledLit(s) || fanSpeed(s) > 0)

export const validRun = (r: ClRun) => r.issues.length === 0 && r.volts > 0

export const useCell = create<ClState>((set, get) => {
  const notify = (key: string, value?: string) => set({ notice: { key, at: Date.now(), value } })
  const addMistake = (m: ClMistake) => {
    const s = get()
    if (s.mistakes.includes(m)) return
    set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const completeMission = (m: MissionId) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, alerts: [...s.alerts, mk(`clM.${m}`, true)] })
    chime(true)
  }
  /** After anything changes: did the LED just light up? */
  const after = () => {
    const s = get()
    if (ledLit(s)) completeMission('led')
  }

  const placeBridge = () => {
    const s = get()
    if (!s.beakers.L || !s.beakers.R) return notify('needBeakers')
    set({ bridgeOn: true, held: null })
    click(0.6)
    notify(s.paperWet ? 'bridgeOn' : 'bridgeDry')
    after()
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
    setZoomOpen: (zoomOpen) => set({ zoomOpen }),
    toggleGoggles: () => set((s) => (s.goggles ? { goggles: false } : { goggles: true, gogglesPutOnAt: Date.now() })),

    clickStrip: (m) => {
      const s = get()
      if (s.held?.kind === 'strip' && s.held.metal === m) return set({ held: null })
      if (s.beakers.L?.metal === m || s.beakers.R?.metal === m) return notify('inUse')
      set({ held: { kind: 'strip', metal: m } })
      notify(s.sanded[m] ? 'holdStripClean' : 'holdStrip')
    },

    clickSandpaper: () => {
      const s = get()
      if (s.held?.kind !== 'strip') return notify('pickStripFirst')
      const m = s.held.metal
      set({ sanded: { ...s.sanded, [m]: true } })
      brush('sand')
      notify('sanded')
    },

    clickBeaker: (side) => {
      const s = get()
      const b = s.beakers[side]
      const h = s.held
      if (h?.kind === 'strip') {
        if (b) return notify('beakerFull')
        if (!s.goggles) addMistake('clNoGoggles')
        set({ beakers: { ...s.beakers, [side]: { metal: h.metal, conc: CONC0, sanded: s.sanded[h.metal], wear: 0 } }, held: null })
        click(0.5)
        notify('placed')
        return after()
      }
      if (h?.kind === 'lead') {
        if (!b) return notify('noStrip')
        set({ leads: { ...s.leads, [h.lead]: side }, held: null })
        click(1)
        notify('clipped')
        return after()
      }
      if (h?.kind === 'bridge') return placeBridge()
      if (!b) notify('beakerEmpty')
    },

    clickPaper: () => {
      const s = get()
      if (s.held?.kind === 'bridge') return set({ held: null })
      if (s.bridgeOn) return notify('bridgeAlready')
      set({ held: { kind: 'bridge' }, paperWet: false })
      notify('holdPaper')
    },

    clickKno3: () => {
      const s = get()
      if (s.held?.kind !== 'bridge') return notify('paperFirst')
      if (!s.goggles) addMistake('clNoGoggles')
      set({ paperWet: true })
      brush('soak')
      notify('soaked')
    },

    clickBridge: () => {
      const s = get()
      if (s.held?.kind === 'bridge') return placeBridge()
      if (s.bridgeOn) {
        // take the bridge off: the circuit breaks
        set({ bridgeOn: false, held: { kind: 'bridge' } })
        click(0.4)
        return notify('bridgeOff')
      }
      notify('paperFirst')
    },

    clickLead: (l) => {
      const s = get()
      if (s.held?.kind === 'lead' && s.held.lead === l) return set({ held: null })
      // clipped: unclip it and hold it
      set({ leads: { ...s.leads, [l]: null }, held: { kind: 'lead', lead: l } })
      click(0.5)
      notify(l === 'red' ? 'holdRed' : 'holdBlack')
    },

    toggleLoad: (k) => {
      const s = get()
      set({ [k]: !s[k] } as Partial<ClState>)
      click(0.7)
      const n = get()
      if (k === 'fan' && n.fan) notify(fanSpeed(n) > 0 ? 'fanOn' : emfOf(n) > 0 ? 'fanWeak' : 'noPower')
      if (k === 'led' && n.led) notify(ledLit(n) ? 'ledOn' : emfOf(n) > 0 ? 'ledWeak' : 'noPower')
      after()
    },

    toggleSeries: () => {
      const s = get()
      if (s.series) {
        set({ series: false })
        click(0.6)
        return notify('seriesOff')
      }
      const { L, R } = s.beakers
      if (!L || !R || !s.bridgeOn || !s.paperWet || L.metal === R.metal) return notify('buildFirst')
      set({ series: true })
      click(1)
      notify('seriesOn')
      after()
    },

    fastForward: () => {
      const s = get()
      if (emfOf(s) <= 0) return notify('buildFirst')
      if (!drawing(s)) return notify('needLoad')
      const { L, R } = s.beakers as { L: Beaker; R: Beaker }
      const posSide: Side = E0[L.metal] > E0[R.metal] ? 'L' : 'R'
      const negSide: Side = posSide === 'L' ? 'R' : 'L'
      const pos = s.beakers[posSide] as Beaker
      const neg = s.beakers[negSide] as Beaker
      // one "hour": a quarter of the positive beaker's ions turn into metal on its strip
      const used = Math.min(pos.conc, 0.25)
      const hours = s.hours + 1
      set({
        hours,
        beakers: {
          ...s.beakers,
          [posSide]: { ...pos, conc: Math.max(0, Math.round((pos.conc - used) * 1000) / 1000) },
          [negSide]: { ...neg, conc: neg.conc + used, wear: Math.min(0.85, neg.wear + 0.2) },
        } as Fresh['beakers'],
      })
      notify('hours', String(hours))
      const n = get()
      if (emfOf(n) < 0.2 && hours >= 3) {
        notify('flat')
        completeMission('flat')
      }
      after()
    },

    record: () => {
      const s = get()
      const { red, black } = s.leads
      if (!red || !black) return notify('connectFirst')
      if (red === black) return notify('sameBeaker')
      const R = s.beakers[red] as Beaker
      const B = s.beakers[black] as Beaker
      const volts = Math.round(voltsOf(s) * 100) / 100 + 0
      const issues: ClMistake[] = []
      const flag = (m: ClMistake) => {
        if (!issues.includes(m)) issues.push(m)
        addMistake(m)
      }
      if (!s.goggles) issues.push('clNoGoggles')
      if (!s.bridgeOn) flag('clNoBridge')
      else if (!s.paperWet) flag('clDryBridge')
      if (!R.sanded || !B.sanded) flag('clDirty')
      if (volts < 0) flag('clSwapped')
      const r: ClRun = {
        id: ++runSeq,
        minus: B.metal,
        plus: R.metal,
        volts,
        sanded: R.sanded && B.sanded,
        bridge: s.bridgeOn ? (s.paperWet ? 'wet' : 'dry') : 'none',
        series: s.series,
        hours: s.hours,
        issues,
      }
      set({ runs: [...s.runs, r] })
      click(0.4)
      notify('recorded', volts.toFixed(2))
      // missions
      const good = get().runs.filter((x) => validRun(x) && !x.series && x.hours === 0)
      if (good.some((x) => x.minus === 'Zn' && x.plus === 'Cu' && x.volts >= 1.0 && x.volts <= 1.2)) completeMission('daniell')
      const vsCu = new Set(good.filter((x) => x.plus === 'Cu').map((x) => x.minus))
      if (vsCu.size >= 3) completeMission('series')
    },

    clickSink: () => {
      const s = get()
      if (!s.beakers.L && !s.beakers.R && !s.bridgeOn) return notify('nothingToEmpty')
      set({
        beakers: { L: null, R: null },
        bridgeOn: false,
        paperWet: false,
        leads: { red: null, black: null },
        series: false,
        hours: 0,
        held: null,
        // used strips go back to the rack: they need cleaning again
        sanded: { Mg: false, Zn: false, Fe: false, Pb: false, Cu: false },
      })
      brush('sand')
      notify('emptied')
    },

    quickHalf: (side, m) => {
      const s = get()
      if (s.beakers[side]) return notify('beakerFull')
      const other = side === 'L' ? s.beakers.R : s.beakers.L
      if (other?.metal === m) return notify('inUse')
      if (!s.goggles) addMistake('clNoGoggles')
      set({
        sanded: { ...s.sanded, [m]: true },
        beakers: { ...s.beakers, [side]: { metal: m, conc: CONC0, sanded: true, wear: 0 } },
        held: null,
      })
      click(0.5)
      after()
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

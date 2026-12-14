import { create } from 'zustand'
import type { ReactionResult } from '../sim/alkali'
import { setMuted } from '../sim/sound'

export type AlkaliView = 'overview' | 'trough' | 'work' | 'reaction' | 'bottles' | 'tile' | 'free'

/** What the student is holding in the 3D lab (hands-on mode). */
export type Held = 'forceps' | 'knife' | 'piece' | 'litmus' | null
export type MetalId = 'Li' | 'Na' | 'K'
export type PickTool = 'forceps' | 'hand'

/**
 * Where the metal piece is right now.
 *  none     – nothing chosen yet
 *  inBottle – bottle chosen and opened, metal still under the oil
 *  onTile   – a lump is on the white tile (not cut yet)
 *  cut      – a small piece has been cut off (still oily)
 *  dried    – piece pressed dry on filter paper
 *  dropped  – piece is in the water
 */
export type PieceStage = 'none' | 'inBottle' | 'onTile' | 'cut' | 'dried' | 'dropped'

/**
 * Safety + method mistakes the Error Engine catches in this lab.
 *  akHand      – picked the metal up with bare hands
 *  akTooBig    – cut a piece bigger than a rice grain
 *  akHotWater  – used hot water (reaction too violent; also not room temperature)
 *  akTooFull   – trough filled almost to the rim (splashes over the side)
 *  akNotDried  – dropped it in without drying off the paraffin oil
 *  akNoGoggles – no goggles when the metal hit the water
 *  akUnfair    – changed the size / water volume / temperature between metals
 *  akExploded  – the piece exploded (result of the mistakes above)
 */
export type AkMistake =
  | 'akHand'
  | 'akTooBig'
  | 'akHotWater'
  | 'akTooFull'
  | 'akNotDried'
  | 'akNoGoggles'
  | 'akUnfair'
  | 'akExploded'

export type AkAlertType = AkMistake | 'akSaved' | 'akEyes'

export interface AkAlert {
  id: number
  type: AkAlertType
  /** e.g. which variables changed for akUnfair: "size,temp" */
  detail?: string
  good?: boolean
}

/** Rules (kept in one place so the guide, alerts and report agree) */
export const RULES = {
  maxSizeMm: 4, // bigger than a rice grain
  maxTempC: 40, // above this the water is "hot"
  maxVolumeL: 4.5, // above this the trough is too full
  fairTempC: 3, // fair test: water temperature may differ by at most this
  fairVolumeL: 0.5, // fair test: water volume may differ by at most this
} as const

/** One go with one metal: everything the student chose, for the Error Engine + report later. */
export interface AlkaliTrial {
  n: number
  metal: MetalId
  tool: PickTool
  sizeMm: number
  dried: boolean
  goggles: boolean
  tempC: number
  volumeL: number
  /** filled in when the reaction has finished */
  result?: ReactionResult
  mistakes: AkMistake[]
  /** for akUnfair: which variables were changed compared with the first metal */
  changed?: ('size' | 'temp' | 'volume')[]
  /** red litmus dipped into the water after this metal reacted */
  litmus?: 'blue' | 'red'
  /** natural variation of this go (0.85–1.15): no two reactions are exactly the same */
  vary: number
}

/** Safe, KSSM-style choices the guide suggests (students may still pick others). */
export const SUGGEST = { volumeL: 3, tempC: 27, sizeMm: 3 } as const
export const LIMITS = {
  volumeL: { min: 0.5, max: 5, step: 0.5 },
  tempC: { min: 20, max: 80, step: 1 },
  sizeMm: { min: 2, max: 12, step: 1 },
} as const
/** Trough holds about 5.5 L when full to the rim. */
export const TROUGH_CAPACITY_L = 5.5

interface AlkaliState {
  view: AlkaliView
  showLabels: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }

  goggles: boolean
  /** Bumped when the goggles go on, to play the "putting on" animation */
  gogglesPutOnAt: number

  /** Water in the trough (0 = empty) and its temperature */
  volumeL: number
  tempC: number
  /** Last fill animation target (the 3D water rises to it) */
  fillId: number

  metal: MetalId | null
  stage: PieceStage
  tool: PickTool | null
  sizeMm: number
  trials: AlkaliTrial[]
  /** true while the piece is reacting on the water */
  reacting: boolean
  soundOn: boolean
  /** mistakes made with the piece now on the bench (reset for each metal) */
  runMistakes: AkMistake[]
  alerts: AkAlert[]
  /** time of the last "hurt" event (alkali in the eyes) → red flash */
  hurtAt: number

  /** hands-on: what is in the student's hand, and how they hold the piece */
  held: Held
  pieceBy: PickTool
  /** temperature set on the hot plate (the beaker water) */
  heaterTempC: number
  /** true while the student holds the beaker to pour */
  pouring: boolean
  tooFullWarned: boolean
  /** when this lab session started (for the report) */
  startedAt: number
  /** step-by-step guide drawer, and which tab it shows */
  panelOpen: boolean
  panelTab: 'guide' | 'results'
  /** true once a metal has reacted in this water (the water is now an alkali) */
  alkaline: boolean
  /** last litmus test, for the strip shown in 3D */
  lastLitmus: { color: 'blue' | 'red'; at: number } | null
  /** student's answer: most → least reactive */
  ranking: MetalId[]
  rankingChecked: boolean

  setView: (v: AlkaliView) => void
  toggleLabels: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void

  toggleGoggles: () => void
  fillTrough: (volumeL: number, tempC: number) => void
  emptyTrough: () => void
  pickMetal: (m: MetalId) => void
  takeOut: (tool: PickTool) => void
  cutPiece: (sizeMm: number) => void
  dryPiece: () => void
  dropPiece: () => void
  finishReaction: (r: ReactionResult) => void
  toggleSound: () => void
  pushAlert: (type: AkAlertType, detail?: string, good?: boolean) => void
  dismissAlert: (id: number) => void
  /** called by the 3D reaction when spray/explosion happens */
  onSplash: (kind: 'spray' | 'explosion') => void
  nextMetal: () => void
  resetAll: () => void

  hold: (h: Exclude<Held, 'piece' | null>) => void
  putDown: () => void
  pickPiece: () => void
  placePiece: (where: 'filter' | 'water') => void
  setHeaterTemp: (t: number) => void
  startPour: () => void
  stopPour: () => void
  pourTick: (dt: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  dipLitmus: () => void
  /** fallback (button): take a strip and dip it in one go */
  testLitmus: () => void
  setRanking: (r: MetalId[]) => void
  checkRanking: () => void
}

const initialRun = {
  goggles: false,
  gogglesPutOnAt: 0,
  volumeL: 0,
  tempC: SUGGEST.tempC,
  fillId: 0,
  metal: null as MetalId | null,
  stage: 'none' as PieceStage,
  tool: null as PickTool | null,
  sizeMm: SUGGEST.sizeMm,
  trials: [] as AlkaliTrial[],
  reacting: false,
  runMistakes: [] as AkMistake[],
  alerts: [] as AkAlert[],
  hurtAt: 0,
  held: null as Held,
  pieceBy: 'forceps' as PickTool,
  heaterTempC: SUGGEST.tempC as number,
  pouring: false,
  tooFullWarned: false,
  alkaline: false,
  lastLitmus: null as { color: 'blue' | 'red'; at: number } | null,
  ranking: [] as MetalId[],
  rankingChecked: false,
}

let alertSeq = 0
const mk = (type: AkAlertType, detail?: string, good?: boolean): AkAlert => ({ id: ++alertSeq, type, detail, good })

export const useAlkali = create<AlkaliState>((set, get) => ({
  view: 'overview',
  showLabels: false,
  zoomRequest: { factor: 1, id: 0 },
  panRequest: { dx: 0, id: 0 },
  soundOn: true,
  startedAt: Date.now(),
  panelOpen: false,
  panelTab: 'guide' as const,
  ...initialRun,

  setView: (view) => set({ view }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),
  zoom: (factor) => set((s) => ({ zoomRequest: { factor, id: s.zoomRequest.id + 1 } })),
  pan: (dx) => set((s) => ({ panRequest: { dx, id: s.panRequest.id + 1 } })),

  toggleGoggles: () =>
    set((s) => (s.goggles ? { goggles: false } : { goggles: true, gogglesPutOnAt: Date.now() })),

  fillTrough: (volumeL, tempC) => {
    // can't change the water while a piece is in it
    if (get().stage === 'dropped') return
    const found: AkAlert[] = []
    if (tempC > RULES.maxTempC) found.push(mk('akHotWater'))
    if (volumeL > RULES.maxVolumeL) found.push(mk('akTooFull'))
    set((s) => ({
      volumeL,
      tempC,
      heaterTempC: tempC,
      alkaline: false,
      fillId: s.fillId + 1,
      view: 'trough',
      tooFullWarned: volumeL > RULES.maxVolumeL,
      alerts: [...s.alerts, ...found],
    }))
  },
  emptyTrough: () => {
    if (get().stage === 'dropped') return
    set((s) => ({ volumeL: 0, fillId: s.fillId + 1, tooFullWarned: false, alkaline: false }))
  },

  pickMetal: (m) => {
    const st = get().stage
    if (st !== 'none' && st !== 'inBottle') return
    set({ metal: m, stage: 'inBottle', tool: null, view: 'bottles' })
  },

  takeOut: (tool) => {
    if (get().stage !== 'inBottle') return
    if (tool === 'hand') {
      set((s) => ({
        stage: 'onTile',
        tool,
        held: null,
        view: 'tile',
        runMistakes: [...s.runMistakes, 'akHand'],
        alerts: [...s.alerts, mk('akHand')],
      }))
      return
    }
    set({ stage: 'onTile', tool, held: null, view: 'tile' })
  },

  cutPiece: (sizeMm) => {
    if (get().stage !== 'onTile') return
    if (sizeMm > RULES.maxSizeMm) {
      set((s) => ({
        stage: 'cut',
        held: null,
        sizeMm,
        runMistakes: [...s.runMistakes, 'akTooBig'],
        alerts: [...s.alerts, mk('akTooBig')],
      }))
      return
    }
    set({ stage: 'cut', sizeMm, held: null })
  },

  dryPiece: () => {
    if (get().stage !== 'cut') return
    set({ stage: 'dried', held: null })
  },

  dropPiece: () => {
    const s = get()
    if ((s.stage !== 'cut' && s.stage !== 'dried') || !s.metal || s.volumeL <= 0) return
    const mistakes: AkMistake[] = [...s.runMistakes]
    if (s.tempC > RULES.maxTempC) mistakes.push('akHotWater')
    if (s.volumeL > RULES.maxVolumeL) mistakes.push('akTooFull')
    if (s.stage !== 'dried') mistakes.push('akNotDried')
    if (!s.goggles) mistakes.push('akNoGoggles')
    // fair test: compare with the first metal tested
    const first = s.trials[0]
    const changed: ('size' | 'temp' | 'volume')[] = []
    if (first) {
      if (first.sizeMm !== s.sizeMm) changed.push('size')
      // poured by hand, so allow a small difference
      if (Math.abs(first.tempC - s.tempC) > RULES.fairTempC) changed.push('temp')
      if (Math.abs(first.volumeL - s.volumeL) > RULES.fairVolumeL) changed.push('volume')
      if (changed.length) mistakes.push('akUnfair')
    }
    const newAlerts: AkAlert[] = []
    if (s.stage !== 'dried') newAlerts.push(mk('akNotDried'))
    if (!s.goggles) newAlerts.push(mk('akNoGoggles'))
    if (changed.length) newAlerts.push(mk('akUnfair', changed.join(',')))
    const trial: AlkaliTrial = {
      vary: 0.85 + Math.random() * 0.3,
      mistakes,
      changed: changed.length ? changed : undefined,
      n: s.trials.length + 1,
      metal: s.metal,
      tool: s.tool ?? 'forceps',
      sizeMm: s.sizeMm,
      dried: s.stage === 'dried',
      goggles: s.goggles,
      tempC: s.tempC,
      volumeL: Math.round(s.volumeL * 10) / 10,
    }
    set({
      stage: 'dropped',
      held: null,
      trials: [...s.trials, trial],
      reacting: true,
      view: 'reaction',
      alerts: [...s.alerts, ...newAlerts],
    })
  },

  finishReaction: (r) =>
    set((s) => ({
      reacting: false,
      alkaline: true,
      trials: s.trials.map((t, i) =>
        i === s.trials.length - 1
          ? { ...t, result: r, mistakes: r.exploded ? [...t.mistakes, 'akExploded' as AkMistake] : t.mistakes }
          : t,
      ),
    })),

  pushAlert: (type, detail, good) => set((s) => ({ alerts: [...s.alerts, mk(type, detail, good)] })),
  dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),

  onSplash: (kind) => {
    const s = get()
    const found: AkAlert[] = []
    if (kind === 'explosion') found.push(mk('akExploded'))
    if (s.goggles) {
      // goggles did their job: say so
      if (kind === 'explosion') found.push(mk('akSaved', undefined, true))
      set({ alerts: [...s.alerts, ...found] })
    } else {
      found.push(mk('akEyes'))
      set({ alerts: [...s.alerts, ...found], hurtAt: Date.now() })
    }
  },

  toggleSound: () =>
    set((s) => {
      setMuted(s.soundOn)
      return { soundOn: !s.soundOn }
    }),

  nextMetal: () => {
    if (get().reacting) return
    set({ metal: null, stage: 'none', tool: null, runMistakes: [], held: null, pieceBy: 'forceps' })
  },

  resetAll: () => {
    if (get().reacting) return
    set({ ...initialRun, view: 'overview', startedAt: Date.now() })
  },

  /* ---------- hands-on actions ---------- */

  hold: (h) => {
    const s = get()
    if (s.held === 'piece' || s.reacting) return
    set({ held: s.held === h ? null : h })
  },

  putDown: () => set({ held: null }),

  pickPiece: () => {
    const s = get()
    if ((s.stage !== 'cut' && s.stage !== 'dried') || s.held === 'piece') return
    if (s.held === 'forceps') {
      set({ held: 'piece', pieceBy: 'forceps', view: s.stage === 'dried' ? 'work' : s.view })
      return
    }
    if (s.held === 'knife' || s.held === 'litmus') return
    // picked up with bare fingers: same mistake as taking it out by hand (counted once)
    const already = s.runMistakes.includes('akHand')
    set({
      held: 'piece',
      pieceBy: 'hand',
      view: s.stage === 'dried' ? 'work' : s.view,
      runMistakes: already ? s.runMistakes : [...s.runMistakes, 'akHand'],
      alerts: [...s.alerts, mk('akHand')],
    })
  },

  placePiece: (where) => {
    const s = get()
    if (s.held !== 'piece') return
    if (where === 'filter') {
      if (s.stage === 'cut') get().dryPiece()
      else set({ held: null })
      return
    }
    if (s.volumeL <= 0) {
      set({ held: null })
      return
    }
    get().dropPiece()
  },

  setHeaterTemp: (t) =>
    set({ heaterTempC: Math.round(Math.min(LIMITS.tempC.max, Math.max(LIMITS.tempC.min, t))) }),

  startPour: () => {
    const s = get()
    if (s.stage === 'dropped' || s.held) return
    const hot = s.heaterTempC > RULES.maxTempC
    set({ pouring: true, alerts: hot ? [...s.alerts, mk('akHotWater')] : s.alerts })
  },

  stopPour: () => {
    if (get().pouring) set((s) => ({ pouring: false, fillId: s.fillId + 1 }))
  },

  pourTick: (dt) => {
    const s = get()
    if (!s.pouring) return
    const add = Math.min(0.9 * dt, TROUGH_CAPACITY_L - s.volumeL)
    if (add <= 0) {
      set({ pouring: false })
      return
    }
    const v = s.volumeL + add
    // mixing: new temperature is the volume-weighted average
    const temp = (s.volumeL * s.tempC + add * s.heaterTempC) / v
    const crossFull = !s.tooFullWarned && v > RULES.maxVolumeL
    set({
      volumeL: v,
      tempC: Math.round(temp),
      tooFullWarned: s.tooFullWarned || crossFull,
      alerts: crossFull ? [...s.alerts, mk('akTooFull')] : s.alerts,
    })
  },

  togglePanel: (open, tab) =>
    set((s) => ({
      panelOpen: open ?? (tab && tab !== s.panelTab ? true : !s.panelOpen),
      panelTab: tab ?? s.panelTab,
    })),

  dipLitmus: () => {
    const s = get()
    if (s.held !== 'litmus' || s.volumeL <= 0 || s.reacting) return
    const color = s.alkaline ? ('blue' as const) : ('red' as const)
    const last = s.trials.at(-1)
    // the result belongs to the metal that just reacted in this water
    const trials =
      s.stage === 'dropped' && last?.result && !last.litmus
        ? s.trials.map((t, i) => (i === s.trials.length - 1 ? { ...t, litmus: color } : t))
        : s.trials
    set({ held: null, lastLitmus: { color, at: Date.now() }, trials })
  },

  testLitmus: () => {
    const s = get()
    if (s.held || s.volumeL <= 0 || s.reacting) return
    set({ held: 'litmus' })
    get().dipLitmus()
  },

  setRanking: (r) => set({ ranking: r, rankingChecked: false }),
  checkRanking: () => set({ rankingChecked: true }),
}))

/** Water height (scene units) inside the trough for a volume. */
export function waterHeightFor(volumeL: number, troughInnerH: number) {
  return (Math.min(volumeL, TROUGH_CAPACITY_L) / TROUGH_CAPACITY_L) * troughInnerH
}

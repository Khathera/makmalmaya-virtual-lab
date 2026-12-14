import { create } from 'zustand'
import type { ReactionResult } from '../sim/alkali'
import { setMuted } from '../sim/sound'

export type AlkaliView = 'overview' | 'trough' | 'reaction' | 'bottles' | 'tile' | 'free'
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
  nextMetal: () => void
  resetAll: () => void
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
}

export const useAlkali = create<AlkaliState>((set, get) => ({
  view: 'overview',
  showLabels: true,
  zoomRequest: { factor: 1, id: 0 },
  panRequest: { dx: 0, id: 0 },
  soundOn: true,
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
    set((s) => ({ volumeL, tempC, fillId: s.fillId + 1, view: 'trough' }))
  },
  emptyTrough: () => {
    if (get().stage === 'dropped') return
    set((s) => ({ volumeL: 0, fillId: s.fillId + 1 }))
  },

  pickMetal: (m) => {
    const st = get().stage
    if (st !== 'none' && st !== 'inBottle') return
    set({ metal: m, stage: 'inBottle', tool: null, view: 'bottles' })
  },

  takeOut: (tool) => {
    if (get().stage !== 'inBottle') return
    set({ stage: 'onTile', tool, view: 'tile' })
  },

  cutPiece: (sizeMm) => {
    if (get().stage !== 'onTile') return
    set({ stage: 'cut', sizeMm })
  },

  dryPiece: () => {
    if (get().stage !== 'cut') return
    set({ stage: 'dried' })
  },

  dropPiece: () => {
    const s = get()
    if ((s.stage !== 'cut' && s.stage !== 'dried') || !s.metal || s.volumeL <= 0) return
    const trial: AlkaliTrial = {
      n: s.trials.length + 1,
      metal: s.metal,
      tool: s.tool ?? 'forceps',
      sizeMm: s.sizeMm,
      dried: s.stage === 'dried',
      goggles: s.goggles,
      tempC: s.tempC,
      volumeL: s.volumeL,
    }
    set({ stage: 'dropped', trials: [...s.trials, trial], reacting: true, view: 'reaction' })
  },

  finishReaction: (r) =>
    set((s) => ({
      reacting: false,
      trials: s.trials.map((t, i) => (i === s.trials.length - 1 ? { ...t, result: r } : t)),
    })),

  toggleSound: () =>
    set((s) => {
      setMuted(s.soundOn)
      return { soundOn: !s.soundOn }
    }),

  nextMetal: () => {
    if (get().reacting) return
    set({ metal: null, stage: 'none', tool: null })
  },

  resetAll: () => {
    if (get().reacting) return
    set({ ...initialRun, view: 'overview' })
  },
}))

/** Water height (scene units) inside the trough for a volume. */
export function waterHeightFor(volumeL: number, troughInnerH: number) {
  return (Math.min(volumeL, TROUGH_CAPACITY_L) / TROUGH_CAPACITY_L) * troughInnerH
}

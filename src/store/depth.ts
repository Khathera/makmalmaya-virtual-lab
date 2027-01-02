import { create } from 'zustand'
import { chime, click, fanfare, plop, pour, setMuted, twinkle } from '../sim/sound'
import { DEPTHS_NEEDED,
  apparentDepth,
  CANDIDATE_N,
  DEPTH_MAX,
  FISH_TO_WIN,
  MYSTERY_CHOICES,
  starsFor,
  DEPTH_MIN,
  DEPTH_STEP,
  fitN,
  JAR_H,
  N,
  PARALLAX_TOL,
  SETTLE_MS,
  type Angle,
  type Candidate,
  type Liquid,
  type MissionId,
} from '../sim/depth'

export type RdView = 'overview' | 'close' | 'free' | 'top'

/**
 * Mistakes the Error Engine catches in this lab.
 *  rdParallax – the search pin is not where the image is: parallax was not removed
 *  rdAngle    – the student looked from the side, not straight down: the image looks too shallow
 *  rdRipples  – recorded while the liquid was still moving after pouring
 */
export type RdMistake = 'rdParallax' | 'rdAngle' | 'rdRipples'
export type RdAlertType = RdMistake | `rdM.${MissionId}`

export interface RdAlert {
  id: number
  type: RdAlertType
  good?: boolean
}

export interface RdRun {
  id: number
  liquid: Liquid
  /** real depth and apparent depth (cm) */
  H: number
  h: number
  n: number
  angle: Angle
  stars: number
  issues: RdMistake[]
}

let seq = 0
const randomPin = () => Math.round((11 + Math.random() * 8) * 10) / 10
let runSeq = 0
const mk = (type: RdAlertType, good?: boolean): RdAlert => ({ id: ++seq, type, good })

const freshRun = () => ({
  startedAt: Date.now(),
  liquid: 'water' as Liquid,
  /** what the mystery liquid really is this time */
  mysteryIs: MYSTERY_CHOICES[Math.floor(Math.random() * MYSTERY_CHOICES.length)] as Candidate,
  guessed: null as Candidate | null,
  /** depth of liquid in the jar (cm) */
  depth: 0,
  pouredAt: 0,
  /** search pin height above the bottom of the jar (cm): starts somewhere new every time */
  pin: randomPin(),
  angle: 0 as Angle,
  rays: false,
  eyeOpen: false,
  /** the ruler-reading card */
  readOpen: false,
  /** the first "try to catch a fish" round has been played */
  fishWarm: false,
  fishOpen: false,
  fishHits: 0,
  /** for the star burst and the confetti */
  lastStars: null as { stars: number; at: number } | null,
  celebrateAt: 0,
  runs: [] as RdRun[],
  missions: { five: false, n: false, liquid: false, mystery: false, fish: false } as Record<MissionId, boolean>,
  mistakes: [] as RdMistake[],
  alerts: [] as RdAlert[],
  notice: null as { key: string; at: number; value?: string } | null,
})

type Fresh = ReturnType<typeof freshRun>

interface RdState extends Fresh {
  view: RdView
  showLabels: boolean
  soundOn: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: RdView) => void
  toggleLabels: () => void
  toggleSound: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void
  setLiquid: (l: Liquid) => void
  changeDepth: (dir: 1 | -1) => void
  movePin: (dcm: number) => void
  setPin: (cm: number) => void
  /** pour in (1) or drain out (-1) one step, quietly: the jug / tap plays its own sound */
  pourStep: (dir: 1 | -1) => boolean
  openRead: (open: boolean) => void
  warmDone: () => void
  setAngle: (a: Angle) => void
  toggleRays: () => void
  openEye: (open: boolean) => void
  openFish: (open: boolean) => void
  fishCaught: () => void
  guessMystery: (c: Candidate) => void
  /** reading = where the student read the pin on the ruler (cm); true if it was accepted */
  record: (reading?: number) => boolean
  /** test helper: put the pin exactly on the image (plus an error in cm) */
  testAlign: (err?: number) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

export const goodRun = (r: RdRun) => r.issues.length === 0
/** the liquid's real refractive index (the mystery one is hidden from the student) */
export const nOf = (s: Pick<Fresh, 'liquid' | 'mysteryIs'>) => (s.liquid === 'mystery' ? CANDIDATE_N[s.mysteryIs] : N[s.liquid])
/** where the image is, as a height above the tank's bottom (cm) */
export const imageHeight = (s: Pick<Fresh, 'depth' | 'liquid' | 'angle' | 'mysteryIs'>) => s.depth - apparentDepth(s.depth, nOf(s), s.angle)
/** levels open one after another: water → cooking oil → mystery */
export const unlocked = (s: Pick<Fresh, 'missions'>, l: Liquid) => (l === 'water' ? true : l === 'oil' ? s.missions.n : s.missions.liquid)
export const totalStars = (runs: RdRun[]) => runs.reduce((a, r) => a + r.stars, 0)
export const settling = (s: Pick<Fresh, 'pouredAt'>) => Date.now() - s.pouredAt < SETTLE_MS

/** n from the student's good runs with one liquid (DEPTHS_NEEDED or more depths) */
export function nFrom(runs: RdRun[], liquid: Liquid) {
  const good = runs.filter((r) => r.liquid === liquid && goodRun(r))
  if (new Set(good.map((r) => r.H)).size < DEPTHS_NEEDED) return null
  return fitN(good.map((r) => ({ H: r.H, h: r.h })))
}

export const useDepth = create<RdState>((set, get) => {
  const notify = (key: string, value?: string) => set({ notice: { key, at: Date.now(), value } })
  const addMistake = (m: RdMistake) => {
    const s = get()
    if (s.mistakes.includes(m)) return
    set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const completeMission = (m: MissionId) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, celebrateAt: Date.now() })
    notify('missionDone', m)
    if (m === 'five') chime(true)
    else fanfare()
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

    setLiquid: (liquid) => {
      const s = get()
      if (s.liquid === liquid) return
      if (!unlocked(s, liquid)) return notify(`locked.${liquid}`)
      // a new liquid needs a clean tank
      set({ liquid, depth: 0, pouredAt: 0 })
      if (s.depth > 0) pour(600)
      click(0.5)
      notify(`liquid.${liquid}`)
    },

    changeDepth: (dir) => {
      const s = get()
      const depth = Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, s.depth + dir * DEPTH_STEP))
      if (depth === s.depth) return notify(dir > 0 ? 'full' : 'empty')
      set({ depth, pouredAt: Date.now() })
      pour(dir > 0 ? 900 : 600)
      window.setTimeout(() => plop(false), 700)
      notify(dir > 0 ? 'poured' : 'removed', String(depth))
    },

    setPin: (cm) => {
      const pin = Math.round(Math.min(JAR_H, Math.max(0, cm)) * 10) / 10
      if (pin !== get().pin) set({ pin })
    },

    pourStep: (dir) => {
      const s = get()
      const depth = Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, s.depth + dir * DEPTH_STEP))
      if (depth === s.depth) {
        notify(dir > 0 ? 'full' : 'empty')
        return false
      }
      set({ depth, pouredAt: Date.now() })
      notify(dir > 0 ? 'poured' : 'removed', String(depth))
      return true
    },

    openRead: (readOpen) => {
      const s = get()
      if (readOpen && s.depth <= 0) return notify('pourFirst')
      if (readOpen && s.pin >= s.depth) return notify('pinInLiquid')
      set({ readOpen })
    },
    warmDone: () => set({ fishWarm: true, fishOpen: false }),

    movePin: (d) => {
      const s = get()
      const pin = Math.round(Math.min(JAR_H, Math.max(0, s.pin + d)) * 10) / 10
      set({ pin })
      if (Math.abs(d) >= 1) click(0.3)
    },

    setAngle: (angle) => set({ angle }),
    toggleRays: () => set((s) => ({ rays: !s.rays })),
    openEye: (eyeOpen) => set({ eyeOpen }),
    openFish: (fishOpen) => set({ fishOpen }),
    fishCaught: () => {
      const hits = get().fishHits + 1
      set({ fishHits: hits })
      if (hits >= FISH_TO_WIN) completeMission('fish')
    },

    guessMystery: (c) => {
      const s = get()
      set({ guessed: c })
      if (c === s.mysteryIs) {
        completeMission('mystery')
        return notify('rightGuess')
      }
      click(0.5)
      notify('wrongGuess')
    },

    record: (reading) => {
      const s = get()
      if (s.depth <= 0) return (notify('pourFirst'), false)
      if (reading !== undefined && Math.abs(reading - s.pin) > 0.15) return (notify('misread'), false)
      const h = Math.round((s.depth - s.pin) * 10) / 10
      if (h <= 0 || h > s.depth) return (notify('pinInLiquid'), false)
      const issues: RdMistake[] = []
      const flag = (m: RdMistake) => {
        if (!issues.includes(m)) issues.push(m)
        addMistake(m)
      }
      if (settling(s)) flag('rdRipples')
      if (s.angle !== 0) flag('rdAngle')
      if (Math.abs(s.pin - imageHeight(s)) > PARALLAX_TOL) flag('rdParallax')
      const stars = starsFor(s.pin - imageHeight(s), issues.length === 0)
      const r: RdRun = { id: ++runSeq, liquid: s.liquid, H: s.depth, h, n: Math.round((s.depth / h) * 100) / 100, angle: s.angle, stars, issues }
      const runs = [...s.runs, r]
      set({ runs, lastStars: { stars, at: Date.now() }, pin: randomPin() })
      twinkle(stars)
      notify('recorded', `${h.toFixed(1)}`)
      const water = runs.filter((x) => x.liquid === 'water' && goodRun(x))
      if (new Set(water.map((x) => x.H)).size >= DEPTHS_NEEDED) {
        completeMission('five')
        const fit = nFrom(runs, 'water')
        if (fit && Math.abs(fit.n - N.water) / N.water <= 0.05) completeMission('n')
      }
      if (nFrom(runs, 'oil')) completeMission('liquid')
      return true
    },

    testAlign: (err = 0) => {
      const s = get()
      set({ pin: Math.round((imageHeight(s) + err) * 10) / 10, pouredAt: 0 })
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), mysteryIs: MYSTERY_CHOICES[Math.floor(Math.random() * MYSTERY_CHOICES.length)], view: 'overview' }),
  }
})

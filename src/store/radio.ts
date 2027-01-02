import { create } from 'zustand'
import { chime, click, fanfare, setMuted, twinkle } from '../sim/sound'
import {
  ALPHA_RANGE,
  BACKGROUND_RATE,
  COUNT_SECONDS,
  D_MAX,
  D_MIN,
  HALF_LIFE,
  ISOTOPES,
  NEED,
  mysteryCount,
  poisson,
  sourceRate,
  SPEED,
  starsForTries,
  STOPPED_BY,
  type Isotope,
  type RaMission,
  type Ray,
  type Shield,
  type Source,
} from '../sim/radio'

export type RaView = 'overview' | 'close' | 'free'

/**
 * Mistakes the Error Engine catches in this lab.
 *  raHand       – touched a radioactive source with bare hands instead of tongs
 *  raBackground – forgot to take away the background count
 *  raDistance   – compared shields with the counter at a different distance (not a fair test)
 */
export type RaMistake = 'raHand' | 'raBackground' | 'raDistance'
export type RaAlertType = RaMistake | `raM.${RaMission}`

export interface RaAlert {
  id: number
  type: RaAlertType
  good?: boolean
}

export interface RaRun {
  id: number
  source: Ray
  shield: Shield
  /** distance from the source (cm) */
  d: number
  count: number
  background: number
  corrected: number
  stars: number
}

export interface MysteryLog {
  /** lab time (s) in the middle of the count */
  t: number
  count: number
  corrected: number
}

/** how long (real ms) a 10 s count takes on screen */
export const COUNT_MS = 2600

let seq = 0
let runSeq = 0
const mk = (type: RaAlertType, good?: boolean): RaAlert => ({ id: ++seq, type, good })
/** the mystery sample gets weaker further away (full strength up to 4 cm) */
const near = (d: number) => Math.min(1, (4 / d) ** 2)
const randomIsotope = () => ISOTOPES[Math.floor(Math.random() * ISOTOPES.length)] as Isotope

const freshRun = () => ({
  startedAt: Date.now(),
  /** the guesses before the lab starts: which shield stops each ray */
  guess: { alpha: null, beta: null, gamma: null } as Record<Ray, Shield | null>,
  guessDone: false,
  /** holding the tongs */
  tongs: false,
  /** the source in the holder */
  source: null as Source,
  shield: 'none' as Shield,
  /** the counter's distance from the source (cm) */
  dist: 10,
  /** a count in progress: when it started and what it will show */
  counting: null as { at: number; value: number; ms: number; t0: number } | null,
  /** the last finished count, shown on the counter */
  display: null as number | null,
  background: null as number | null,
  /** the "work out the corrected count" card, for the last count */
  readOpen: false,
  pending: null as { count: number; tries: number } | null,
  /** asking which shield stopped the ray, once the readings for it are done */
  askRay: null as Ray | null,
  runs: [] as RaRun[],
  mystery: { iso: randomIsotope(), running: false, t: 0, logs: [] as MysteryLog[], guessed: null as Isotope | null },
  badgeOpen: false,
  missions: { bg: false, alpha: false, beta: false, gamma: false, mystery: false } as Record<RaMission, boolean>,
  mistakes: [] as RaMistake[],
  alerts: [] as RaAlert[],
  notice: null as { key: string; at: number; value?: string } | null,
  lastStars: null as { stars: number; at: number } | null,
  celebrateAt: 0,
})

type Fresh = ReturnType<typeof freshRun>

interface RaState extends Fresh {
  view: RaView
  showLabels: boolean
  soundOn: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: RaView) => void
  toggleLabels: () => void
  toggleSound: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void

  setGuess: (r: Ray, s: Shield) => void
  finishGuess: () => void
  toggleTongs: () => void
  /** click a source in the lead box (needs the tongs) */
  takeSource: (s: Exclude<Source, null>) => void
  /** click the source in the holder: put it back */
  returnSource: () => void
  /** click a shield: it goes in front of the source, or back to the tray */
  toggleShield: (s: Shield) => void
  setDist: (cm: number) => void
  startCount: () => void
  /** the student's corrected count (count − background); true if right */
  submitCorrected: (value: number) => boolean
  closeRead: () => void
  answer: (s: Shield) => void
  startClock: () => void
  pauseClock: () => void
  /** start the mystery sample again from time 0 */
  resetMystery: () => void
  /** advance the mystery stopwatch by real seconds (called every frame) */
  tickClock: (dt: number) => void
  guessIsotope: (i: Isotope) => void
  closeBadge: () => void
  /** what the counter hears right now (counts per second), for the clicks */
  liveRate: () => number
  dismissAlert: (id: number) => void
  resetAll: () => void
}

/** the readings that count for a ray's level: all at the same distance as the first "nothing in the way" one */
export function levelReadings(runs: RaRun[], ray: Ray) {
  const mine = runs.filter((r) => r.source === ray)
  const base = mine.find((r) => r.shield === 'none' && r.corrected >= 10)
  if (!base) return { base: null, got: [] as Shield[] }
  const got = new Set<Shield>(['none'])
  for (const r of mine) if (r.shield !== 'none' && Math.abs(r.d - base.d) < 0.6) got.add(r.shield)
  return { base, got: [...got] }
}

/** levels open one after another: background → α → β → γ → mystery */
export const unlocked = (s: Pick<Fresh, 'missions'>, src: Exclude<Source, null>) =>
  src === 'alpha' ? s.missions.bg : src === 'beta' ? s.missions.alpha : src === 'gamma' ? s.missions.beta : s.missions.gamma
export const totalStars = (runs: RaRun[]) => runs.reduce((a, r) => a + r.stars, 0)

export const useRadio = create<RaState>((set, get) => {
  const notify = (key: string, value?: string) => set({ notice: { key, at: Date.now(), value } })
  const addMistake = (m: RaMistake) => {
    const s = get()
    if (!s.mistakes.includes(m)) set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, mk(m)] })
  }
  const completeMission = (m: RaMission) => {
    const s = get()
    if (s.missions[m]) return
    set({ missions: { ...s.missions, [m]: true }, celebrateAt: Date.now() })
    notify('missionDone', m)
    if (m === 'bg') chime(true)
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

    setGuess: (r, sh) => set((s) => ({ guess: { ...s.guess, [r]: sh } })),
    finishGuess: () => {
      set({ guessDone: true })
      notify('measureBg')
    },

    toggleTongs: () => {
      click(0.4)
      set((s) => ({ tongs: !s.tongs }))
    },

    takeSource: (src) => {
      const s = get()
      if (!s.tongs) {
        addMistake('raHand')
        return notify('useTongs')
      }
      if (!unlocked(s, src)) return notify(`locked.${src}`)
      if (s.counting) return
      click(0.5)
      const patch: Partial<Fresh> = { source: src, display: null }
      if (src === 'mystery') patch.mystery = { ...s.mystery, running: false, t: 0, logs: [] }
      set(patch)
      notify(`placed.${src}`)
    },

    returnSource: () => {
      const s = get()
      if (!s.source || s.counting) return
      if (!s.tongs) {
        addMistake('raHand')
        return notify('useTongs')
      }
      click(0.5)
      set({ source: null, display: null, mystery: { ...s.mystery, running: false } })
      notify('returned')
    },

    toggleShield: (sh) => {
      const s = get()
      if (s.counting) return
      click(0.4)
      set({ shield: s.shield === sh ? 'none' : sh, display: null })
    },

    setDist: (cm) => {
      const d = Math.round(Math.min(D_MAX, Math.max(D_MIN, cm)) * 2) / 2
      if (d !== get().dist) set({ dist: d, display: null })
    },

    startCount: () => {
      const s = get()
      if (s.counting || s.readOpen) return
      if (s.source && s.source !== 'mystery' && s.background === null) return notify('bgFirst')
      const bgMean = BACKGROUND_RATE * COUNT_SECONDS
      let value: number
      if (s.source === 'mystery') {
        if (!s.mystery.running) return notify('startClock')
        value = poisson(bgMean + mysteryCount(s.mystery.iso, s.mystery.t + COUNT_SECONDS / 2) * near(s.dist))
      } else value = poisson(bgMean + sourceRate(s.source, s.shield, s.dist) * COUNT_SECONDS)
      // a mystery count is 10 s on the (fast) stopwatch; the others just take a moment
      const ms = s.source === 'mystery' ? (COUNT_SECONDS / SPEED) * 1000 : COUNT_MS
      const t0 = s.mystery.t
      set({ counting: { at: Date.now(), value, ms, t0 }, display: null })
      window.setTimeout(() => {
        const now = get()
        if (!now.counting) return
        set({ counting: null, display: value })
        click(0.8)
        if (!now.source) {
          // no source: this is the background
          set({ background: value })
          notify('bgDone', String(value))
          return completeMission('bg')
        }
        if (now.source === 'mystery') {
          const bg = now.background ?? 5
          const t = Math.round(t0 + COUNT_SECONDS / 2)
          set({ mystery: { ...now.mystery, logs: [...now.mystery.logs, { t: Math.max(0, t), count: value, corrected: Math.max(0, value - bg) }] } })
          return notify('logged', String(Math.max(0, value - bg)))
        }
        set({ readOpen: true, pending: { count: value, tries: 0 } })
      }, ms)
    },

    submitCorrected: (v) => {
      const s = get()
      if (!s.pending || !s.source || s.source === 'mystery') return false
      const bg = s.background ?? 0
      const right = s.pending.count - bg
      if (Math.round(v) !== right) {
        if (Math.round(v) === s.pending.count && bg > 0) {
          addMistake('raBackground')
          notify('subtractBg')
        } else notify('wrongSum')
        set({ pending: { ...s.pending, tries: s.pending.tries + 1 } })
        return false
      }
      const stars = starsForTries(s.pending.tries)
      const ray = s.source
      const r: RaRun = { id: ++runSeq, source: ray, shield: s.shield, d: s.dist, count: s.pending.count, background: bg, corrected: right, stars }
      const runs = [...s.runs, r]
      set({ runs, lastStars: { stars, at: Date.now() } })
      twinkle(stars)
      // what does this reading mean for the level?
      if (ray === 'alpha' && s.shield === 'none' && s.dist > ALPHA_RANGE) notify('alphaFar')
      else if (s.shield !== 'none') {
        const base = runs.find((x) => x.source === ray && x.shield === 'none' && x.corrected >= 10)
        if (!base) notify('noneFirst')
        else if (Math.abs(base.d - s.dist) >= 0.6) {
          addMistake('raDistance')
          notify('sameDistance', String(base.d))
        } else notify('recorded', String(right))
      } else notify('recorded', String(right))
      const { got } = levelReadings(runs, ray)
      if (!s.missions[ray] && NEED[ray].every((n) => got.includes(n))) set({ askRay: ray })
      return true
    },

    closeRead: () => set({ readOpen: false, pending: null }),

    answer: (sh) => {
      const s = get()
      if (!s.askRay) return
      if (sh === STOPPED_BY[s.askRay]) {
        const ray = s.askRay
        set({ askRay: null })
        completeMission(ray)
      } else {
        click(0.5)
        notify('wrongShield')
      }
    },

    startClock: () => {
      const s = get()
      if (s.source !== 'mystery') return
      if (s.background === null) return notify('bgFirst')
      set({ mystery: { ...s.mystery, running: true } })
      notify('clockOn')
    },

    pauseClock: () => {
      const s = get()
      if (s.counting) return
      set({ mystery: { ...s.mystery, running: false } })
      notify('clockPaused')
    },

    resetMystery: () => {
      const s = get()
      if (s.counting) return
      set({ mystery: { ...s.mystery, running: false, t: 0, logs: [], guessed: null }, display: null })
      notify('clockReset')
    },

    tickClock: (dt) => {
      const s = get()
      if (!s.mystery.running) return
      const t = s.mystery.t + dt * SPEED
      // after 6 half-lives it's too quiet to measure: stop the clock
      if (t > HALF_LIFE[s.mystery.iso] * 6) return set({ mystery: { ...s.mystery, running: false, t } })
      set({ mystery: { ...s.mystery, t } })
    },

    guessIsotope: (iso) => {
      const s = get()
      set({ mystery: { ...s.mystery, guessed: iso } })
      if (iso === s.mystery.iso) {
        completeMission('mystery')
        set({ badgeOpen: true })
      } else {
        click(0.5)
        notify('wrongIsotope')
      }
    },
    closeBadge: () => set({ badgeOpen: false }),

    liveRate: () => {
      const s = get()
      if (s.source === 'mystery')
        return BACKGROUND_RATE + (mysteryCount(s.mystery.iso, s.mystery.t) / COUNT_SECONDS) * near(s.dist)
      return BACKGROUND_RATE + sourceRate(s.source, s.shield, s.dist)
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

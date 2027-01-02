import { create } from 'zustand'
import { chime, click, fanfare, plop, setMuted, twinkle } from '../sim/sound'
import {
  ANSWER,
  D_MAX,
  D_MIN,
  lampHeat,
  PS_LEVELS,
  rates,
  SETTLE_LAB_S,
  SPEED,
  SPOONS_MAX,
  T_MAX,
  T_MIN,
  T_STEP,
  GH_DAYS,
  GH_START,
  GH_TARGET,
  ghDay,
  type Filter,
  type GhProblem,
  type GhSettings,
  type PsLevel,
} from '../sim/photo'

export type PsView = 'overview' | 'close' | 'free'

/**
 * Mistakes the Error Engine catches in this lab.
 *  psRush – counted before the bubbling had settled after a change
 *  psFair – changed something else as well (not a fair test)
 *  psHeat – the lamp was close with no heat shield, so the water got warmer too
 */
export type PsMistake = 'psRush' | 'psFair' | 'psHeat'

export interface PsAlert {
  id: number
  type: PsMistake
}

export interface GhRun {
  id: number
  settings: GhSettings
  height: number
  problems: GhProblem[]
  win: boolean
}

export interface PsRun {
  id: number
  /** the level this count was for */
  level: PsLevel
  d: number
  spoons: number
  /** the water bath setting and the real water temperature */
  bath: number
  water: number
  filter: Filter
  shield: boolean
  bubbles: number
  stars: number
  issues: PsMistake[]
  /** counts towards the level (settled, fair, no heat problem) */
  ok: boolean
}

/** bubbles counted in a minute: close to the true rate, with a little natural wobble (about ±8 %) */
function countBubbles(mean: number) {
  if (mean <= 0.3) return 0
  const u = 1 - Math.random()
  const v = Math.random()
  const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  return Math.max(0, Math.round(mean + g * (0.08 * mean + 0.4)))
}

/** how long (real ms) a one-minute count takes */
export const COUNT_MS = (60 / SPEED) * 1000

let seq = 0
let runSeq = 0

const freshRun = () => ({
  startedAt: Date.now(),
  /** before the lab: which light colour will give the fewest bubbles? */
  guess: null as Filter | null,
  guessDone: false,
  d: 30,
  shield: true,
  spoons: 1,
  bath: 25,
  filter: 'white' as Filter,
  /** the real water temperature: follows the bath, plus heat from a close lamp with no shield */
  water: 25,
  /** when the last change happened (ms), for settling */
  changedAt: 0,
  counting: null as { at: number; value: number } | null,
  /** the last count on the tally counter */
  display: null as number | null,
  runs: [] as PsRun[],
  askLevel: null as PsLevel | null,
  missions: { light: false, co2: false, temp: false, colour: false } as Record<PsLevel, boolean>,
  mistakes: [] as PsMistake[],
  alerts: [] as PsAlert[],
  notice: null as { key: string; at: number; value?: string } | null,
  lastStars: null as { stars: number; at: number } | null,
  celebrateAt: 0,
  zoomOpen: false,
  /** Level 5: the greenhouse */
  gh: {
    open: false,
    settings: { light: 60, water: 2, co2: 'normal', temp: 28 } as GhSettings,
    running: false,
    day: 0,
    height: GH_START,
    problems: [] as GhProblem[],
    result: null as GhRun | null,
    runs: [] as GhRun[],
  },
  greenDone: false,
  zoomLevel: 1 as 1 | 2,
  badgeOpen: false,
})

type Fresh = ReturnType<typeof freshRun>

interface PsState extends Fresh {
  view: PsView
  showLabels: boolean
  soundOn: boolean
  zoomRequest: { factor: number; id: number }
  panRequest: { dx: number; id: number }
  panelOpen: boolean
  panelTab: 'guide' | 'results'

  setView: (v: PsView) => void
  toggleLabels: () => void
  toggleSound: () => void
  zoom: (factor: number) => void
  pan: (dx: number) => void
  togglePanel: (open?: boolean, tab?: 'guide' | 'results') => void

  setGuess: (f: Filter) => void
  finishGuess: () => void
  setDist: (cm: number) => void
  toggleShield: () => void
  addSpoon: () => void
  freshWater: () => void
  warmer: () => void
  cooler: () => void
  setFilter: (f: Filter) => void
  startCount: () => void
  answer: (choice: string) => void
  openZoom: (open: boolean) => void
  setZoomLevel: (l: 1 | 2) => void
  closeBadge: () => void
  openGreenhouse: (open: boolean) => void
  setGh: (patch: Partial<GhSettings>) => void
  growGh: () => void
  /** advance the water temperature (real seconds) */
  tick: (dt: number) => void
  dismissAlert: (id: number) => void
  resetAll: () => void
}

/** the level being worked on: the first one not done yet */
export const currentLevel = (s: Pick<Fresh, 'missions'>): PsLevel | null => PS_LEVELS.find((l) => !s.missions[l]) ?? null
export const unlockedLevel = (s: Pick<Fresh, 'missions'>, l: PsLevel) => {
  const i = PS_LEVELS.indexOf(l)
  return i === 0 || s.missions[PS_LEVELS[i - 1]]
}
export const totalStars = (runs: PsRun[]) => runs.reduce((a, r) => a + r.stars, 0)
/** bubbles a minute right now (what the plant is really doing) */
export const liveRate = (s: Pick<Fresh, 'd' | 'filter' | 'spoons' | 'water'>) => rates(s.d, s.filter, s.spoons, s.water).bubbles
export const settling = (s: Pick<Fresh, 'changedAt'>) => Date.now() - s.changedAt < (SETTLE_LAB_S / SPEED) * 1000
/** the water is still warming up or cooling down to the bath temperature (with the shield in, no lamp heat) */
export const warmingUp = (s: Pick<Fresh, 'water' | 'bath' | 'shield'>) => s.shield && Math.abs(s.water - s.bath) > 1.5

/** the variable each level changes (everything else must stay the same) */
const KEY: Record<PsLevel, 'd' | 'spoons' | 'bath' | 'filter'> = { light: 'd', co2: 'spoons', temp: 'bath', colour: 'filter' }
const CONTROLS: (keyof Pick<PsRun, 'd' | 'spoons' | 'bath' | 'filter'>)[] = ['d', 'spoons', 'bath', 'filter']

/** the good readings for a level, and how many different values of its variable they cover */
export function levelProgress(runs: PsRun[], level: PsLevel) {
  const good = runs.filter((r) => r.level === level && r.ok)
  const values = new Set(good.map((r) => r[KEY[level]]))
  return { good, values: [...values] }
}

/** how many more good counts (with a new value) a level still needs: 2 per level */
export function toGo(runs: PsRun[], level: PsLevel) {
  const { good, values } = levelProgress(runs, level)
  if (level === 'temp') {
    // one cool (30 °C or below) and one hot (40 °C or above)
    return (good.some((r) => r.bath <= 30) ? 0 : 1) + (good.some((r) => r.bath >= 40) ? 0 : 1)
  }
  if (level === 'colour') return Math.max(2 - values.length, values.includes('green') ? 0 : 1)
  return Math.max(0, 2 - values.length)
}

/** what a level needs before its question */
export function levelReady(runs: PsRun[], level: PsLevel) {
  return toGo(runs, level) === 0
}

export const usePhoto = create<PsState>((set, get) => {
  const notify = (key: string, value?: string) => set({ notice: { key, at: Date.now(), value } })
  const addMistake = (m: PsMistake) => {
    const s = get()
    if (!s.mistakes.includes(m)) set({ mistakes: [...s.mistakes, m], alerts: [...s.alerts, { id: ++seq, type: m }] })
  }
  const changed = (patch: Partial<Fresh>) => set({ ...patch, changedAt: Date.now(), display: null })
  const busy = () => !!get().counting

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

    setGuess: (guess) => set({ guess }),
    finishGuess: () => {
      set({ guessDone: true, changedAt: Date.now() })
      notify('start')
    },

    setDist: (cm) => {
      if (busy()) return
      const d = Math.round(Math.min(D_MAX, Math.max(D_MIN, cm)))
      if (d !== get().d) changed({ d })
    },
    toggleShield: () => {
      if (busy()) return
      click(0.4)
      const shield = !get().shield
      changed({ shield })
      notify(shield ? 'shieldIn' : 'shieldOut')
    },
    addSpoon: () => {
      if (busy()) return
      const s = get()
      if (s.spoons >= SPOONS_MAX) return notify('spoonsMax')
      plop(true)
      changed({ spoons: s.spoons + 1 })
      notify('spoon', String(s.spoons + 1))
    },
    freshWater: () => {
      if (busy()) return
      plop(false)
      changed({ spoons: 0 })
      notify('fresh')
    },
    warmer: () => {
      if (busy()) return
      const s = get()
      if (s.bath >= T_MAX) return notify('tMax')
      click(0.4)
      changed({ bath: s.bath + T_STEP })
      notify('bath', String(s.bath + T_STEP))
    },
    cooler: () => {
      if (busy()) return
      const s = get()
      if (s.bath <= T_MIN) return notify('tMin')
      click(0.4)
      changed({ bath: s.bath - T_STEP })
      notify('bath', String(s.bath - T_STEP))
    },
    setFilter: (filter) => {
      if (busy()) return
      click(0.4)
      changed({ filter: get().filter === filter ? 'white' : filter })
    },

    startCount: () => {
      const s = get()
      if (s.counting || s.askLevel) return
      const level = currentLevel(s)
      if (!level) return notify('allDone')
      const value = countBubbles(liveRate(s))
      set({ counting: { at: Date.now(), value }, display: null })
      click(0.6)
      window.setTimeout(() => {
        const now = get()
        if (!now.counting) return
        set({ counting: null, display: value })
        click(0.8)
        const issues: PsMistake[] = []
        // counted before the plant (or the water temperature) had settled
        if (Date.now() - now.changedAt - COUNT_MS < (SETTLE_LAB_S / SPEED) * 1000 || (s.shield && Math.abs(s.water - s.bath) > 1.5)) issues.push('psRush')
        // the lamp heated the water: only possible with the shield taken out
        if (!now.shield && now.water - now.bath > 1.5) issues.push('psHeat')
        // fair test: everything except this level's variable must match the level's first good count
        const first = now.runs.find((r) => r.level === level && r.ok)
        if (first && CONTROLS.some((k) => k !== KEY[level] && first[k] !== (k === 'd' ? now.d : k === 'spoons' ? now.spoons : k === 'bath' ? now.bath : now.filter)))
          issues.push('psFair')
        issues.forEach(addMistake)
        const ok = issues.length === 0
        const stars = ok ? 3 : 1
        const r: PsRun = {
          id: ++runSeq,
          level,
          d: now.d,
          spoons: now.spoons,
          bath: now.bath,
          water: Math.round(now.water * 10) / 10,
          filter: now.filter,
          shield: now.shield,
          bubbles: value,
          stars,
          issues,
          ok,
        }
        const runs = [...now.runs, r]
        set({ runs, lastStars: { stars, at: Date.now() } })
        twinkle(stars)
        if (issues.length) notify(`bad.${issues[0]}`)
        else if (value === 0) notify('zero')
        else notify('counted', String(value))
        if (ok && levelReady(runs, level) && !now.missions[level]) set({ askLevel: level })
      }, COUNT_MS)
    },

    answer: (choice) => {
      const s = get()
      const level = s.askLevel
      if (!level) return
      if (choice !== ANSWER[level]) {
        click(0.5)
        return notify('wrongAnswer')
      }
      const missions = { ...s.missions, [level]: true }
      set({ askLevel: null, missions, celebrateAt: Date.now() })
      notify('missionDone', level)
      // after the temperature level, put the water back to a good temperature for the colour level
      if (level === 'temp' && (s.bath > 35 || s.bath < 25)) {
        set({ bath: 30, water: 30, changedAt: Date.now(), display: null })
        window.setTimeout(() => notify('reset30'), 4200)
      }
      if (PS_LEVELS.every((l) => missions[l])) {
        fanfare()
        set({ badgeOpen: true })
      } else if (level === 'light') chime(true)
      else fanfare()
    },

    openZoom: (open) => {
      if (!open) return set({ zoomOpen: false, view: 'overview' })
      if (get().zoomOpen) return
      // the camera flies in to the plant first, then the microscope view opens
      set({ view: 'close' })
      window.setTimeout(() => set({ zoomOpen: true }), 850)
    },
    setZoomLevel: (zoomLevel) => set({ zoomLevel }),
    closeBadge: () => set({ badgeOpen: false }),

    openGreenhouse: (open) => {
      const s = get()
      if (open && !PS_LEVELS.every((l) => s.missions[l])) return notify('ghLocked')
      set({ gh: { ...s.gh, open, result: open ? s.gh.result : null } })
    },
    setGh: (patch) => {
      const s = get()
      if (s.gh.running) return
      set({ gh: { ...s.gh, settings: { ...s.gh.settings, ...patch }, day: 0, height: GH_START, problems: [], result: null } })
    },
    growGh: () => {
      const s = get()
      if (s.gh.running) return
      click(0.6)
      set({ gh: { ...s.gh, running: true, day: 0, height: GH_START, problems: [], result: null } })
      const day = ghDay(s.gh.settings)
      let d = 0
      const id = window.setInterval(() => {
        d++
        const now = get()
        const height = Math.round((now.gh.height + day.grow) * 10) / 10
        // problems show up after a couple of days
        const problems = d >= 2 ? day.problems : []
        set({ gh: { ...now.gh, day: d, height, problems } })
        plop(d % 2 === 0)
        if (d < GH_DAYS) return
        window.clearInterval(id)
        const win = height >= GH_TARGET && day.problems.length === 0
        const run: GhRun = { id: ++runSeq, settings: { ...now.gh.settings }, height, problems: day.problems, win }
        set({ gh: { ...get().gh, running: false, result: run, runs: [...get().gh.runs, run] } })
        twinkle(win ? 3 : 1)
        if (win && !get().greenDone) {
          set({ greenDone: true, celebrateAt: Date.now() })
          fanfare()
        }
      }, 650)
    },

    tick: (dt) => {
      const s = get()
      const target = s.bath + lampHeat(s.d, s.shield)
      const k = 1 - Math.exp(-(dt * SPEED) / 12)
      let water = s.water + (target - s.water) * k
      // close enough: the water has reached the temperature (so the thermometer shows the same number)
      if (Math.abs(target - water) < 0.4) water = target
      if (water !== s.water) set({ water })
    },

    dismissAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
    resetAll: () => set({ ...freshRun(), view: 'overview' }),
  }
})

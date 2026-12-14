import { create } from 'zustand'

const KEY = 'makmalmaya-ui'

interface Saved {
  motionOff: boolean
  largeText: boolean
}

function load(): Saved {
  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as Partial<Saved>
      return { motionOff: !!s.motionOff, largeText: !!s.largeText }
    }
  } catch {
    // storage blocked
  }
  return { motionOff: !!prefersReduced, largeText: false }
}

function apply(s: Saved) {
  const root = document.documentElement
  root.classList.toggle('motion-off', s.motionOff)
  root.classList.toggle('text-large', s.largeText)
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // ignore
  }
}

interface UiState extends Saved {
  toggleMotion: () => void
  toggleLargeText: () => void
}

const initial = load()
apply(initial)

export const useUi = create<UiState>((set, get) => ({
  ...initial,
  toggleMotion: () => {
    const next = { motionOff: !get().motionOff, largeText: get().largeText }
    apply(next)
    set(next)
  },
  toggleLargeText: () => {
    const next = { motionOff: get().motionOff, largeText: !get().largeText }
    apply(next)
    set(next)
  },
}))

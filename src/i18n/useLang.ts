import { create } from 'zustand'
import en from './en.json'
import ms from './ms.json'

export type Lang = 'en' | 'ms'
const dictionaries: Record<Lang, Record<string, string>> = { en, ms }
const STORAGE_KEY = 'makmalmaya-lang'

function loadLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'ms') return saved
  } catch {
    // storage blocked: fall back to default
  }
  return 'ms'
}

interface LangState {
  lang: Lang
  toggle: () => void
}

export const useLangStore = create<LangState>((set, get) => ({
  lang: loadLang(),
  toggle: () => {
    const next: Lang = get().lang === 'en' ? 'ms' : 'en'
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore
    }
    set({ lang: next })
  },
}))

/** Returns a translate function for the current language. Falls back to English, then the key. */
export function useT() {
  const lang = useLangStore((s) => s.lang)
  return (key: string) => dictionaries[lang][key] ?? dictionaries.en[key] ?? key
}

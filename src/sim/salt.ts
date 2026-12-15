/**
 * Qualitative analysis of salts (KSSM Kimia Tingkatan 4, Bab 8 Garam): identifying the cation
 * in an unknown salt solution with sodium hydroxide, aqueous ammonia and potassium iodide.
 * VERIFY observations against the KSSM Form 4 Chemistry textbook.
 */

export type Ion = 'Cu' | 'Fe2' | 'Fe3' | 'Zn' | 'Al' | 'Pb' | 'Mg' | 'Ca'
export type Reagent = 'NaOH' | 'NH3' | 'KI'

export const IONS: Ion[] = ['Cu', 'Fe2', 'Fe3', 'Zn', 'Al', 'Pb', 'Mg', 'Ca']
export const REAGENTS: Reagent[] = ['NaOH', 'NH3', 'KI']

/** Formula shown to students */
export const ION_LABEL: Record<Ion, string> = {
  Cu: 'Cu²⁺',
  Fe2: 'Fe²⁺',
  Fe3: 'Fe³⁺',
  Zn: 'Zn²⁺',
  Al: 'Al³⁺',
  Pb: 'Pb²⁺',
  Mg: 'Mg²⁺',
  Ca: 'Ca²⁺',
}

/** What a student can write down for "a few drops" */
export type FewObs = 'none' | 'white' | 'blue' | 'green' | 'brown' | 'yellow' | 'brownSoln'
/** ...and for "in excess" */
export type ExcessObs = 'insoluble' | 'dissolves' | 'darkBlue' | 'noChange'

interface Behaviour {
  few: FewObs
  excess: ExcessObs
}

/** The true behaviour of each ion with each reagent (KI: excess is not tested). */
export const TRUTH: Record<Ion, Record<Reagent, Behaviour>> = {
  Cu: { NaOH: { few: 'blue', excess: 'insoluble' }, NH3: { few: 'blue', excess: 'darkBlue' }, KI: { few: 'brownSoln', excess: 'noChange' } },
  Fe2: { NaOH: { few: 'green', excess: 'insoluble' }, NH3: { few: 'green', excess: 'insoluble' }, KI: { few: 'none', excess: 'noChange' } },
  Fe3: { NaOH: { few: 'brown', excess: 'insoluble' }, NH3: { few: 'brown', excess: 'insoluble' }, KI: { few: 'brownSoln', excess: 'noChange' } },
  Zn: { NaOH: { few: 'white', excess: 'dissolves' }, NH3: { few: 'white', excess: 'dissolves' }, KI: { few: 'none', excess: 'noChange' } },
  Al: { NaOH: { few: 'white', excess: 'dissolves' }, NH3: { few: 'white', excess: 'insoluble' }, KI: { few: 'none', excess: 'noChange' } },
  Pb: { NaOH: { few: 'white', excess: 'dissolves' }, NH3: { few: 'white', excess: 'insoluble' }, KI: { few: 'yellow', excess: 'noChange' } },
  Mg: { NaOH: { few: 'white', excess: 'insoluble' }, NH3: { few: 'white', excess: 'insoluble' }, KI: { few: 'none', excess: 'noChange' } },
  Ca: { NaOH: { few: 'white', excess: 'insoluble' }, NH3: { few: 'none', excess: 'noChange' }, KI: { few: 'none', excess: 'noChange' } },
}

/** Colour of the solution of each salt before anything is added. */
const SOLUTION: Record<Ion, string> = {
  Cu: '#8ec9ef',
  Fe2: '#cfe9c3',
  Fe3: '#e9c77a',
  Zn: '#eef5fa',
  Al: '#eef5fa',
  Pb: '#eef5fa',
  Mg: '#eef5fa',
  Ca: '#eef5fa',
}

const PPT_COLOUR: Record<Exclude<FewObs, 'none' | 'brownSoln'>, string> = {
  white: '#f7f7f2',
  blue: '#5aa7e6',
  green: '#7f9b62',
  brown: '#a2522a',
  yellow: '#f4d03a',
}

/** Drops needed before we call it "in excess" (KSSM: add until in excess, shaking). */
export const EXCESS_DROPS = 10
/** "A few drops": the tube stops here until it is shaken and looked at. */
export const FEW_DROPS = 5
/** Most drops a tube takes (it is full enough; excess is reached long before). */
export const MAX_DROPS = 20
/** Above this the student has added too much sample (about 2 cm³ is enough). */
export const MAX_SAMPLE_CM3 = 3

export interface TubeContents {
  sampleCm3: number
  drops: Record<Reagent, number>
  shaken: boolean
}

export interface Appearance {
  /** colour of the liquid */
  solution: string
  /** colour of the precipitate (null = no precipitate) */
  ppt: string | null
  /** 0..1 how cloudy (amount of precipitate) */
  amount: number
  /** reagents mixed in one tube: murky and useless */
  murky: boolean
}

/** What the tube looks like for a given ion and contents. */
export function appearance(ion: Ion, t: TubeContents): Appearance {
  const used = (Object.keys(t.drops) as Reagent[]).filter((r) => t.drops[r] > 0)
  const base = t.sampleCm3 > 0 ? SOLUTION[ion] : '#eef5fa'
  if (used.length === 0 || t.sampleCm3 <= 0) return { solution: base, ppt: null, amount: 0, murky: false }
  if (used.length > 1) return { solution: '#b8b3a3', ppt: '#9c958a', amount: 0.75, murky: true }

  const r = used[0]
  const n = t.drops[r]
  const b = TRUTH[ion][r]
  const forming = Math.min(1, n / 3)
  // in excess (more than FEW_DROPS, up to EXCESS_DROPS) a soluble precipitate disappears again
  const dissolve = Math.min(1, Math.max(0, (n - FEW_DROPS) / (EXCESS_DROPS - FEW_DROPS)))

  if (b.few === 'none') return { solution: base, ppt: null, amount: 0, murky: false }
  if (b.few === 'brownSoln') {
    // iodine is released: brown solution (copper also gives an off-white precipitate)
    const sol = mix(base, '#9a5a1c', forming)
    return { solution: sol, ppt: ion === 'Cu' ? '#efe6d2' : null, amount: ion === 'Cu' ? forming * 0.7 : 0, murky: false }
  }
  const ppt = PPT_COLOUR[b.few]
  if (b.excess === 'dissolves') return { solution: mix(base, '#f3f8fb', dissolve), ppt, amount: forming * (1 - dissolve), murky: false }
  if (b.excess === 'darkBlue') return { solution: mix(base, '#1f3fc4', dissolve), ppt, amount: forming * (1 - dissolve), murky: false }
  return { solution: base, ppt, amount: forming, murky: false }
}

export function mix(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (p: number, s: number) => (p >> s) & 255
  const m = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * k)
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')}`
}

/* ---------- the detective notebook ---------- */

export interface Record_ {
  few?: FewObs
  excess?: ExcessObs
}
export type Notebook = Partial<Record<Reagent, Record_>>

/** Ions that still fit everything the student wrote down (their own records, right or wrong). */
export function stillPossible(nb: Notebook): Ion[] {
  return IONS.filter((ion) =>
    REAGENTS.every((r) => {
      const rec = nb[r]
      if (!rec) return true
      const tr = TRUTH[ion][r]
      if (rec.few && rec.few !== tr.few) return false
      if (r !== 'KI' && rec.excess && rec.excess !== tr.excess) return false
      return true
    }),
  )
}

/** Was the student's record for this reagent right for their real sample? */
export function recordCorrect(ion: Ion, r: Reagent, rec: Record_): boolean {
  const tr = TRUTH[ion][r]
  if (rec.few && rec.few !== tr.few) return false
  if (r !== 'KI' && rec.excess && rec.excess !== tr.excess) return false
  return true
}

/* ---------- the case (real-world story) ---------- */

/** Each ion comes with a real-world case so the lab feels like environmental detective work. */
export function makeSample() {
  const ion = IONS[Math.floor(Math.random() * IONS.length)]
  const letter = 'ABCDEFGHJK'[Math.floor(Math.random() * 10)]
  const num = 10 + Math.floor(Math.random() * 90)
  return { ion, code: `${letter}${num}` }
}

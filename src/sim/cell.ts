/**
 * Voltaic (chemical) cell (KSSM Chemistry Form 4, Redox: 9.3.1 — the Daniell cell and the voltage of
 * different pairs of metals).
 *
 * Each half-cell is a metal strip in a 1.0 mol dm⁻³ solution of its own ions. The more electropositive
 * metal (higher in the electrochemical series) is the negative terminal: it dissolves and gives electrons.
 * The voltage is bigger the further apart the two metals are in the series.
 */

export type Metal = 'Mg' | 'Zn' | 'Fe' | 'Pb' | 'Cu'
export const METALS: Metal[] = ['Mg', 'Zn', 'Fe', 'Pb', 'Cu']

/** Standard electrode potentials (V), as in SPM data booklets. */
export const E0: Record<Metal, number> = { Mg: -2.37, Zn: -0.76, Fe: -0.44, Pb: -0.13, Cu: 0.34 }

export const SOLUTION: Record<Metal, string> = {
  Mg: 'MgSO₄',
  Zn: 'ZnSO₄',
  Fe: 'FeSO₄',
  Pb: 'Pb(NO₃)₂',
  Cu: 'CuSO₄',
}
export const ION: Record<Metal, string> = { Mg: 'Mg²⁺', Zn: 'Zn²⁺', Fe: 'Fe²⁺', Pb: 'Pb²⁺', Cu: 'Cu²⁺' }

/** Colour of each solution (copper(II) sulphate blue, iron(II) sulphate pale green, the rest colourless). */
export const SOLUTION_COLOUR: Record<Metal, string> = {
  Mg: '#e3eef6',
  Zn: '#e3eef6',
  Fe: '#d6ecd2',
  Pb: '#e3eef6',
  Cu: '#2f7fd0',
}

export const METAL_COLOUR: Record<Metal, string> = { Mg: '#dcdde1', Zn: '#a9b4c0', Fe: '#74777c', Pb: '#7d8796', Cu: '#c8743f' }

/** A strip that has not been sanded has an oxide layer: less voltage. Magnesium tarnishes the most. */
export const DIRTY_FACTOR: Record<Metal, number> = { Mg: 0.72, Zn: 0.86, Fe: 0.86, Pb: 0.9, Cu: 0.92 }

/** LED needs about this much to light up; the small motor turns from this voltage. */
export const LED_MIN = 1.8
export const FAN_MIN = 0.45

export const CONC0 = 1.0

/**
 * The cell's voltage (V) as the voltmeter shows it: + terminal metal minus − terminal metal.
 * `cPlus` / `cMinus` are the ion concentrations in each beaker (they change as the cell runs down).
 */
export function cellEmf(plus: Metal, minus: Metal, cPlus = CONC0, cMinus = CONC0) {
  if (plus === minus) return 0
  const nernst = 0.0296 * Math.log10(Math.max(1e-6, cMinus) / Math.max(1e-6, cPlus))
  return E0[plus] - E0[minus] - nernst
}

/** Which metal is the negative terminal (it dissolves). */
export const negativeOf = (a: Metal, b: Metal): Metal => (E0[a] < E0[b] ? a : b)
export const positiveOf = (a: Metal, b: Metal): Metal => (E0[a] < E0[b] ? b : a)

/** The voltage textbooks give for a pair (both strips clean, wires the right way). */
export const theoryV = (a: Metal, b: Metal) => Math.round(Math.abs(E0[a] - E0[b]) * 100) / 100

export type MissionId = 'daniell' | 'series' | 'led' | 'flat'
export const MISSIONS: MissionId[] = ['daniell', 'series', 'led', 'flat']

/** Half equations for a working cell. */
export function halfEquations(a: Metal, b: Metal) {
  const neg = negativeOf(a, b)
  const pos = positiveOf(a, b)
  return {
    neg,
    pos,
    anode: `${neg}(s) → ${ION[neg]}(aq) + 2e⁻`,
    cathode: `${ION[pos]}(aq) + 2e⁻ → ${pos}(s)`,
    overall: `${neg}(s) + ${ION[pos]}(aq) → ${ION[neg]}(aq) + ${pos}(s)`,
  }
}

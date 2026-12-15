/**
 * Electrolysis of aqueous solutions (KSSM Chemistry Form 5, Chapter 1: Redox Equilibrium).
 *
 * The three factors KSSM teaches for which ion is discharged:
 *  1. position of ions in the electrochemical series  (dilute H2SO4: H2 + O2)
 *  2. concentration of ions                          (concentrated NaCl: Cl2 at the anode)
 *  3. type of electrode                              (copper anode dissolves instead of giving O2)
 */

export type Solution = 'H2SO4' | 'NaClDil' | 'NaClConc' | 'CuSO4'
export const SOLUTIONS: Solution[] = ['H2SO4', 'NaClDil', 'NaClConc', 'CuSO4']

export type ElectrodeId = 'carbonA' | 'carbonB' | 'copper' | 'key'
export const ELECTRODES: ElectrodeId[] = ['carbonA', 'carbonB', 'copper', 'key']
export type Material = 'carbon' | 'copper' | 'iron'
export const MATERIAL: Record<ElectrodeId, Material> = { carbonA: 'carbon', carbonB: 'carbon', copper: 'copper', key: 'iron' }

export type Side = 'anode' | 'cathode'
export type Gas = 'O2' | 'H2' | 'Cl2'
/** What happens at an electrode (also the choices in the notebook). */
export type Product = Gas | 'Cu' | 'dissolves'
export const PRODUCTS: Product[] = ['O2', 'H2', 'Cl2', 'Cu', 'dissolves']

export type Tester = 'glowing' | 'lighted' | 'litmus'
export type TestResult = 'relights' | 'out' | 'pop' | 'brighter' | 'bleached' | 'noChange'

/** Solution colour before electrolysis. */
export const SOLUTION_COLOUR: Record<Solution, string> = {
  H2SO4: '#dcecf5',
  NaClDil: '#dcecf5',
  NaClConc: '#dcecf5',
  CuSO4: '#2f86d6',
}

export const CONCENTRATION: Record<Solution, string> = {
  H2SO4: '0.5 mol dm⁻³',
  NaClDil: '0.001 mol dm⁻³',
  NaClConc: '2.0 mol dm⁻³',
  CuSO4: '0.5 mol dm⁻³',
}

/** What really happens at each electrode for this set-up. */
export function productAt(side: Side, solution: Solution, electrode: ElectrodeId): Product {
  const m = MATERIAL[electrode]
  if (side === 'anode') {
    // an active metal anode is oxidised and dissolves (electrode-type factor)
    if (m !== 'carbon') return 'dissolves'
    // concentration factor: Cl⁻ is discharged when it is concentrated
    return solution === 'NaClConc' ? 'Cl2' : 'O2'
  }
  // Cu²⁺ is lower in the electrochemical series than H⁺, so it is discharged first
  return solution === 'CuSO4' ? 'Cu' : 'H2'
}

export function gasOf(p: Product): Gas | null {
  return p === 'O2' || p === 'H2' || p === 'Cl2' ? p : null
}

export function testResult(tester: Tester, gas: Gas): TestResult {
  if (tester === 'glowing') return gas === 'O2' ? 'relights' : 'out'
  if (tester === 'lighted') return gas === 'H2' ? 'pop' : gas === 'O2' ? 'brighter' : 'out'
  return gas === 'Cl2' ? 'bleached' : 'noChange'
}

/** Half-equation for the report (plain text with sub/superscripts). */
export function halfEquation(product: Product, electrode: ElectrodeId): string {
  if (product === 'O2') return '4OH⁻ → O₂ + 2H₂O + 4e⁻'
  if (product === 'Cl2') return '2Cl⁻ → Cl₂ + 2e⁻'
  if (product === 'H2') return '2H⁺ + 2e⁻ → H₂'
  if (product === 'Cu') return 'Cu²⁺ + 2e⁻ → Cu'
  // dissolving anode
  return MATERIAL[electrode] === 'iron' ? 'Fe → Fe²⁺ + 2e⁻' : 'Cu → Cu²⁺ + 2e⁻'
}

/* ---------- missions (each one is one of the KSSM factors, plus electroplating) ---------- */

export type MissionId = 'water' | 'chlorine' | 'blue' | 'plate'
export const MISSIONS: MissionId[] = ['water', 'chlorine', 'blue', 'plate']

export type PlateQuality = 'shiny' | 'patchy' | 'powdery'

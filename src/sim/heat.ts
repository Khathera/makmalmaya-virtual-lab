/**
 * Heat of neutralisation (KSSM Chemistry, 11.2.3): compare the heat of neutralisation of
 *  (i) HCl + NaOH, (ii) CH₃COOH + NaOH, (iii) HCl + NH₃, (iv) CH₃COOH + NH₃.
 *
 * Values used by Malaysian SPM notes (kJ mol⁻¹): strong + strong −57, weak acid + strong alkali −55,
 * strong acid + weak alkali −52, weak + weak −50. Heat per mole of water formed.
 *
 * Calculation taught in KSSM: Q = mcθ (m = total volume in g, c = 4.2 J g⁻¹ °C⁻¹),
 * n = moles of water formed, ΔH = −Q / n.
 */

export type Acid = 'HCl' | 'CH3COOH'
export type Alkali = 'NaOH' | 'NH3'
export type Reagent = Acid | Alkali
export const ACIDS: Acid[] = ['HCl', 'CH3COOH']
export const ALKALIS: Alkali[] = ['NaOH', 'NH3']
export const REAGENTS: Reagent[] = ['HCl', 'CH3COOH', 'NaOH', 'NH3']
export const isAcid = (r: Reagent): r is Acid => r === 'HCl' || r === 'CH3COOH'

/** All bottles are 2.0 mol dm⁻³. */
export const CONC_M = 2.0
export const C_WATER = 4.2
export const ROOM_C = 28

/** True heat of neutralisation (kJ per mole of water), as taught. */
export function trueDH(acid: Acid, alkali: Alkali) {
  if (acid === 'HCl' && alkali === 'NaOH') return -57
  if (acid === 'CH3COOH' && alkali === 'NaOH') return -55
  if (acid === 'HCl' && alkali === 'NH3') return -52
  return -50
}

export const strength = (r: Reagent) => (r === 'HCl' || r === 'NaOH' ? 'strong' : 'weak')

export type PairId = 'ss' | 'ws' | 'sw' | 'ww'
export const pairOf = (acid: Acid, alkali: Alkali): PairId =>
  acid === 'HCl' ? (alkali === 'NaOH' ? 'ss' : 'sw') : alkali === 'NaOH' ? 'ws' : 'ww'

/* ---------- the calorimeter you build ---------- */

export type Cup = 'glass' | 'plastic' | 'poly'
export const CUPS: Cup[] = ['glass', 'plastic', 'poly']

/**
 * How a cup behaves:
 *  heatCap – J °C⁻¹ the cup itself soaks up (glass is heavy and takes heat from the mixture)
 *  loss    – fraction of the excess temperature lost per lab second (a good insulator loses little)
 */
export const CUP: Record<Cup, { heatCap: number; loss: number }> = {
  glass: { heatCap: 45, loss: 0.016 },
  plastic: { heatCap: 12, loss: 0.006 },
  poly: { heatCap: 2, loss: 0.0012 },
}
/** A lid cuts the heat lost through the top. */
export const LID_FACTOR = 0.55
/** Heat is released over a few seconds when stirred, and slowly (unevenly) when not. */
export const MIX_TAU_STIRRED = 2
export const MIX_TAU_UNSTIRRED = 14
/** The thermometer takes a moment to catch up with the liquid. */
export const THERMO_TAU = 1.5

/** Moles of water formed (the limiting reactant decides). */
export function molesWater(vAcid: number, vAlkali: number) {
  return Math.min((CONC_M * vAcid) / 1000, (CONC_M * vAlkali) / 1000)
}

/** ΔH (kJ mol⁻¹) the student would calculate from a temperature rise. */
export function calcDH(theta: number, vTotal: number, n: number) {
  if (n <= 0) return 0
  return -((vTotal * C_WATER * theta) / n) / 1000
}

/** Heat given out, Q = mcθ (J). */
export const heatQ = (theta: number, vTotal: number) => vTotal * C_WATER * theta

/* ---------- missions ---------- */

export type MissionId = 'strong' | 'weakAcid' | 'weakAlkali' | 'heatTemp'
export const MISSIONS: MissionId[] = ['strong', 'weakAcid', 'weakAlkali', 'heatTemp']

export type Prediction = 'more' | 'less' | 'same'

/** Thermal-camera colour for a temperature (blue → green → yellow → red → white). */
export function thermalColour(tempC: number, lo = 26, hi = 46) {
  const k = Math.min(1, Math.max(0, (tempC - lo) / (hi - lo)))
  const stops: [number, [number, number, number]][] = [
    [0, [30, 40, 160]],
    [0.25, [40, 150, 220]],
    [0.45, [60, 200, 120]],
    [0.65, [250, 220, 60]],
    [0.85, [240, 90, 40]],
    [1, [255, 245, 230]],
  ]
  for (let i = 1; i < stops.length; i++) {
    if (k <= stops[i][0]) {
      const [k0, c0] = stops[i - 1]
      const [k1, c1] = stops[i]
      const f = (k - k0) / (k1 - k0)
      const c = c0.map((v, j) => Math.round(v + (c1[j] - v) * f))
      return `rgb(${c[0]},${c[1]},${c[2]})`
    }
  }
  return 'rgb(255,245,230)'
}

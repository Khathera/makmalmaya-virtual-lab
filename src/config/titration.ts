/**
 * Titration experiment settings.
 * VERIFY against the KSSM Form 4 Chemistry textbook before the competition.
 */
export const TITRATION = {
  /** Alkali in the conical flask */
  alkali: { name: 'NaOH', volume: 25.0, concentration: 0.1 }, // cm³, mol dm⁻³
  /** Acid in the burette */
  acid: { name: 'HCl', concentration: 0.1 }, // mol dm⁻³
  /** Mole ratio acid : alkali (HCl + NaOH → NaCl + H₂O) */
  ratio: { acid: 1, alkali: 1 },
  indicator: 'phenolphthalein',
  buretteCapacity: 50, // cm³
}

/**
 * 3D layout (scene units). The bench top is at y = 0.
 * The burette scale runs from the 0.00 mark (top) to the 50.00 mark (bottom).
 */
export const LAYOUT = {
  buretteX: 0,
  buretteZ: 0,
  buretteRadius: 0.12,
  /** y position of the 50.00 cm³ mark */
  scaleBottomY: 2.5,
  /** y position of the 0.00 cm³ mark */
  scaleTopY: 7.5,
  /** top of the glass tube */
  tubeTopY: 8.0,
  /** y of the stopcock (tap) */
  tapY: 2.1,
  /** y of the very tip where drops leave */
  tipY: 1.62,
  flaskHeight: 1.55,
  /** top surface of the retort stand base (tile + flask sit on it) */
  baseTopY: 0.12,
}

/** Scene y for a burette reading (cm³). 0.00 is at the top. */
export function readingToY(reading: number) {
  const { scaleTopY, scaleBottomY } = LAYOUT
  const unitsPerCm3 = (scaleTopY - scaleBottomY) / TITRATION.buretteCapacity
  return scaleTopY - reading * unitsPerCm3
}

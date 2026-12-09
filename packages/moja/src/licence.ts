/** Normalise un numéro de licence FFT lu dans un export MOJA (espaces, zéros de tête perdus par Excel). Le parser : PJA-18. */
export function normalizeLicence(raw: string | number): string {
  const digits = String(raw).replace(/\D/g, '')
  if (!digits) throw new Error(`Licence illisible : « ${raw} »`)
  return digits.padStart(7, '0')
}

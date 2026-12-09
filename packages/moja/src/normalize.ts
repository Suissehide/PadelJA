import type { RegistrationStatus } from './types'

/** Texte comparable : minuscules, sans accents ni ponctuation, espaces simples. */
export const simplify = (raw: unknown) =>
  String(raw ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Normalise un numéro de licence FFT (espaces, zéros de tête perdus par Excel). */
export function normalizeLicence(raw: string | number): string {
  const digits = String(raw).replace(/\D/g, '')
  if (!digits) throw new Error(`Licence illisible : « ${raw} »`)
  return digits.padStart(7, '0')
}

const clean = (raw: unknown) =>
  String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()

/** NOM en capitales, Prénom avec majuscules (Jean-Marc, Anne Sophie). */
export const normalizeLastName = (raw: unknown) => clean(raw).toUpperCase()
export const normalizeFirstName = (raw: unknown) =>
  clean(raw)
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toUpperCase())

/** Classement FFT : entier positif, null si non classé (« NC », vide). */
export function parseRanking(raw: unknown): number | null {
  const n = Number(String(raw ?? '').replace(/\s/g, ''))
  return Number.isInteger(n) && n > 0 ? n : null
}

export function parseSex(raw: unknown): 'M' | 'F' | null {
  const s = simplify(raw)
  if (['m', 'h', 'homme', 'masculin', 'messieurs', 'garcon'].includes(s)) return 'M'
  if (['f', 'd', 'femme', 'feminin', 'dame', 'dames', 'fille'].includes(s)) return 'F'
  return null
}

/** Année de naissance depuis une année, une date JJ/MM/AAAA, ISO, ou un nombre de série Excel. */
export function parseBirthYear(raw: unknown): number | null {
  if (raw instanceof Date) return raw.getUTCFullYear()
  const s = String(raw ?? '').trim()
  const year = /(19|20)\d{2}/.exec(s)?.[0]
  if (year) return Number(year)
  const serial = Number(s)
  // Date Excel : jours depuis le 30/12/1899
  if (Number.isFinite(serial) && serial > 3000 && serial < 80000)
    return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).getUTCFullYear()
  return null
}

/** Statut d'inscription : titulaire par défaut ; qualifié, liste d'attente, wild-card reconnus. */
export function parseStatus(raw: unknown): RegistrationStatus {
  const s = simplify(raw)
  if (!s) return 'MAIN'
  if (/\b(wc|wild ?card|invitation)\b/.test(s)) return 'WILDCARD'
  if (/\b(la|attente|liste d attente|remplacant|substitut)\b/.test(s)) return 'WAITLIST'
  if (/\b(q|qualif|qualifie|qualifiee|qualifications?)\b/.test(s)) return 'QUALIFYING'
  return 'MAIN'
}

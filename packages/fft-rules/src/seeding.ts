import type { Gender } from './types'

// ---------- Poids ----------

/** Rangs attribués aux non-classés (indiqués par MOJA à l'enregistrement du joueur). */
export type NcRanks = { men: number; women: number }
export type WeightedPlayer = { ranking: number | null; sex: 'M' | 'F' }

/** Chapitre II « Classements, barèmes et assimilations », MAJ février 2026, page 3 : rang Dames → ajout Messieurs. */
const WOMEN_IN_MEN: [number, number][] = [
  [10, 400],
  [30, 1_000],
  [60, 2_000],
  [100, 3_500],
  [200, 10_000],
  [500, 15_000],
  [1_000, 25_000],
  [2_000, 35_000],
  [3_000, 45_000],
  [5_000, 55_000],
  [10_000, 70_000],
  [Number.POSITIVE_INFINITY, 90_000],
]

/**
 * Classement Messieurs d'une joueuse (exemple du guide : 23e → 1 023). Non classée Dames = NC Messieurs (null).
 * Les épreuves Mixtes n'utilisent pas cette équivalence.
 */
export function womanInMenRanking(ranking: number | null): number | null {
  if (ranking === null) return null
  const step = WOMEN_IN_MEN.find(([max]) => ranking <= max)
  return step ? ranking + step[1] : null
}

/** Classement retenu pour le poids : NC remplacé par son rang, joueuse en épreuve Messieurs convertie. */
export function playerWeight(p: WeightedPlayer, gender: Gender, nc: NcRanks): number {
  if (gender === 'MEN' && p.sex === 'F') return womanInMenRanking(p.ranking) ?? nc.men
  return p.ranking ?? (p.sex === 'F' ? nc.women : nc.men)
}

/** Détail du calcul pour le JAP, ex. « 23 (joueuse, +1 000) + NC 13 026 = 14 049 ». */
export function weightDetail(players: readonly WeightedPlayer[], gender: Gender, nc: NcRanks) {
  const fmt = (n: number) => n.toLocaleString('fr-FR')
  const parts = players.map((p) => {
    const w = playerWeight(p, gender, nc)
    if (p.ranking === null) return `NC ${fmt(w)}`
    return gender === 'MEN' && p.sex === 'F'
      ? `${fmt(p.ranking)} (joueuse, +${fmt(w - p.ranking)})`
      : fmt(w)
  })
  return `${parts.join(' + ')} = ${fmt(teamWeight(players, gender, nc))}`
}

/** Poids de la paire : somme des deux classements ; plus il est faible, plus la paire est forte. */
export const teamWeight = (players: readonly WeightedPlayer[], gender: Gender, nc: NcRanks) =>
  players.reduce((sum, p) => sum + playerWeight(p, gender, nc), 0)

// ---------- Tirage reproductible ----------

/** Générateur pseudo-aléatoire déterministe : même graine, même suite (xmur3 + mulberry32). */
export function rng(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Mélange de Fisher-Yates avec le générateur donné. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j] as T, out[i] as T]
  }
  return out
}

/** Ordre d'entrée 1 à N par poids croissant ; à poids égal, tirage au sort avec la graine. */
export function entryOrder<T extends { id: string; weight: number }>(
  teams: readonly T[],
  seed: string,
): T[] {
  const random = rng(`ordre:${seed}`)
  const tiebreak = new Map(shuffle(teams, random).map((t, i) => [t.id, i]))
  return [...teams].sort(
    (a, b) => a.weight - b.weight || (tiebreak.get(a.id) ?? 0) - (tiebreak.get(b.id) ?? 0),
  )
}

// ---------- Têtes de série ----------

/**
 * Nombre de têtes de série (guide FFT, chap. I) : 1 par poule ; autant que de qualifiés sortants en
 * qualification ; en tableau final, la moitié des places du tour d'entrée de la meilleure paire,
 * au plus la moitié de l'effectif.
 */
export function seedCount(
  kind: 'POOLS' | 'QUALIFYING' | 'FINAL',
  n: { pools?: number; qualifiers?: number; entryRoundPlaces?: number; teams?: number },
): number {
  if (kind === 'POOLS') return n.pools ?? 0
  if (kind === 'QUALIFYING') return n.qualifiers ?? 0
  const half = Math.floor((n.entryRoundPlaces ?? 0) / 2)
  return n.teams ? Math.min(half, Math.floor(n.teams / 2)) : half
}

/** Places du « chapeau » de chaque niveau : 1-2 aux extrémités, puis 3-4, 5-8, 9-16… aux bords des sections. */
export function potSlots(size: number) {
  const used = new Set<number>()
  const pots: number[][] = []
  for (let s = size; s >= 2; s /= 2) {
    const slots: number[] = []
    for (let a = 0; a < size; a += s)
      for (const slot of [a, a + s - 1]) if (!used.has(slot)) slots.push(slot)
    for (const slot of slots) used.add(slot)
    pots.push(slots)
  }
  return pots
}

/**
 * Placement en tableau (TDL/TEE) : TS1 en bas, TS2 en haut, puis tirages successifs par chapeau
 * (3-4, 5-8, 9-16…). Les places sans paire (exempts) vont face aux meilleures paires.
 * Renvoie le tableau de `size` places (puissance de 2), null = exempt.
 */
export function bracketPlacement<T>(
  ordered: readonly T[],
  size: number,
  seed: string,
): (T | null)[] {
  if (size & (size - 1) || ordered.length > size)
    throw new Error(`Tableau de ${size} places invalide pour ${ordered.length} paires`)
  const random = rng(`tableau:${seed}`)
  const out: (T | null)[] = Array(size).fill(null)
  const rank = new Map<number, number>()
  let next = 0
  potSlots(size).forEach((slots, level) => {
    const potSize = level === 0 ? 2 : slots.length
    const teams = ordered.slice(next, next + potSize)
    let free = level === 0 ? [size - 1, 0] : shuffle(slots, random)
    if (teams.length < free.length) {
      // Exempts face aux meilleures paires déjà placées
      const byPartner = [...free].sort(
        (x, y) => (rank.get(x ^ 1) ?? 1e9) - (rank.get(y ^ 1) ?? 1e9),
      )
      const byes = new Set(byPartner.slice(0, free.length - teams.length))
      free = free.filter((s) => !byes.has(s))
    }
    teams.forEach((team, i) => {
      const slot = free[i] as number
      out[slot] = team
      rank.set(slot, next + i)
    })
    next += teams.length
  })
  return out
}

/**
 * Poules : 1 tête de série par poule. « serpentin » (1 2 3 4 / 8 7 6 5…) ou « par rang » (chaque
 * groupe de rang tiré au sort entre les poules).
 */
export function poolPlacement<T>(
  ordered: readonly T[],
  pools: number,
  method: 'serpentine' | 'byRank' | 'draw',
  seed: string,
): T[][] {
  const random = rng(`poules:${seed}`)
  const out: T[][] = Array.from({ length: pools }, () => [])
  if (method === 'draw') {
    // Une tête de série par poule, les autres paires tirées au sort sans tenir compte du rang
    ordered.slice(0, pools).forEach((t, i) => {
      out[i]?.push(t)
    })
    shuffle(ordered.slice(pools), random).forEach((t, i) => {
      out[i % pools]?.push(t)
    })
    return out
  }
  for (let r = 0; r * pools < ordered.length; r++) {
    const group = ordered.slice(r * pools, (r + 1) * pools)
    const order =
      method === 'serpentine'
        ? r % 2
          ? group.map((_, i) => pools - 1 - i)
          : group.map((_, i) => i)
        : shuffle([...Array(pools).keys()], random).slice(0, group.length)
    group.forEach((team, i) => {
      out[order[i] as number]?.push(team)
    })
  }
  return out
}

/**
 * Zone d'une tête de série (PJA-88) : niveau du chapeau d'un rang d'entrée (0 = TS1-2, 1 = TS3-4…) et
 * niveau d'une place. Une tête de série posée sur une place d'un autre niveau sort de sa zone.
 */
export function seedLevel(size: number, rank: number): number {
  let seen = 0
  const pots = potSlots(size)
  for (let level = 0; level < pots.length; level++) {
    seen += level === 0 ? 2 : (pots[level] as number[]).length
    if (rank < seen) return level
  }
  return pots.length - 1
}
export const slotLevel = (size: number, slot: number) =>
  potSlots(size).findIndex((s) => s.includes(slot))

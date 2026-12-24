import { pointsFor } from './points'
import type { Gender } from './types'

/** Rang d'une paire : distinct (TMC) ou partagé (perdants d'un même tour en TDL, même rang de poule). */
export type FinalPlace<T> = { team: T; from: number; to: number }

/** Rangs d'un tableau à élimination (TDL / TEE) : le perdant classé `p` partage les rangs p à 2p − 2. */
export const eliminationRange = (place: number) => (place <= 2 ? place : 2 * place - 2)

/**
 * Classement final d'une épreuve : rangs du tableau d'abord, puis les paires restées en poule,
 * classées par rang de poule (rangs partagés entre poules), avec les points FFT de chaque joueur
 * (rang partagé : le moins favorable).
 */
export function finalRanking<T>(input: {
  bracket: { team: T; place: number }[]
  elimination: boolean
  pools: T[][]
  pairs: number
  category: string
  gender?: Gender
  /** Paires entrées dans le tableau, si toutes n'y sont pas (sortie de poules). */
  bracketPairs?: number
  /** Paires absentes sans justification en poule : aucun point (guide 2027, p. 55). */
  noPoints?: ReadonlySet<T>
}): (FinalPlace<T> & { points: number })[] {
  const last = Math.min(input.bracketPairs ?? input.pairs, input.pairs)
  const out: FinalPlace<T>[] = input.bracket.map(({ team, place }) => ({
    team,
    from: Math.min(place, last),
    to: Math.min(input.elimination ? eliminationRange(place) : place, last),
  }))
  const placed = new Set(out.map((p) => p.team))
  let next = out.reduce((m, p) => Math.max(m, p.to), 0) + 1
  const depth = Math.max(0, ...input.pools.map((p) => p.length))
  for (let r = 0; r < depth; r++) {
    const group = input.pools
      .map((p) => p[r])
      .filter((t): t is T => t !== undefined && !placed.has(t))
    if (!group.length) continue
    for (const team of group)
      out.push({
        team,
        from: Math.min(next, input.pairs),
        to: Math.min(next + group.length - 1, input.pairs),
      })
    next += group.length
  }
  return out
    .sort((a, b) => a.from - b.from)
    .map((p) => ({
      ...p,
      points: input.noPoints?.has(p.team)
        ? 0
        : pointsFor(input.category, p.to, { pairs: input.pairs, gender: input.gender }),
    }))
}

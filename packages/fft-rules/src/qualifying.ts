import { type DrawTemplate, drawSize, drawTemplate, playDraw, type TemplateMatch } from './draws'
import { bracketPlacement, poolPlacement, rng } from './seeding'

/**
 * Qualifications + tableau final. Les F − Q meilleures paires entrent directement dans le tableau
 * final (TMC de F places) ; les autres jouent Q sections de qualification (TMC de 2^k places
 * chacune) dont le vainqueur est « qualifié entrant » (qe). Les qe sont placés dans le final sur les
 * places non têtes de série. Les perdants de qualification sont classés derrière le final : les paires
 * d'un même rang de section jouent entre elles un TMC de classement (rangs distincts, 3 matchs).
 */
export type QualifyingFormat = {
  teams: number
  finalSize: number
  qualifiers: number
  sectionSize: number
}
export const QE = (i: number) => `qe${i + 1}`

const SIZES = [4, 8, 16, 32]

/** Combinaisons qualif + final pour n paires qui garantissent 3 matchs à chaque paire. */
export function qualifyingFormats(teams: number): QualifyingFormat[] {
  const ids = Array.from({ length: teams }, (_, i) => `p${i + 1}`)
  // ponytail: garantie vérifiée sur 64 déroulés aléatoires et non prouvée ; preuve exhaustive si un cas réel échoue
  const random = rng(`catalogue:${teams}`)
  const pick = (a: string, b: string) => (random() < 0.5 ? a : b)
  return allFormats(teams).filter((f) =>
    Array.from({ length: 64 }).every(() => {
      const { matches } = playQualifying(f, ids, 'catalogue', pick)
      return ids.every((t) => (matches.get(t) ?? 0) >= 3)
    }),
  )
}

function allFormats(teams: number): QualifyingFormat[] {
  const out: QualifyingFormat[] = []
  for (const finalSize of SIZES)
    for (let qualifiers = 2; qualifiers <= finalSize - 2; qualifiers++) {
      const direct = finalSize - qualifiers
      const inQualif = teams - direct
      if (direct < 2 || inQualif <= qualifiers) continue
      const sectionSize = 2 ** Math.ceil(Math.log2(inQualif / qualifiers))
      if (sectionSize < 4 || sectionSize > 16) continue
      out.push({ teams, finalSize, qualifiers, sectionSize })
    }
  return out
}

export function generateQualifying(
  format: QualifyingFormat,
  orderedIds: readonly string[],
  seed: string,
) {
  const direct = format.finalSize - format.qualifiers
  const final = drawTemplate('TMC', format.finalSize)
  const section = drawTemplate('TMC', format.sectionSize)
  const finalPlacement = bracketPlacement(
    [...orderedIds.slice(0, direct), ...Array.from({ length: format.qualifiers }, (_, i) => QE(i))],
    format.finalSize,
    seed,
  )
  // Meilleures paires de qualification réparties en serpentin, une tête de série par section
  const groups = poolPlacement(orderedIds.slice(direct), format.qualifiers, 'serpentine', seed)
  const sections = groups.map((g, i) => bracketPlacement(g, format.sectionSize, `${seed}:q${i}`))
  return { final, finalPlacement, section, sections }
}

/** Joue qualifications puis final ; renvoie le rang de chaque paire et ses matchs joués. */
export function playQualifying(
  format: QualifyingFormat,
  orderedIds: readonly string[],
  seed: string,
  pick: (a: string, b: string, m: TemplateMatch) => string,
) {
  const { final, finalPlacement, section, sections } = generateQualifying(format, orderedIds, seed)
  const matches = new Map<string, number>()
  const sequence: { a: string; b: string }[] = []
  const count = (played: { a: string; b: string }[]) => {
    sequence.push(...played)
    for (const m of played) for (const t of [m.a, m.b]) matches.set(t, (matches.get(t) ?? 0) + 1)
  }
  const places = new Map<string, number>()
  const qualified: string[] = []
  const byRank = new Map<number, string[]>()
  sections.forEach((placement) => {
    const { played, places: p } = playDraw(section as DrawTemplate, placement, pick)
    count(played)
    for (const [team, rank] of p) {
      if (rank === 1) qualified.push(team)
      else byRank.set(rank, [...(byRank.get(rank) ?? []), team])
    }
  })
  // Perdants de qualif : les paires d'un même rang de section se départagent en TMC (rangs distincts)
  let next = format.finalSize + 1
  for (const rank of [...byRank.keys()].sort((a, b) => a - b)) {
    const group = (byRank.get(rank) ?? []).sort(
      (a, b) => orderedIds.indexOf(a) - orderedIds.indexOf(b),
    )
    if (group.length === 1) places.set(group[0] as string, next)
    else {
      const t = drawTemplate('TMC', drawSize(group.length))
      const { played, places: p } = playDraw(
        t,
        bracketPlacement(group, t.size, `${seed}:r${rank}`),
        pick,
      )
      count(played)
      for (const [team, r] of p) places.set(team, next + r - 1)
    }
    next += group.length
  }
  const resolved = finalPlacement.map((t) =>
    t?.startsWith('qe') ? (qualified[Number(t.slice(2)) - 1] ?? null) : t,
  )
  const { played, places: fp } = playDraw(final, resolved, pick)
  count(played)
  for (const [team, rank] of fp) places.set(team, rank)
  return { places, matches, sequence }
}

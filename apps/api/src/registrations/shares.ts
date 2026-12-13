/**
 * Tarifs par joueur et parts de paiement (13/12/2026) : chaque joueur d'une paire a sa part, au
 * plein tarif de l'épreuve ou à un tarif réduit (membre du club, jeune) appliqué d'office.
 */

type Rate = { id: string; kind: string; priceCents: number }
type PlayerLike = { clubName: string | null; birthYear: number | null }

const STOP = new Set(['padel', 'club', 'tennis', 'tc', 'pc', 'de', 'du', 'des', 'la', 'le', 'les'])

/** Nom de club comparable : sans accents, ponctuation ni mots génériques (« Padel Club de… »). */
export function clubKey(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .join(' ')
}

/** Joueur licencié au club organisateur, d'après le club de sa licence (MOJA, Ten'Up, saisie). */
export function isMember(player: PlayerLike, club: { name: string }) {
  if (!player.clubName) return false
  const a = clubKey(player.clubName)
  const b = clubKey(club.name)
  return (
    !!a && !!b && (a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b)))
  )
}

/** Moins de 18 ans dans l'année sportive du tournoi. */
export const isYouth = (player: PlayerLike, sportingYear: number) =>
  player.birthYear !== null && sportingYear - player.birthYear < 18

/** Tarif appliqué d'office : le moins cher des tarifs auxquels le joueur a droit, sinon le plein tarif. */
export function autoRate(
  base: number,
  rates: Rate[],
  player: PlayerLike,
  club: { name: string },
  sportingYear: number,
): { rateId: string | null; priceCents: number } {
  const eligible = rates.filter(
    (r) =>
      (r.kind === 'MEMBER' && isMember(player, club)) ||
      (r.kind === 'YOUTH' && isYouth(player, sportingYear)),
  )
  const best = eligible.sort((a, b) => a.priceCents - b.priceCents)[0]
  return best && best.priceCents < base
    ? { rateId: best.id, priceCents: best.priceCents }
    : { rateId: null, priceCents: base }
}

export type Pay = {
  shareId: string | null
  method: string
  status: string
  amountCents: number
  refundedCents: number
}
type Share = { id: string; priceCents: number }

/** Part d'un paiement qui compte (net des remboursements, frais de service exclus en ligne). */
export function credited(p: Pay, capCents: number) {
  if (!['SUCCEEDED', 'PARTIALLY_REFUNDED', 'DISPUTED'].includes(p.status)) return 0
  const net = p.amountCents - p.refundedCents
  return p.method === 'ONLINE' ? Math.max(0, Math.min(net, capCents)) : net
}

/**
 * Ce que chaque part a reçu : d'abord ses propres paiements, puis les paiements de la paire
 * (« payer pour les deux », saisies sans joueur) répartis dans l'ordre des parts.
 */
export function shareBalances(shares: Share[], payments: Pay[]) {
  const due = shares.reduce((s, x) => s + x.priceCents, 0)
  const paid = new Map(shares.map((s) => [s.id, 0]))
  let pool = 0
  for (const p of payments) {
    const share = p.shareId ? shares.find((s) => s.id === p.shareId) : undefined
    const cents = credited(p, share ? share.priceCents : due)
    if (share) paid.set(share.id, (paid.get(share.id) ?? 0) + cents)
    else pool += cents
  }
  for (const s of shares) {
    const take = Math.min(pool, Math.max(0, s.priceCents - (paid.get(s.id) ?? 0)))
    paid.set(s.id, (paid.get(s.id) ?? 0) + take)
    pool -= take
  }
  return shares.map((s) => ({
    id: s.id,
    priceCents: s.priceCents,
    paidCents: paid.get(s.id) ?? 0,
    remainingCents: Math.max(0, s.priceCents - (paid.get(s.id) ?? 0)),
  }))
}

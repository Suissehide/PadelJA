import { getMatchFormat, setsToWin } from './rules'
import type { AnyMatchFormat } from './types'

export type SetInput = { a: number; b: number; tbA?: number; tbB?: number }
export type ScoreCheck =
  | {
      ok: true
      winner: 'a' | 'b' /** Sets pour le classement de poule : super jeu décisif = 1 jeu à 0. */
      rankingSets: { a: number; b: number }[]
    }
  | { ok: false; error: string }

/** Jeu décisif (à 7) ou super jeu décisif (à 10) : atteindre la cible avec 2 points d'écart, sans dépasser. */
function tieBreakError(x: number, y: number, target: number, what: string): string | null {
  const [w, l] = x > y ? [x, y] : [y, x]
  if (w < target) return `${what} : le vainqueur doit atteindre ${target} points`
  if (w - l < 2) return `${what} : 2 points d'écart sont nécessaires`
  if (w > target && w - l !== 2)
    return `${what} : au-delà de ${target}, l'écart est exactement de 2`
  return null
}

function setError(s: SetInput, games: number, tieBreakAt: number, n: number): string | null {
  const [w, l] = s.a > s.b ? [s.a, s.b] : [s.b, s.a]
  const label = `Set ${n} (${s.a}-${s.b})`
  if (w === l) return `${label} : pas de vainqueur`
  if (w === games && l <= games - 2) return null
  // Jeu décisif à G-G (6-6 → 7-6) ou à (G-1)-(G-1) (8-8 → 9-8)
  const tbScore = tieBreakAt === games ? games + 1 : games
  if (tieBreakAt === games && w === games + 1 && l === games - 1) return null
  if (w === tbScore && l === tieBreakAt) {
    if (s.tbA === undefined && s.tbB === undefined) return null
    const err = tieBreakError(s.tbA ?? 0, s.tbB ?? 0, 7, `${label}, jeu décisif`)
    if (err) return err
    if ((s.tbA ?? 0) > (s.tbB ?? 0) !== s.a > s.b)
      return `${label} : le jeu décisif ne revient pas au vainqueur du set`
    return null
  }
  return `${label} : score impossible en ${games} jeux`
}

/** Set à l'avantage, sans jeu décisif (format libre) : G jeux avec 2 d'écart, puis 2 jeux d'écart exactement. */
function advantageSetError(s: SetInput, games: number, n: number): string | null {
  const [w, l] = s.a > s.b ? [s.a, s.b] : [s.b, s.a]
  if ((w === games && l <= games - 2) || (w > games && w - l === 2)) return null
  return `Set ${n} (${s.a}-${s.b}) : score impossible en ${games} jeux à l'avantage`
}

/** Contrôle d'un score final selon le format de match FFT ; renvoie le vainqueur. */
export function validateScore(code: AnyMatchFormat, score: readonly SetInput[]): ScoreCheck {
  const f = typeof code === 'string' ? getMatchFormat(code) : code
  const toWin = setsToWin(f)
  const won = { a: 0, b: 0 }
  const rankingSets: { a: number; b: number }[] = []
  for (const [i, s] of score.entries()) {
    if (won.a === toWin || won.b === toWin)
      return { ok: false, error: `Set ${i + 1} en trop : le match était fini` }
    if (s.a < 0 || s.b < 0) return { ok: false, error: 'Score négatif' }
    const superTb = f.sets === 0 || (f.superTieBreak && i === f.sets)
    const err = superTb
      ? tieBreakError(
          s.a,
          s.b,
          10,
          f.sets === 0 ? 'Super jeu décisif' : `Super jeu décisif (${s.a}-${s.b})`,
        )
      : i < f.sets
        ? f.tieBreakAt === null
          ? advantageSetError(s, f.gamesPerSet, i + 1)
          : setError(s, f.gamesPerSet, f.tieBreakAt, i + 1)
        : `Set ${i + 1} en trop`
    if (err) return { ok: false, error: err }
    won[s.a > s.b ? 'a' : 'b']++
    rankingSets.push(superTb ? { a: s.a > s.b ? 1 : 0, b: s.a > s.b ? 0 : 1 } : { a: s.a, b: s.b })
  }
  if (won.a < toWin && won.b < toWin)
    return { ok: false, error: 'Score incomplet : le match n’est pas fini' }
  return { ok: true, winner: won.a > won.b ? 'a' : 'b', rankingSets }
}

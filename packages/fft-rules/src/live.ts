import { getMatchFormat, setsToWin } from './rules'
import type { SetInput } from './score'
import type { AnyMatchFormat } from './types'

export type Side = 'a' | 'b'
export type LiveScore = {
  /** Sets terminés puis set en cours (jeux, ou points du super jeu décisif). */
  sets: SetInput[]
  /** Points du jeu en cours : « 15 », « 40 », « AV », ou points du jeu décisif. */
  game: { a: string; b: string }
  /** Jeu en cours : normal, jeu décisif à 7 ou super jeu décisif à 10. */
  mode: 'game' | 'tieBreak' | 'superTieBreak'
  winner: Side | null
}

const LABEL = ['0', '15', '30', '40']
const other = (s: Side): Side => (s === 'a' ? 'b' : 'a')

/** Score en direct reconstruit à partir de la suite des points gagnés, selon le format FFT du match. */
export function liveScore(code: AnyMatchFormat, points: readonly Side[]): LiveScore {
  const f = typeof code === 'string' ? getMatchFormat(code) : code
  const toWin = setsToWin(f)
  const done: SetInput[] = []
  const won = { a: 0, b: 0 }
  let games = { a: 0, b: 0 }
  let pts = { a: 0, b: 0 }
  let winner: Side | null = null
  const isSuper = () => f.sets === 0 || (f.superTieBreak && done.length === f.sets)
  const mode = (): LiveScore['mode'] =>
    isSuper()
      ? 'superTieBreak'
      : f.tieBreakAt !== null && games.a === games.b && games.a === f.tieBreakAt
        ? 'tieBreak'
        : 'game'
  const closeSet = (s: SetInput, w: Side) => {
    done.push(s)
    won[w]++
    games = { a: 0, b: 0 }
    pts = { a: 0, b: 0 }
    if (won[w] === toWin) winner = w
  }

  for (const p of points) {
    if (winner) break
    pts[p]++
    const [mine, theirs] = [pts[p], pts[other(p)]]
    const m = mode()
    if (m !== 'game') {
      const target = m === 'superTieBreak' ? 10 : 7
      if (mine < target || mine - theirs < 2) continue
      if (m === 'superTieBreak') closeSet({ a: pts.a, b: pts.b }, p)
      else
        closeSet(
          {
            a: games.a + (p === 'a' ? 1 : 0),
            b: games.b + (p === 'b' ? 1 : 0),
            tbA: pts.a,
            tbB: pts.b,
          },
          p,
        )
      continue
    }
    // Point décisif à 40-40 : le point suivant gagne le jeu
    const gameWon = f.decidingPoint
      ? mine >= 4 && (theirs < 3 || mine > theirs)
      : mine >= 4 && mine - theirs >= 2
    if (!gameWon) continue
    games[p]++
    pts = { a: 0, b: 0 }
    if (games[p] >= f.gamesPerSet && games[p] - games[other(p)] >= 2) closeSet({ ...games }, p)
  }

  const m = mode()
  const current: SetInput[] = winner
    ? []
    : [m === 'superTieBreak' ? { a: pts.a, b: pts.b } : { ...games }]
  const label = (x: Side): string => {
    if (m !== 'game') return String(pts[x])
    const [mine, theirs] = [pts[x], pts[other(x)]]
    if (mine >= 3 && theirs >= 3) return mine > theirs ? 'AV' : '40'
    return LABEL[Math.min(mine, 3)] ?? '40'
  }
  return {
    sets: [...done, ...current],
    game: winner ? { a: '', b: '' } : { a: label('a'), b: label('b') },
    mode: m,
    winner,
  }
}

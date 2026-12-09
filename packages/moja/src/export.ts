/** Ligne du classement final à renvoyer à MOJA. */
export type RankingRow = {
  event: string
  from: number
  to: number
  points: number
  status: string
  players: { licence: string; lastName: string; firstName: string }[]
}

// ponytail: colonnes provisoires (séparateur « ; », BOM UTF-8 pour Excel) ; à aligner octet par octet sur le fichier de référence MOJA (PJA-4)
export const RANKING_HEADER = [
  'Epreuve',
  'Rang',
  'Rang max',
  'Licence J1',
  'Nom J1',
  'Prenom J1',
  'Licence J2',
  'Nom J2',
  'Prenom J2',
  'Points',
  'Statut',
]

const cell = (v: string | number) => {
  const s = String(v)
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Fichier de classement final (CSV) pour l'import MOJA. */
export function rankingCsv(rows: readonly RankingRow[]): string {
  const lines = [
    RANKING_HEADER,
    ...rows.map((r) => {
      const [a, b] = r.players
      return [
        r.event,
        r.from,
        r.to,
        a?.licence ?? '',
        a?.lastName ?? '',
        a?.firstName ?? '',
        b?.licence ?? '',
        b?.lastName ?? '',
        b?.firstName ?? '',
        r.points,
        r.status,
      ]
    }),
  ]
  return `﻿${lines.map((l) => l.map(cell).join(';')).join('\r\n')}\r\n`
}

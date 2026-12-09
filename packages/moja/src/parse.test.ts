import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseMojaFile, parseRows, UnknownTemplateError } from './parse'
import { mojaImportSchema } from './types'

const HEAD = [
  ['Tournoi Open du Lac P100 Messieurs'],
  ['Club : TC du Lac', '', 'Homologation n° 2026123456'],
  ['Du 12/12/2026 au 13/12/2026'],
  [],
]
const PAIRS_HEADER = [
  'Nom J1',
  'Prénom J1',
  'Licence J1',
  'Classement J1',
  'Sexe J1',
  'Date de naissance J1',
  'Nom J2',
  'Prénom J2',
  'Licence J2',
  'Classement J2',
  'Sexe J2',
  'Date de naissance J2',
  'Statut',
]
const pairRow = (n: number, status = '', sex2 = 'H') => [
  `dupont${n}`,
  'jean-marc',
  1000000 + n * 2,
  100 + n,
  'H',
  '03/04/1990',
  `martin${n}`,
  'anne sophie',
  ` ${1000001 + n * 2} `,
  'NC',
  sex2,
  '1992',
  status,
]

const book = (sheets: Record<string, unknown[][]>) => {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name)
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

describe('parser MOJA', () => {
  it('une paire par ligne : métadonnées, normalisation, statuts, clé stable, poids', () => {
    const rows = [
      ...HEAD,
      PAIRS_HEADER,
      pairRow(1),
      pairRow(2, 'Q'),
      pairRow(3, 'WC'),
      pairRow(4, "Liste d'attente"),
    ]
    const out = mojaImportSchema.parse(parseRows(rows))
    expect(out.template).toBe('moja-paires-v1')
    expect(out.metadata).toMatchObject({
      club: 'TC du Lac',
      mojaId: '2026123456',
      category: 'P100',
      gender: 'MEN',
      startsOn: '2026-12-12',
      endsOn: '2026-12-13',
    })
    expect(out.pairs.map((p) => p.status)).toEqual(['MAIN', 'QUALIFYING', 'WILDCARD', 'WAITLIST'])
    const [first] = out.pairs
    expect(first?.players[0]).toMatchObject({
      lastName: 'DUPONT1',
      firstName: 'Jean-Marc',
      licence: '1000002',
      ranking: 101,
      sex: 'M',
      birthYear: 1990,
    })
    expect(first?.players[1]).toMatchObject({
      firstName: 'Anne Sophie',
      licence: '1000003',
      ranking: null,
      birthYear: 1992,
    })
    expect(first?.key).toBe('1000002-1000003')
    expect(first?.weight).toBeNull()
    expect(out.warnings).toEqual([])
    // La clé ne dépend pas de l'ordre des joueurs
    const swapped = parseRows([
      PAIRS_HEADER,
      [...pairRow(1).slice(6, 12), ...pairRow(1).slice(0, 6), ''],
    ])
    expect(swapped.pairs[0]?.key).toBe(first?.key)
  })

  it('un joueur par ligne, section « Liste d’attente » et colonnes en désordre', () => {
    const rows = [
      ['N° équipe', 'Licence', 'Prénom', 'Nom', 'Clt'],
      [1, '123', 'Léa', 'Roux', 500],
      [1, '456', 'Zoé', 'Blanc', 700],
      ['LISTE D’ATTENTE'],
      [2, '789', 'Inès', 'Noir', 900],
      [2, '1011', 'Eva', 'Gris', 1100],
    ]
    const out = parseRows(rows)
    expect(out.layout).toBe('player-per-row')
    expect(out.pairs).toHaveLength(2)
    expect(out.pairs[0]).toMatchObject({ status: 'MAIN', weight: 1200, key: '0000123-0000456' })
    expect(out.pairs[1]?.status).toBe('WAITLIST')
  })

  it('contrôles : doublons, licence absente, paire incomplète, mixité, âge, JAP inscrit', () => {
    const noLicence = pairRow(5)
    noLicence[8] = ''
    const incomplete = pairRow(6).map((c, i) => (i >= 6 && i < 12 ? '' : c))
    const dup = pairRow(7)
    dup[2] = 1000002 // même joueur que la paire 1
    const rows = [
      PAIRS_HEADER,
      pairRow(1),
      pairRow(1),
      noLicence,
      incomplete,
      dup,
      pairRow(8, '', 'F'),
    ]
    const out = parseRows(rows, {
      event: { gender: 'MEN', ageGroup: 'U18' },
      sportingYear: 2027,
      refereeLicences: ['1000017'],
    })
    const codes = out.warnings.map((w) => w.code)
    for (const code of [
      'DUPLICATE_PAIR',
      'MISSING_LICENCE',
      'INCOMPLETE_PAIR',
      'DUPLICATE_PLAYER',
      'MIXED_MISMATCH',
      'AGE_MISMATCH',
      'REFEREE_PLAYING',
    ])
      expect(codes).toContain(code)
    expect(out.pairs.map((p) => p.row)).toEqual([2, 6, 7])
  })

  it('format inconnu : erreur avec l’en-tête probable ; gabarit enregistré accepté', () => {
    const rows = [
      ['Joueur A', 'Lic A', 'Joueur B', 'Lic B'],
      ['Roux', '1', 'Blanc', '2'],
    ]
    expect(() => parseRows(rows)).toThrow(UnknownTemplateError)
    try {
      parseRows(rows)
    } catch (e) {
      expect((e as UnknownTemplateError).header).toEqual(rows[0])
    }
    const custom = {
      id: 'club-demo-1',
      layout: 'pair-per-row' as const,
      columns: {
        lastName1: ['Joueur A'],
        firstName1: ['Prénom A'],
        licence1: ['Lic A'],
        lastName2: ['Joueur B'],
        firstName2: ['Prénom B'],
        licence2: ['Lic B'],
      },
    }
    // Prénoms absents du fichier : un champ requis manque, le gabarit ne colle pas
    expect(() => parseRows(rows, { templates: [custom] })).toThrow(UnknownTemplateError)
    custom.columns.firstName1 = ['Joueur A']
    custom.columns.firstName2 = ['Joueur B']
    expect(parseRows(rows, { templates: [custom] }).pairs).toHaveLength(1)
  })

  it('fichier xlsx à plusieurs feuilles : le nom de feuille donne le statut', () => {
    const data = book({
      Inscrits: [...HEAD, PAIRS_HEADER, pairRow(1), pairRow(2)],
      "Liste d'attente": [PAIRS_HEADER, pairRow(3)],
      Notes: [['rien à lire']],
    })
    const out = parseMojaFile(data)
    expect(out.pairs.map((p) => p.status)).toEqual(['MAIN', 'MAIN', 'WAITLIST'])
    expect(out.metadata.category).toBe('P100')
  })

  it('csv et date Excel', () => {
    const csv = `${PAIRS_HEADER.join(';')}\nRoux;Léa;123;10;F;33000;Blanc;Zoé;456;20;F;2001;\n`
    const out = parseMojaFile(new TextEncoder().encode(csv))
    expect(out.pairs[0]?.players[0].birthYear).toBe(1990)
  })

  it('200 paires en moins de 2 secondes', () => {
    const data = book({
      Inscrits: [...HEAD, PAIRS_HEADER, ...Array.from({ length: 200 }, (_, i) => pairRow(i + 1))],
    })
    const t = performance.now()
    const out = parseMojaFile(data)
    expect(out.pairs).toHaveLength(200)
    expect(performance.now() - t).toBeLessThan(2000)
  })
})

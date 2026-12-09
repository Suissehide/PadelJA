import { describe, expect, it } from 'vitest'
import { parseRows } from './parse'

/** Tableur tenu à la main par un club (PJA-112). */
describe('import générique d’un tableur', () => {
  const rows = [
    ['Inscrits tournoi de Noël'],
    ['Nom', 'Prénom', 'Licence', 'Nom partenaire', 'Prénom partenaire', 'Classement'],
    ['Martin', 'Léa', '1234567', 'Durand', 'Max', '1200'],
    ['Petit', 'Zoé', '', 'Roux', 'Ana', ''],
    ['Inconnu', 'Tom', '', 'Roux', 'Ana', ''],
  ]

  it('reconnaît les colonnes et retrouve la licence par le nom dans la base du club', () => {
    const out = parseRows(rows, {
      knownPlayers: [
        { licence: '7654321', lastName: 'DURAND', firstName: 'Max', birthYear: null },
        { licence: '1111111', lastName: 'PETIT', firstName: 'Zoé', birthYear: 1995 },
        { licence: '2222222', lastName: 'ROUX', firstName: 'Ana', birthYear: null },
      ],
    })
    expect(out.template).toBe('tableur-v1')
    expect(out.pairs.map((p) => p.players.map((x) => x.licence))).toEqual([
      ['1234567', '7654321'],
      ['1111111', '2222222'],
    ])
    // Joueur inconnu sans licence : ligne signalée, corrigeable
    expect(out.warnings.map((w) => w.code)).toContain('MISSING_LICENCE')
  })
})

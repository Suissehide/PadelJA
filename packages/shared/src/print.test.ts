import { describe, expect, it } from 'vitest'
import { drawHtml, printName, registrationsHtml, teamLabels } from './print'

const p = (lastName: string, birthYear: number | null, ranking: number | null = null) => ({
  firstName: 'Léa',
  lastName,
  birthYear,
  ranking,
})
const all = { rankings: true, scores: true, blank: false }

describe('impression', () => {
  it('masque le nom des moins de 15 ans', () => {
    expect(printName(p('DURAND', 2015), true, 2027)).toBe('Léa D.')
    expect(printName(p('DURAND', 2010), true, 2027)).toBe('DURAND')
    expect(printName(p('DURAND', null), true, 2027)).toBe('DURAND')
  })

  it('joueur opposé à l’affichage : « Joueur masqué » en public, nom pour le JAP', () => {
    const hidden = { ...p('DURAND', 1990), hideName: true }
    expect(printName(hidden, true, 2027)).toBe('Joueur masqué')
    expect(printName(hidden, false, 2027)).toBe('DURAND')
    expect(printName(p('DURAND', 2015), false, 2027)).toBe('DURAND')
  })

  it('liste des inscrits : WC numérotée, classements en option, HTML échappé', () => {
    const regs = [
      {
        teamId: 't1',
        players: [p('A<B', null, 120), p('C', null)],
        status: 'WILDCARD' as const,
        seed: null,
        wildcardNumber: 2,
        waitlistRank: null,
      },
    ]
    const html = registrationsHtml('Open', regs, all)
    expect(html).toContain('A&lt;B (120) / C')
    expect(html).toContain('WC2')
    expect(teamLabels(regs, { ...all, rankings: false }).get('t1')).toBe('A<B / C')
  })

  it('tableau vierge : ni noms ni scores', () => {
    const draw = {
      stageId: 's',
      format: 'TMC',
      size: 4,
      seed: 'x',
      places: [],
      matches: [
        {
          id: 'm',
          round: 1,
          order: 0,
          section: '1-4',
          label: 'Demi-finales',
          teamAId: 't1',
          teamBId: 't2',
          teamA: 'X',
          teamB: 'Y',
          status: 'FINISHED' as const,
          score: [{ a: 9, b: 3 }],
          winnerId: 't1',
          walkover: null,
          version: 1,
        },
      ],
    }
    const labels = new Map([['t1', 'DURAND / LEROY']])
    expect(drawHtml('Open', draw, labels, all)).toContain('9-3')
    expect(drawHtml('Open', draw, labels, all)).toContain('DURAND / LEROY')
    const blank = drawHtml('Open', draw, labels, { ...all, blank: true })
    expect(blank).not.toContain('DURAND')
    expect(blank).not.toContain('9-3')
  })
})

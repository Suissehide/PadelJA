import { describe, expect, it } from 'vitest'
import { launchQueue, type QueueMatch } from './queue'

const m = (id: string, teams: string[], extra: Partial<QueueMatch> = {}): QueueMatch => ({
  id,
  teams,
  status: 'PENDING',
  after: [],
  restMin: 30,
  ...extra,
})

describe('file de lancement', () => {
  it('prêt seulement si pointées, reposées, sans match en cours et dépendances terminées', () => {
    const matches = [
      m('done', ['1', '2'], { status: 'FINISHED', finishedAt: 100 }),
      m('live', ['5', '6'], { status: 'IN_PROGRESS' }),
      m('rest', ['1', '3'], { scheduledAt: 110 }),
      m('ok', ['3', '4'], { scheduledAt: 200 }),
      m('absent', ['7', '8'], { scheduledAt: 50 }),
      m('busy', ['5', '9'], { scheduledAt: 60 }),
      m('next', ['2', '4'], { after: ['live'] }),
    ]
    const q = launchQueue(matches, new Set(['1', '2', '3', '4', '5', '9']), 120)
    expect(q[0]).toEqual({ id: 'ok', ready: true, reasons: [], waitingMin: null, onlyRest: false })
    expect(q.find((x) => x.id === 'rest')).toMatchObject({ waitingMin: 20, onlyRest: true })
    const why = Object.fromEntries(q.map((x) => [x.id, x.reasons]))
    expect(why.rest).toEqual(['Repos encore 10 min'])
    expect(why.absent).toEqual(['Paire non pointée'])
    expect(why.busy).toEqual(['Paire en train de jouer'])
    expect(why.next).toEqual(['Match précédent non terminé', 'Repos encore 10 min'])
    expect(q.map((x) => x.id)).not.toContain('done')
  })
})

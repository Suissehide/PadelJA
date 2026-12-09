import { describe, expect, it } from 'vitest'
import { tournamentStatusSchema } from './enums'
import {
  canEditEvents,
  canEditTournament,
  canTransition,
  createTournamentSchema,
  TOURNAMENT_TRANSITIONS,
  updateEventSchema,
} from './tournaments'

describe('cycle de vie du tournoi', () => {
  it('chaque statut a ses transitions, toutes vers des statuts connus', () => {
    for (const s of tournamentStatusSchema.options)
      for (const to of TOURNAMENT_TRANSITIONS[s])
        expect(tournamentStatusSchema.options).toContain(to)
  })

  it('suit l’ordre brouillon → archivé et refuse les sauts', () => {
    expect(canTransition('DRAFT', 'REGISTRATION_OPEN')).toBe(true)
    expect(canTransition('DRAFT', 'IN_PROGRESS')).toBe(false)
    expect(canTransition('FINISHED', 'EXPORTED')).toBe(true)
    expect(canTransition('ARCHIVED', 'DRAFT')).toBe(false)
  })

  it('épreuves figées dès la publication des tableaux, infos figées à la fin', () => {
    expect(canEditEvents('REGISTRATION_CLOSED')).toBe(true)
    expect(canEditEvents('DRAWS_PUBLISHED')).toBe(false)
    expect(canEditTournament('IN_PROGRESS')).toBe(true)
    expect(canEditTournament('FINISHED')).toBe(false)
  })
})

describe('création', () => {
  const base = {
    name: 'Open du Lac',
    startsOn: '2026-12-12',
    endsOn: '2026-12-13',
    courtIds: [],
    events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 16 }],
  }
  it('valeurs par défaut : seniors, gratuit, 9 h-22 h', () => {
    const parsed = createTournamentSchema.parse(base)
    expect(parsed.events[0]).toMatchObject({ ageGroup: 'SENIOR', priceCents: 0 })
    expect(parsed.dayStartsAt).toBe('09:00')
  })
  it('refuse une fin avant le début et un tournoi sans épreuve', () => {
    expect(createTournamentSchema.safeParse({ ...base, endsOn: '2026-12-11' }).success).toBe(false)
    expect(createTournamentSchema.safeParse({ ...base, events: [] }).success).toBe(false)
  })
})

describe('updateEventSchema', () => {
  it('un PATCH partiel ne remet aucun champ à sa valeur par défaut', () => {
    expect(updateEventSchema.parse({ offerHours: 0 })).toEqual({ offerHours: 0 })
  })
})

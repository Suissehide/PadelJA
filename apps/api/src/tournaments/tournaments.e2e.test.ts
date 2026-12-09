import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

type Detail = {
  id: string
  code: string
  status: string
  startsOn: string
  endsOn: string
  rulesVersion: string
  courtIds: string[]
  events: { id: string; category: string }[]
}

describe.skipIf(!hasDatabase)(
  'Tournois : création, cycle de vie, duplication (base du seed)',
  () => {
    let app: INestApplication
    let base = ''
    const created: string[] = []
    const prisma = testPrisma()

    const call = async (path: string, user: string, method = 'GET', body?: unknown) => {
      const res = await fetch(`${base}${path}`, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
      })
      return { status: res.status, body: res.status === 204 ? null : await res.json() }
    }

    beforeAll(async () => {
      const { AppModule } = await import('../app.module.js')
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
      app = moduleRef.createNestApplication()
      await app.listen(0)
      base = await app.getUrl()
    })

    afterAll(async () => {
      await prisma.tournament.deleteMany({ where: { id: { in: created } } })
      await prisma.$disconnect()
      await app?.close()
    })

    const newTournament = async () => {
      const courts = await prisma.court.findMany({ where: { clubId: 'club-demo' }, take: 2 })
      const res = await call('/clubs/club-demo/tournaments', 'jap-demo', 'POST', {
        name: 'Tournoi de test',
        startsOn: '2027-01-16',
        endsOn: '2027-01-17',
        courtIds: courts.map((c) => c.id),
        dayStartsAt: '09:00',
        dayEndsAt: '20:00',
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 16 },
          { category: 'P100', gender: 'WOMEN', matchFormat: 'B2', maxTeams: 12, priceCents: 4000 },
        ],
      })
      expect(res.status).toBe(201)
      const t = res.body as Detail
      created.push(t.id)
      return t
    }

    it('un JAP crée un tournoi à deux épreuves ; règles figées, JAP principal, journal', async () => {
      const t = await newTournament()
      expect(t.events).toHaveLength(2)
      expect(t.courtIds).toHaveLength(2)
      expect(t.rulesVersion).toBe('2026-2027')
      expect(t.status).toBe('DRAFT')
      const mine = (await call('/tournaments', 'jap-demo')).body as { id: string }[]
      expect(mine.map((m) => m.id)).toContain(t.id)
      const log = (await call(`/tournaments/${t.id}/log`, 'jap-demo')).body as { action: string }[]
      expect(log.map((l) => l.action)).toContain('created')
    })

    it('refuse une catégorie inconnue, un format sans point décisif chez les jeunes, l’adjoint', async () => {
      const event = (e: object) => ({
        name: 'X',
        startsOn: '2027-01-16',
        endsOn: '2027-01-16',
        courtIds: [],
        events: [e],
      })
      const p1500 = await call(
        '/clubs/club-demo/tournaments',
        'jap-demo',
        'POST',
        event({ category: 'P1500', gender: 'MEN', matchFormat: 'B2', maxTeams: 8 }),
      )
      expect(p1500.status).toBe(400)
      const youth = await call(
        '/clubs/club-demo/tournaments',
        'jap-demo',
        'POST',
        event({ category: 'P25', gender: 'MEN', ageGroup: 'U14', matchFormat: 'B1', maxTeams: 8 }),
      )
      expect(youth.status).toBe(400)
      const assistant = await call(
        '/clubs/club-demo/tournaments',
        'adjoint-demo',
        'POST',
        event({ category: 'P25', gender: 'MEN', matchFormat: 'B2', maxTeams: 8 }),
      )
      expect(assistant.status).toBe(403)
    })

    it('cycle de vie : transitions journalisées, sauts refusés, épreuves figées après publication', async () => {
      const t = await newTournament()
      const go = (status: string) =>
        call(`/tournaments/${t.id}/status`, 'jap-demo', 'POST', { status })
      expect((await go('IN_PROGRESS')).status).toBe(409)
      for (const s of ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED'])
        expect((await go(s)).status).toBe(201)

      // Épreuves encore modifiables tant que les tableaux ne sont pas publiés
      const added = await call(`/tournaments/${t.id}/events`, 'jap-demo', 'POST', {
        category: 'P25',
        gender: 'MIXED',
        matchFormat: 'C2',
        maxTeams: 8,
      })
      expect(added.status).toBe(201)

      expect((await go('DRAWS_PUBLISHED')).status).toBe(201)
      const blocked = await call(
        `/tournaments/${t.id}/events/${t.events[0]?.id}`,
        'jap-demo',
        'PATCH',
        { maxTeams: 24 },
      )
      expect(blocked.status).toBe(409)
      expect(
        (
          await call(`/tournaments/${t.id}/events`, 'jap-demo', 'POST', {
            category: 'P25',
            gender: 'MEN',
            matchFormat: 'C2',
            maxTeams: 8,
          })
        ).status,
      ).toBe(409)
      expect(
        (
          await call(`/tournaments/${t.id}/status`, 'adjoint-demo', 'POST', {
            status: 'IN_PROGRESS',
          })
        ).status,
      ).toBe(403)

      const log = (await call(`/tournaments/${t.id}/log`, 'jap-demo')).body as {
        action: string
        details: { to?: string }
      }[]
      expect(log.filter((l) => l.action === 'status').map((l) => l.details.to)).toEqual([
        'DRAWS_PUBLISHED',
        'REGISTRATION_CLOSED',
        'REGISTRATION_OPEN',
      ])
    })

    it('duplication : épreuves, pistes et horaires repris, dates décalées, aucune paire', async () => {
      const t = await newTournament()
      const res = await call(`/tournaments/${t.id}/duplicate`, 'jap-demo', 'POST', {
        startsOn: '2027-01-23',
      })
      expect(res.status).toBe(201)
      const copy = res.body as Detail
      created.push(copy.id)
      expect(copy.code).not.toBe(t.code)
      expect(copy.status).toBe('DRAFT')
      expect([copy.startsOn, copy.endsOn]).toEqual(['2027-01-23', '2027-01-24'])
      expect(copy.events.map((e) => e.category)).toEqual(['P100', 'P100'])
      expect(copy.courtIds.sort()).toEqual([...t.courtIds].sort())
      expect(await prisma.registration.count({ where: { event: { tournamentId: copy.id } } })).toBe(
        0,
      )
    })
  },
)

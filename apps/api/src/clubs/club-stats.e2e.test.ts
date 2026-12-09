import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const CLUB = 'club-stats-e2e'

/** Espace club (PJA-72) : statistiques et page publique. Licences 90… */
describe.skipIf(!hasDatabase)('Espace club (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  const ids: string[] = []
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const tournament = async (name: string, startsOn: string, open = true) => {
    const t = (
      await call('POST', `/clubs/${CLUB}/tournaments`, {
        name,
        startsOn,
        endsOn: startsOn,
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4, priceCents: 2000 },
        ],
      })
    ).body
    ids.push(t.id)
    if (open)
      await prisma.tournament.update({ where: { id: t.id }, data: { status: 'REGISTRATION_OPEN' } })
    return t
  }
  const register = async (eventId: string) => {
    await fetch(`${base}/public/events/${eventId}/registrations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        players: [0, 1].map((j) => ({
          licence: `900000${j}`,
          firstName: 'Fidèle',
          lastName: `Joueur ${j}`,
          sex: 'M',
          birthYear: 1990,
          ranking: 600,
        })),
        email: 'fidele@example.test',
        phone: '0600000000',
        availability: '',
        consent: true,
        website: '',
        elapsedMs: 20_000,
      }),
    })
    return prisma.registration.findFirstOrThrow({ where: { eventId } })
  }

  const cleanup = async () => {
    await prisma.payment.deleteMany({
      where: { registration: { event: { tournament: { clubId: CLUB } } } },
    })
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({ where: { members: { some: { player: { clubId: CLUB } } } } })
    await prisma.player.deleteMany({ where: { clubId: CLUB } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await cleanup()
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Club stats e2e',
        city: 'Bordeaux',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app.close()
  })

  it('remplissage, encaissements, joueurs fidèles, page publique sans les brouillons', async () => {
    const a = await tournament('Stats A', '2027-03-06')
    const b = await tournament('Stats B', '2027-04-03')
    await tournament('Brouillon', '2027-05-01', false)
    const regA = await register(a.events[0].id)
    await register(b.events[0].id)
    expect(
      (
        await call('POST', `/tournaments/${a.id}/payments/on-site`, {
          teamId: regA.teamId,
          method: 'CASH',
          clientRef: 'e2e-stats-1',
        })
      ).status,
    ).toBe(204)

    const stats = (await call('GET', `/clubs/${CLUB}/stats`)).body
    expect(stats.totals).toMatchObject({
      tournaments: 2,
      teams: 2,
      onSiteCents: 2000,
      onlineCents: 0,
    })
    expect(stats.tournaments.find((t: AnyBody) => t.id === a.id)).toMatchObject({
      teams: 1,
      capacity: 4,
      daysToFill: null,
      onSiteCents: 2000,
      events: [{ label: 'P100 Messieurs', teams: 1, capacity: 4 }],
    })
    expect(stats.categories).toEqual([
      { label: 'P100 Messieurs', teams: 2, capacity: 8, tournaments: 2 },
    ])
    expect(stats.players).toHaveLength(2)
    expect(stats.players[0]).toMatchObject({ tournaments: 2, categories: ['P100 Messieurs'] })

    const res = await fetch(`${base}/public/clubs/${CLUB}`)
    const pub = (await res.json()) as AnyBody
    expect(pub).toMatchObject({ name: 'Club stats e2e', city: 'Bordeaux' })
    expect(pub.tournaments.map((t: AnyBody) => t.name)).toEqual(['Stats A', 'Stats B'])
    expect(pub.tournaments[0]).toMatchObject({ registrationOpen: true, events: ['P100 Messieurs'] })
    expect((await fetch(`${base}/public/clubs/inconnu`)).status).toBe(404)
  })
})

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { planCut, RegistrationsService } from './registrations.service'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-cut-e2e'

describe('planCut (PJA-103)', () => {
  const r = (id: string, weight: number | null, status = 'CONFIRMED', t = 0) =>
    ({ id, weight, status, createdAt: new Date(t) }) as Parameters<typeof planCut>[1][number]
  it('retient au poids, non classées et WC à part', () => {
    const plan = planCut(2, [
      r('a', 900),
      r('b', null),
      r('c', 300, 'WAITLIST'),
      r('d', 900, 'CONFIRMED', -1),
      r('wc', 10, 'WILDCARD'),
      r('x', 1, 'WITHDRAWN'),
    ])
    expect(plan).toEqual({ retained: ['c', 'd'], waitlist: ['a', 'b'] })
    expect(planCut(-1, [r('a', 1)]).retained).toEqual([])
  })
})

/** Cut à J-n (PJA-103), licences 77… */
describe.skipIf(!hasDatabase)('Cut des inscriptions (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const req = async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const register = (n: number, ranking: number) =>
    req(`/public/events/${eventId}/registrations`, 'POST', {
      players: [0, 1].map((k) => ({
        licence: `77${String(n * 2 + k).padStart(5, '0')}`,
        firstName: 'Cut',
        lastName: `Paire ${n}${k}`,
        sex: 'M',
        birthYear: 1990,
        ranking,
      })),
      email: `cut${n}@example.test`,
      phone: '0600000000',
      availability: '',
      consent: true,
      website: '',
      elapsedMs: 20_000,
    })
  const cleanup = async () => {
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '77' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '77' } } })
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
        name: 'Cut e2e',
        city: 'Pau',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t = await req(`/clubs/${CLUB}/tournaments`, 'POST', {
      name: 'Test cut',
      startsOn: '2027-05-08',
      endsOn: '2027-05-08',
      courtIds: [],
      events: [{ category: 'P500', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
    })
    if (t.status !== 201) throw new Error(JSON.stringify(t.body))
    tournamentId = t.body.id
    eventId = t.body.events[0].id
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('retient les paires au poids à la date du cut, la plus forte arrivée en dernier comprise', async () => {
    // Quatre paires faibles prennent les places, la plus forte arrive en liste d'attente
    for (const [n, ranking] of [
      [1, 5000],
      [2, 3000],
      [3, 4000],
      [5, 4500],
      [4, 100],
    ] as const) {
      const res = await register(n, ranking)
      if (res.status !== 201) throw new Error(JSON.stringify(res.body))
    }
    const regs = () =>
      prisma.registration.findMany({
        where: { eventId },
        include: { team: { include: { members: { include: { player: true } } } } },
      })
    const statusOf = async (n: number) =>
      (await regs()).find((r) =>
        r.team.members.some((m) => m.player.licence === `77${String(n * 2).padStart(5, '0')}`),
      )?.status
    expect(await statusOf(4)).toBe('WAITLIST')

    const path = `/tournaments/${tournamentId}/events/${eventId}`
    // Cut dans le futur : la tâche ne fait rien
    const later = new Date(Date.now() + 86_400_000).toISOString()
    expect((await req(path, 'PATCH', { cutAt: later })).body.cutAt).toBe(later)
    const service = app.get(RegistrationsService)
    await service.runDueCuts()
    expect(await statusOf(4)).toBe('WAITLIST')
    // Aperçu : la paire 1 (poids 10 000) sortirait
    const preview = await req(`${path}/registrations/cut`)
    expect(preview.body.retained).toHaveLength(4)
    expect(preview.body.waitlist).toHaveLength(1)

    // Avancé à maintenant : exécuté une seule fois
    await req(path, 'PATCH', { cutAt: new Date(Date.now() - 1000).toISOString() })
    await service.runDueCuts()
    expect(await statusOf(4)).toBe('CONFIRMED')
    expect(await statusOf(1)).toBe('WAITLIST')
    const done = await req(`${path}/registrations/cut`)
    expect(done.body.cutDoneAt).not.toBeNull()
    expect(done.body.waitlist).toEqual(preview.body.waitlist)
    const log = await prisma.tournamentLog.findFirst({
      where: { tournamentId, action: 'event.cut' },
    })
    expect(log?.details).toMatchObject({ retained: 4, waitlist: 1, demoted: 1 })

    // Page publique : la date du cut disparaît une fois passé
    const t = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })
    const page = await req(`/public/tournaments/${t.code}/registration`)
    expect(page.body.events[0].cutAt).toBeNull()
  })
})

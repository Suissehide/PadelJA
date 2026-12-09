import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-balls-e2e'

/** Suivi des balles (PJA-93). */
describe.skipIf(!hasDatabase)('Suivi des balles (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  let courtId = ''
  const req = async (
    path: string,
    method = 'GET',
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo', ...headers },
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)
  const cleanup = async () => {
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({ where: { members: { some: { player: { clubId: CLUB } } } } })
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
        name: 'Balles e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    courtId = (await prisma.court.create({ data: { clubId: CLUB, name: 'P1', position: 1 } })).id
    const res = await fetch(`${base}/clubs/${CLUB}/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test balles',
        startsOn: '2027-02-13',
        endsOn: '2027-02-13',
        courtIds: [courtId],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 16 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 8; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(7_900_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Balle${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    await ev('/draw', 'POST', { format: 'TDL', confirm: true })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('estimation P100 (piste + demies + finale), boîtes ouvertes rejouables, coût au rapport', async () => {
    const before = (await req('/balls')).body
    // 1 piste × 1 jour + 2 demies + finale (TDL 8)
    expect(before).toMatchObject({ estimate: 4, opened: 0, costCents: null })
    const match = (await ev('/draw')).body.matches[0]
    await req('/balls/price', 'PUT', { priceCents: 450 })
    await req(`/matches/${match.id}/balls`, 'PUT', { count: 2 })
    const after = (await req(`/matches/${match.id}/balls`, 'PUT', { count: 2 })).body
    expect(after).toMatchObject({ opened: 2, costCents: 900, priceCents: 450 })
    expect(
      (await req('/schedule')).body.matches.find((m: AnyBody) => m.id === match.id).ballBoxes,
    ).toBe(2)
    expect((await req('/ja-report')).body.balls).toEqual({ estimate: 4, opened: 2, costCents: 900 })
    expect((await req('/matches/inconnu/balls', 'PUT', { count: 1 })).status).toBe(404)
  })
})

import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { deviceTime } from './matches.service'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-times-e2e'
const MIN = 60_000

describe('heure de l’appareil (PJA-89)', () => {
  const now = Date.parse('2027-02-13T15:00:00Z')
  it('recalée de l’écart d’horloge mesuré à l’envoi, bornée', () => {
    // Appareil en retard d'une heure, geste fait il y a 50 min, envoyé maintenant (hors ligne)
    expect(deviceTime('2027-02-13T13:10:00Z', '2027-02-13T14:00:00Z', now).toISOString()).toBe(
      '2027-02-13T14:10:00.000Z',
    )
    expect(deviceTime('2027-02-13T14:10:00Z', undefined, now).toISOString()).toBe(
      '2027-02-13T14:10:00.000Z',
    )
    expect(deviceTime('2027-02-14T15:00:00Z', undefined, now).getTime()).toBe(now)
    expect(deviceTime('2027-02-12T15:00:00Z', undefined, now).getTime()).toBe(now)
    expect(deviceTime(undefined, undefined, now).getTime()).toBe(now)
  })
})

/** Durées réelles : horodatage au lancement et au score, correction par le JAP, moyenne par format au planning. */
describe.skipIf(!hasDatabase)('Durées réelles des matchs (base du seed)', () => {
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
        name: 'Durées e2e',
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
        name: 'Test durées',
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
          licence: String(8_000_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Duree${i}${k}`,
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

  it('début et fin horodatés à l’heure de l’appareil, moyenne réelle appliquée au planning, correction journalisée', async () => {
    const draw = (await ev('/draw')).body
    const first = draw.matches
      .filter((m: AnyBody) => m.round === 1 && m.status === 'READY')
      .slice(0, 3)
    expect(first).toHaveLength(3)
    const now = Date.now()
    for (const m of first) {
      // Appareil en retard d'une heure : début il y a 1 h 30, fin il y a 10 min (heures serveur)
      const skew = { 'x-sent-at': new Date(now - 60 * MIN).toISOString() }
      const s = await req(
        `/matches/${m.id}/start`,
        'POST',
        {
          version: m.version,
          operationId: randomUUID(),
          courtId,
          at: new Date(now - 150 * MIN).toISOString(),
        },
        skew,
      )
      expect(s.status).toBe(201)
      const f = await req(
        `/matches/${m.id}/score`,
        'PUT',
        {
          score: [
            { a: 6, b: 2 },
            { a: 6, b: 3 },
          ],
          version: s.body.version,
          operationId: randomUUID(),
          at: new Date(now - 70 * MIN).toISOString(),
        },
        skew,
      )
      expect(f.status).toBe(200)
    }
    const row = await prisma.match.findUniqueOrThrow({ where: { id: first[0].id } })
    expect(Math.abs((row.startedAt?.getTime() ?? 0) - (now - 90 * MIN))).toBeLessThan(MIN)
    expect(
      Math.round(((row.finishedAt?.getTime() ?? 0) - (row.startedAt?.getTime() ?? 0)) / MIN),
    ).toBe(80)

    const schedule = (await req('/schedule')).body
    const d = schedule.durations.find((x: AnyBody) => x.format === 'B2')
    expect(d).toMatchObject({ realMin: 80, samples: 3 })
    expect(d.applied).toBe(Math.abs(80 - d.defaultMin) / d.defaultMin > 0.1)
    const pending = schedule.matches.find((m: AnyBody) => m.status !== 'FINISHED')
    expect(pending.durationMin).toBe(d.applied ? 80 : d.defaultMin)

    const startedAt = new Date(now - 100 * MIN).toISOString()
    const fixed = await req(`/matches/${first[0].id}/times`, 'PATCH', {
      startedAt,
      finishedAt: new Date(now - 30 * MIN).toISOString(),
    })
    expect(fixed.status).toBe(200)
    expect(
      (
        await req(`/matches/${first[0].id}/times`, 'PATCH', {
          startedAt,
          finishedAt: new Date(now - 200 * MIN).toISOString(),
        })
      ).status,
    ).toBe(400)
    const events = await prisma.matchEvent.findMany({
      where: { matchId: first[0].id, type: 'TIMES_CORRECTED' },
    })
    expect(events).toHaveLength(1)
    expect((await req('/schedule')).body.durations[0].realMin).toBe(Math.round((70 + 80 + 80) / 3))
  })
})

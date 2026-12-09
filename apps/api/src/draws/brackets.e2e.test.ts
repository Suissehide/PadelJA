import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { DrawView } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

describe.skipIf(!hasDatabase)('Tableau et saisie du score (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()
  const req = async (path: string, method = 'GET', body?: unknown, user = 'jap-demo') => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
    return {
      status: res.status,
      body: (await res.json()) as DrawView & { code?: string; version?: number },
    }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)
  const score = (
    m: { id: string; version: number },
    sets: [number, number][],
    operationId = randomUUID(),
  ) =>
    req(`/matches/${m.id}/score`, 'PUT', {
      score: sets.map(([a, b]) => ({ a, b })),
      version: m.version,
      operationId,
    })
  const draw = async () => (await ev('/draw')).body

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    const res = await fetch(`${base}/clubs/club-demo/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test tableau',
        startsOn: '2027-02-06',
        endsOn: '2027-02-06',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 8 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 7; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(9_400_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Tab${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '94' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '94' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('TMC de 8 pour 7 paires : exempt franchi, score contrôlé, progression, correction et journal', async () => {
    // TMC de 8 pour 7 paires : l'exemptée ne joue que 2 matchs, le règlement en demande 3 (PJA-117)
    const refused = await ev('/draw', 'POST', { format: 'TMC' })
    expect(refused.body.code).toBe('FORMAT_NOT_COMPLIANT')
    const created = await ev('/draw', 'POST', { format: 'TMC', confirm: true })
    expect(created.status).toBe(201)
    expect(created.body.size).toBe(8)
    // L'exempt fait face à la tête de série 1 : match non joué, elle passe au tour suivant
    const byeMatch = created.body.matches.find((m) => m.round === 1 && m.status === 'NOT_PLAYED')
    expect(byeMatch?.winnerId).toBeTruthy()
    expect(created.body.matches.filter((m) => m.round === 1 && m.status === 'READY')).toHaveLength(
      3,
    )

    const first = created.body.matches.find((m) => m.round === 1 && m.status === 'READY')
    if (!first) throw new Error('aucun match prêt')
    expect(
      (
        await score(first, [
          [6, 4],
          [6, 7],
        ])
      ).body.code,
    ).toBe('INVALID_SCORE')
    expect(
      (
        await score({ ...first, version: 9 }, [
          [6, 4],
          [6, 4],
        ])
      ).body.code,
    ).toBe('VERSION_CONFLICT')
    const op = randomUUID()
    const done = await score(
      first,
      [
        [6, 4],
        [6, 4],
      ],
      op,
    )
    expect(done.status).toBe(200)
    expect(
      (
        await score(
          first,
          [
            [6, 4],
            [6, 4],
          ],
          op,
        )
      ).status,
    ).toBe(200) // rejeu idempotent

    // Le vainqueur est placé au 2e tour, le perdant au tableau de classement 5-8
    const winnerId = first.teamAId
    const loserId = first.teamBId
    const after = await draw()
    expect(
      after.matches.some(
        (m) => m.round === 2 && m.section === '1-4' && [m.teamAId, m.teamBId].includes(winnerId),
      ),
    ).toBe(true)
    expect(
      after.matches.some(
        (m) => m.round === 2 && m.section === '5-8' && [m.teamAId, m.teamBId].includes(loserId),
      ),
    ).toBe(true)

    // Correction : le vainqueur change, le tour suivant suit
    const corrected = await score({ ...first, version: 1 }, [
      [4, 6],
      [4, 6],
    ])
    expect(corrected.status).toBe(200)
    const swapped = await draw()
    expect(
      swapped.matches.some(
        (m) => m.round === 2 && m.section === '1-4' && [m.teamAId, m.teamBId].includes(loserId),
      ),
    ).toBe(true)

    // Les autres matchs du 1er tour joués, puis le match suivant ; la correction qui changerait le vainqueur est refusée
    for (const m of swapped.matches.filter((x) => x.round === 1 && x.status === 'READY'))
      expect(
        (
          await score(m, [
            [6, 3],
            [6, 3],
          ])
        ).status,
      ).toBe(200)
    const next = (await draw()).matches.find(
      (m) => m.round === 2 && m.section === '1-4' && [m.teamAId, m.teamBId].includes(loserId),
    )
    if (!next?.teamAId || !next.teamBId) throw new Error('match suivant incomplet')
    expect(
      (
        await score(next, [
          [6, 0],
          [6, 0],
        ])
      ).status,
    ).toBe(200)
    expect(
      (
        await score({ ...first, version: 2 }, [
          [6, 4],
          [6, 4],
        ])
      ).body.code,
    ).toBe('DOWNSTREAM_PLAYED')
    // Même vainqueur : correction acceptée
    expect(
      (
        await score({ ...first, version: 2 }, [
          [4, 6],
          [3, 6],
        ])
      ).status,
    ).toBe(200)

    const log = (await req(`/matches/${first.id}/events`)).body as unknown as { type: string }[]
    expect(log.map((e) => e.type)).toEqual(['SCORE_CORRECTED', 'SCORE_CORRECTED', 'SCORE'])
    expect((await ev('/draw', 'POST', { format: 'TDL', confirm: true })).body.code).toBe(
      'DRAW_STARTED',
    )
  })
})

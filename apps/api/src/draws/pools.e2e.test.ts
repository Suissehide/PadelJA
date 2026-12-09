import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { PoolsView } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

describe.skipIf(!hasDatabase)('Poules (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()
  const call = async (path: string, method = 'GET', body?: unknown, user = 'jap-demo') => {
    const res = await fetch(`${base}/tournaments/${tournamentId}/events/${eventId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
    return { status: res.status, body: (await res.json()) as PoolsView & { code?: string } }
  }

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
        name: 'Test poules',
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
      await call('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(9_300_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Poule${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '93' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '93' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('génère 2 poules (3 + 4) en serpentin après l’ordre d’entrée, classement mis à jour au score', async () => {
    expect((await call('/pools', 'POST', {})).body.code).toBe('NOT_SEEDED')
    await call('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    expect((await call('/pools', 'POST', {}, 'adjoint-demo')).status).toBe(403)
    const { status, body } = await call('/pools', 'POST', { method: 'serpentine' })
    expect(status).toBe(201)
    // Serpentin : 1, 4, 5 en A ; 2, 3, 6, 7 en B
    expect(body.pools.map((p) => p.teams.length)).toEqual([3, 4])
    expect(body.pools.map((p) => p.teams[0]?.seed)).toEqual([1, 2])
    expect(body.pools.map((p) => p.matches.length)).toEqual([3, 6])

    // Tirage au sort et placement manuel (PJA-117), puis retour au serpentin
    const drawn = (await call('/pools', 'POST', { method: 'draw' })).body
    expect(drawn.pools.map((p) => p.teams[0]?.seed)).toEqual([1, 2])
    const ids = body.pools.flatMap((p) => p.teams.map((t) => t.registrationId))
    const manual = [ids.slice(0, 4), ids.slice(4)]
    const placed = (await call('/pools', 'POST', { method: 'manual', pools: manual })).body
    expect(placed.pools.map((p) => p.teams.map((t) => t.registrationId))).toEqual(manual)
    expect(
      (await call('/pools', 'POST', { method: 'manual', pools: [ids.slice(0, 3), ids.slice(4)] }))
        .body.code,
    ).toBe('BAD_PLACEMENT')
    // Étiquettes du JA
    const tagged = (await call(`/registrations/${ids[0]}/tags`, 'PUT', {
      tags: [{ color: 'orange', label: 'arrive tard' }],
    })) as unknown as { body: { registrations: { id: string; tags: unknown[] }[] } }
    expect(tagged.body.registrations.find((r) => r.id === ids[0])?.tags).toEqual([
      { color: 'orange', label: 'arrive tard' },
    ])
    const again = await call('/pools', 'POST', { method: 'serpentine' })
    expect(again.status).toBe(201)

    // Dernier de la poule B bat la tête de série 2 sets à 0
    const pool = again.body.pools[1] as PoolsView['pools'][number]
    const [top, , , last] = pool.teams
    const match = pool.matches.find(
      (m) =>
        [m.teamAId, m.teamBId].includes(top?.teamId ?? '') &&
        [m.teamAId, m.teamBId].includes(last?.teamId ?? ''),
    )
    const lastIsA = match?.teamAId === last?.teamId
    await prisma.match.update({
      where: { id: match?.id },
      data: {
        status: 'FINISHED',
        winnerId: last?.teamId,
        score: [
          { a: lastIsA ? 6 : 2, b: lastIsA ? 2 : 6 },
          { a: lastIsA ? 6 : 3, b: lastIsA ? 3 : 6 },
        ],
      },
    })
    const view = await call('/pools')
    const standings = view.body.pools[1]?.standings ?? []
    expect(standings[0]).toMatchObject({ teamId: last?.teamId, points: 2, setDiff: 2, gameDiff: 7 })
    // Le battu (1 point) passe devant les paires qui n'ont pas encore joué
    expect(standings[1]).toMatchObject({ teamId: top?.teamId, points: 1 })
    expect((await call('/pools', 'POST', {})).body.code).toBe('POOLS_STARTED')
  })
})

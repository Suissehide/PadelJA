import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-moves-e2e'

/** Placement manuel dans le tableau (PJA-88) : échange, pose, contrôles, journal, annulation, rejeu. */
describe.skipIf(!hasDatabase)('Placement manuel du tableau (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  let courtId = ''
  const req = async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)
  const move = (body: object) => ev('/draw/move', 'POST', { operationId: randomUUID(), ...body })
  const register = (i: number) =>
    ev('/registrations', 'POST', {
      status: 'CONFIRMED',
      players: [0, 1].map((k) => ({
        licence: String(8_500_000 + i * 2 + k),
        firstName: 'Test',
        lastName: `Place${i}${k}`,
        sex: 'M',
        ranking: 100 + i * 50 + k,
      })),
    })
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
        name: 'Placement e2e',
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
        name: 'Test placement',
        startsOn: '2027-02-13',
        endsOn: '2027-02-13',
        courtIds: [courtId],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 16 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 7; i++) await register(i)
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    expect((await ev('/draw', 'POST', { format: 'TDL', confirm: true })).status).toBe(201)
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  const layout = async () =>
    (
      (await prisma.stage.findFirstOrThrow({ where: { eventId, type: 'BRACKET' } }))
        .layout as AnyBody
    ).placement as (string | null)[]

  it('échange de deux paires : tableau mis à jour, avertissement tête de série, rejeu sans doublon, annulation', async () => {
    const start = await layout()
    const ts1 = start[7] as string
    const operationId = randomUUID()
    const t0 = performance.now()
    const res = await ev('/draw/move', 'POST', { operationId, slot: 7, with: 3 })
    expect(performance.now() - t0).toBeLessThan(2000)
    expect(res.status).toBe(201)
    expect(res.body.warnings.join()).toMatch(/Tête de série n°1/)
    expect((await layout())[3]).toBe(ts1)
    const r1 = res.body.draw.matches.find(
      (m: AnyBody) => m.round === 1 && [m.teamAId, m.teamBId].includes(ts1),
    )
    expect([r1.teamAId, r1.teamBId]).toContain(start[2])
    // Rejeu hors ligne : même opération, aucun nouvel effet
    await ev('/draw/move', 'POST', { operationId, slot: 7, with: 3 })
    expect((await layout())[3]).toBe(ts1)
    expect((await ev('/draw/moves')).body).toHaveLength(1)

    expect((await ev('/draw/undo', 'POST', { operationId: randomUUID() })).status).toBe(201)
    expect(await layout()).toEqual(start)
    expect((await ev('/draw/undo', 'POST', { operationId: randomUUID() })).body.code).toBe(
      'NOTHING_TO_UNDO',
    )
    const history = (await ev('/draw/moves')).body
    expect(history.map((h: AnyBody) => h.kind)).toEqual(['undo', 'move'])
  })

  it('paire non placée posée sur un exempt, match lancé protégé, match joué bloquant', async () => {
    await register(7)
    const reg = await prisma.registration.findFirstOrThrow({
      where: { eventId, team: { members: { some: { player: { licence: '8500014' } } } } },
    })
    await prisma.registration.update({ where: { id: reg.id }, data: { seed: 8 } })
    const placement = (await ev('/draw/placement')).body
    expect(placement.unplaced.map((u: AnyBody) => u.teamId)).toEqual([reg.teamId])
    const bye = (await layout()).indexOf(null)
    const put = await move({ slot: bye, teamId: reg.teamId })
    expect(put.status).toBe(201)
    expect(put.body.warnings.join()).toMatch(/Exempt supprimé/)
    expect(put.body.unplaced).toEqual([])

    // Match du premier tour lancé : déplacer une de ses paires demande confirmation
    const draw = put.body.draw
    const m = draw.matches.find((x: AnyBody) => x.round === 1 && x.status === 'READY')
    const started = await req(`/matches/${m.id}/start`, 'POST', {
      version: m.version,
      operationId: randomUUID(),
      courtId,
    })
    expect(started.status).toBe(201)
    const slotA = (await layout()).indexOf(m.teamAId)
    const other = draw.matches.find(
      (x: AnyBody) => x.round === 1 && x.id !== m.id && x.status === 'READY',
    )
    const slotB = (await layout()).indexOf(other.teamAId)
    expect((await move({ slot: slotA, with: slotB })).body.code).toBe('MATCH_STARTED')
    const forced = await move({ slot: slotA, with: slotB, confirm: true })
    expect(forced.status).toBe(201)
    expect(forced.body.draw.matches.find((x: AnyBody) => x.id === m.id).status).toBe('READY')

    // Match joué : ses paires ne bougent plus
    const now = forced.body.draw.matches.find((x: AnyBody) => x.id === m.id)
    expect(
      (
        await req(`/matches/${m.id}/score`, 'PUT', {
          score: [
            { a: 6, b: 2 },
            { a: 6, b: 3 },
          ],
          version: now.version,
          operationId: randomUUID(),
        })
      ).status,
    ).toBe(200)
    const fresh = (await ev('/draw')).body
    const ready = fresh.matches.find((x: AnyBody) => x.round === 1 && x.status === 'READY')
    const played = (await layout()).indexOf(now.teamAId)
    const free = (await layout()).indexOf(ready.teamAId)
    const blocked = await move({ slot: played, with: free })
    expect(blocked.body.code).toBe('DOWNSTREAM_PLAYED')
  })
})

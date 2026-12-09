import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { DrawView, TournamentRanking } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

describe.skipIf(!hasDatabase)('Classement final et export MOJA (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()
  const req = async (
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<{ status: number; body: AnyBody }> => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: await res.json() }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)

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
        name: 'Test classement',
        startsOn: '2027-02-06',
        endsOn: '2027-02-06',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 4; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(9_600_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Cl${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '96' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '96' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('contrôles bloquants, classement 1 à 4 avec points, export CSV et statut « exporté »', async () => {
    let d = (await ev('/draw', 'POST', { format: 'TMC', confirm: true })).body as DrawView
    let ranking = (await req('/ranking')).body as TournamentRanking
    expect(ranking.events[0]?.problems).toContain('4 matchs non terminés')

    // Le favori (plus petit numéro de tête de série = côté gauche) gagne tout
    for (let i = 0; i < 2; i++) {
      for (const m of d.matches.filter((x) => x.status === 'READY'))
        await req(`/matches/${m.id}/score`, 'PUT', {
          score: [{ a: 9, b: 4 }],
          version: m.version,
          operationId: randomUUID(),
        })
      d = (await ev('/draw')).body
    }
    ranking = (await req('/ranking')).body
    const event = ranking.events[0]
    expect(event?.problems).toEqual([])
    expect(event?.rows.map((r) => r.from)).toEqual([1, 2, 3, 4])
    expect(event?.rows[0]?.points).toBeGreaterThan(event?.rows[3]?.points ?? 0)
    expect(event?.rows.every((r) => r.status === 'MAIN' && r.players.length === 2)).toBe(true)

    expect((await req('/ranking/export', 'POST')).body.code).toBe('NOT_FINISHED')
    for (const status of [
      'REGISTRATION_OPEN',
      'REGISTRATION_CLOSED',
      'DRAWS_PUBLISHED',
      'IN_PROGRESS',
      'FINISHED',
    ])
      await req('/status', 'POST', { status })
    const exported = await req('/ranking/export', 'POST')
    expect(exported.status).toBe(201)
    expect(exported.body.fileName).toMatch(/^classement-.+\.csv$/)
    const lines = (exported.body.content as string).trim().split('\r\n')
    expect(lines).toHaveLength(5)
    expect(lines[1]).toMatch(/^P100 Messieurs;1;1;96000\d\d;/)
    expect((await req('')).body.status).toBe('EXPORTED')
    // Réexport possible et journalisé
    expect((await req('/ranking/export', 'POST')).status).toBe(201)
    expect((await req('/ranking')).body.exportedAt).toBeTruthy()

    // Visuel podium (PJA-76) : PNG public, format story
    const code = (await req('')).body.code
    const png = await fetch(
      `${base}/public/tournaments/${code}/podium.png?format=story&event=${eventId}`,
    )
    expect(png.headers.get('content-type')).toBe('image/png')
    const bytes = Buffer.from(await png.arrayBuffer())
    expect(bytes.readUInt32BE(20)).toBe(1920)
    expect(
      (await fetch(`${base}/public/tournaments/${code}/podium.png?event=inconnu`)).status,
    ).toBe(404)
  })
})

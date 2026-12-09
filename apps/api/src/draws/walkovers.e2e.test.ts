import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { DrawMatch, DrawView, PoolsView } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

describe.skipIf(!hasDatabase)('Forfaits, abandons et W.O. (base du seed)', () => {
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
  const op = (m: { version: number }) => ({ version: m.version, operationId: randomUUID() })
  const draw = async () => (await ev('/draw')).body as DrawView
  const has = (m: DrawMatch, team: string) => m.teamAId === team || m.teamBId === team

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
        name: 'Test forfaits',
        startsOn: '2027-02-06',
        endsOn: '2027-02-06',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 8 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 8; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(9_500_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Wo${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '95' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '95' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('abandon (score partiel conservé), match non disputé, annulation', async () => {
    const d = (await ev('/draw', 'POST', { format: 'TMC', confirm: true })).body as DrawView
    const [m1, m2] = d.matches.filter((m) => m.round === 1)
    if (!m1 || !m2) throw new Error('premier tour vide')
    const retired = await req(`/matches/${m1.id}/walkover`, 'POST', {
      ...op(m1),
      winner: 'b',
      kind: 'RETIREMENT',
      justified: true,
      reason: 'Blessure',
      partialScore: [{ a: 3, b: 2 }],
    })
    expect(retired.status).toBe(201)
    const after = (await draw()).matches.find((m) => m.id === m1.id)
    expect(after).toMatchObject({
      status: 'WALKOVER',
      winnerId: m1.teamBId,
      score: [{ a: 3, b: 2 }],
    })
    expect(after?.walkover).toBe('Abandon · justifié · Blessure')
    // Le vainqueur de l'abandon avance, le perdant va au classement 5-8
    expect(
      (await draw()).matches.some(
        (m) => m.round === 2 && m.section === '5-8' && has(m, m1.teamAId ?? ''),
      ),
    ).toBe(true)

    // Annulation : le match redevient à jouer et la suite se vide
    const reset = await req(`/matches/${m1.id}/reset`, 'POST', op(after as DrawMatch))
    expect(reset.body.status).toBe('READY')
    expect((await draw()).matches.some((m) => m.round === 2 && has(m, m1.teamBId ?? ''))).toBe(
      false,
    )

    // Non disputé : pas de vainqueur, les suivants voient un exempt
    const np = await req(`/matches/${m2.id}/not-played`, 'POST', op(m2))
    expect(np.body).toMatchObject({ status: 'NOT_PLAYED', winnerId: null })
    const log = (await req(`/matches/${m1.id}/events`)).body as { type: string }[]
    expect(log.map((e) => e.type)).toEqual(['WALKOVER_CANCELLED', 'RETIREMENT'])
  })

  it('forfait : W.O. en poule et en cascade dans le tableau, chacun annulable', async () => {
    await ev('/draw', 'POST', { format: 'TMC', confirm: true }) // tableau neuf
    await ev('/pools', 'POST', {})
    const d = await draw()
    const r1 = d.matches.filter((m) => m.round === 1)
    const target = r1[0]
    const team = target?.teamAId as string
    const res = await ev('/draw/forfeit', 'POST', {
      teamId: team,
      justified: false,
      reason: 'Absente',
    })
    expect(res.status).toBe(201)
    // 3 matchs de poule + 1er tour du tableau
    expect(res.body.walkovers).toBe(4)

    const pools = (await ev('/pools')).body as PoolsView
    const pool = pools.pools.find((p) => p.teams.some((t) => t.teamId === team))
    const standing = pool?.standings.find((s) => s.teamId === team)
    expect(standing).toMatchObject({ points: -6, rank: pool?.teams.length })

    // Dans le tableau : W.O. au 1er tour, puis en classement dès que l'adversaire est connu
    let now = await draw()
    expect(now.matches.find((m) => m.id === target?.id)).toMatchObject({
      status: 'WALKOVER',
      winnerId: target?.teamBId,
    })
    const next = now.matches.find((m) => m.round === 2 && m.section === '5-8' && has(m, team))
    expect(next?.status).toBe('PENDING')
    const feeder = r1.find((m) => m.order === (target?.order === 0 ? 1 : 0)) as DrawMatch
    await req(`/matches/${feeder.id}/score`, 'PUT', {
      ...op(feeder),
      score: [
        { a: 6, b: 1 },
        { a: 6, b: 1 },
      ],
    })
    now = await draw()
    const cascaded = now.matches.find((m) => m.id === next?.id) as DrawMatch
    expect(cascaded.status).toBe('WALKOVER')
    expect(cascaded.walkover).toBe('W.O. · non justifié · Absente')

    // Annulation de ce W.O. : la paire joue finalement ce match, sans nouvelle cascade
    const undone = await req(`/matches/${cascaded.id}/reset`, 'POST', op(cascaded))
    expect(undone.body.status).toBe('READY')
    expect((await draw()).matches.find((m) => m.id === cascaded.id)?.status).toBe('READY')
  })

  it('rapport du JA : incidents, forfait non justifié, note de frais', async () => {
    const send = (path: string, method: string, body: unknown) =>
      fetch(`${base}/tournaments/${tournamentId}${path}`, {
        method,
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      })
    expect(
      (await send('/incidents', 'POST', { kind: 'DISPUTE', text: 'Balle contestée' })).status,
    ).toBe(204)
    const lines = [{ label: 'Déplacement (km)', quantity: 42, unitCents: 32 }]
    expect((await send('/ja-expenses', 'PUT', { lines })).status).toBe(204)
    const report = (await req('/ja-report')).body
    expect(report.incidents).toMatchObject([{ kind: 'DISPUTE', text: 'Balle contestée' }])
    expect(report.forfeits).toContainEqual(
      expect.objectContaining({ justified: false, reason: 'Absente' }),
    )
    expect(report.expenses).toEqual({ lines })
  })
})

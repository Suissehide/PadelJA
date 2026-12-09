import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

type List = {
  freeSpots: number
  registrations: {
    id: string
    status: string
    weight: number | null
    wildcardNumber: number | null
    waitlistRank: number | null
    players: { licence: string; lastName: string }[]
  }[]
}

describe.skipIf(!hasDatabase)('Paires saisies à la main (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()

  const call = async (path: string, method = 'GET', body?: unknown, user = 'adjoint-demo') => {
    const res = await fetch(`${base}/tournaments/${tournamentId}/events/${eventId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
    return { status: res.status, body: (await res.json()) as List & { code?: string } }
  }
  let n = 0
  const player = (ranking: number | null, sex = 'M') => ({
    licence: String(9_100_000 + ++n),
    firstName: 'Test',
    lastName: `Joueur${n}`,
    sex,
    ranking,
  })
  const add = (status: string, r1: number | null, r2: number | null) =>
    call('/registrations', 'POST', { status, players: [player(r1), player(r2)] })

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
        name: 'Test paires',
        startsOn: '2027-02-06',
        endsOn: '2027-02-06',
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 4, blockedSpots: 1 },
        ],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    // L'adjoint doit être arbitre du tournoi pour gérer les paires
    await prisma.tournamentReferee.create({
      data: { tournamentId, userId: 'adjoint-demo', role: 'ASSISTANT' },
    })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '91' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '91' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('places bloquées, WC numérotées par poids, épreuve complète, attente', async () => {
    expect((await add('CONFIRMED', 100, 200)).body.freeSpots).toBe(2)
    await add('WILDCARD', 900, 900)
    const wc = await add('WILDCARD', 50, 50)
    expect(wc.status).toBe(201)
    // 4 places − 1 bloquée = 3 : complet
    expect(wc.body.freeSpots).toBe(0)
    const wcs = wc.body.registrations.filter((r) => r.status === 'WILDCARD')
    expect(wcs.map((r) => [r.weight, r.wildcardNumber])).toEqual([
      [100, 1],
      [1800, 2],
    ])
    const full = await add('CONFIRMED', 10, 10)
    expect(full.status).toBe(409)
    expect(full.body.code).toBe('EVENT_FULL')
    await add('WAITLIST', 300, 300)
    const last = await add('WAITLIST', 400, 400)
    expect(
      last.body.registrations.filter((r) => r.status === 'WAITLIST').map((r) => r.waitlistRank),
    ).toEqual([1, 2])
  })

  it('désistement avant tableaux : la première paire en attente est promue en une action', async () => {
    const { body } = await call('/registrations')
    const leaving = body.registrations.find((r) => r.status === 'CONFIRMED')
    const first = body.registrations.find((r) => r.waitlistRank === 1)
    const res = await call(`/registrations/${leaving?.id}/withdraw`, 'POST', {})
    expect(res.status).toBe(201)
    const after = res.body.registrations
    expect(after.find((r) => r.id === leaving?.id)?.status).toBe('WITHDRAWN')
    expect(after.find((r) => r.id === first?.id)?.status).toBe('CONFIRMED')
    expect(after.filter((r) => r.status === 'WAITLIST').map((r) => r.waitlistRank)).toEqual([1])
  })

  it('changement de partenaire : poids recalculé, WC renumérotées, journal avant/après', async () => {
    const { body } = await call('/registrations')
    const wc2 = body.registrations.find((r) => r.wildcardNumber === 2)
    const res = await call(`/registrations/${wc2?.id}/players/2`, 'PUT', player(10))
    expect(res.status).toBe(200)
    const updated = res.body.registrations.find((r) => r.id === wc2?.id)
    expect(updated?.weight).toBe(910)
    expect(updated?.players[1]?.licence).toBe(String(9_100_000 + n))
    const dup = await call(`/registrations/${wc2?.id}/players/2`, 'PUT', {
      ...player(1),
      licence: updated?.players[0]?.licence,
    })
    expect(dup.status).toBe(400)

    const logs = await prisma.tournamentLog.findMany({
      where: { tournamentId },
      orderBy: { createdAt: 'asc' },
    })
    const actions = logs.map((l) => l.action)
    for (const a of ['registration.created', 'registration.withdrawn', 'registration.partner'])
      expect(actions).toContain(a)
    const partner = logs.find((l) => l.action === 'registration.partner')?.details as {
      before: string
      after: string
    }
    expect(partner.before).toMatch(/JOUEUR\d+/)
    expect(partner.after).not.toBe(partner.before)
  })

  it('ordre d’entrée : poids FFT (NC au rang indiqué), graine rejouable, échange journalisé', async () => {
    // Épreuve complète : la paire avec un NC part en attente, son poids est calculé quand même
    await add('WAITLIST', null, 100)
    const first = await call(
      '/registrations/seeding',
      'POST',
      { ncRankMen: 13_026, ncRankWomen: 4_501 },
      'jap-demo',
    )
    expect(first.status).toBe(201)
    const seed = (first.body as unknown as { drawSeed: string }).drawSeed
    expect(seed).toBeTruthy()
    const main = (b: List) =>
      b.registrations.filter((r) => r.status === 'CONFIRMED' || r.status === 'WILDCARD')
    const nc = first.body.registrations.find((r) => r.weight === 13_126)
    expect(nc).toBeDefined()
    const order = main(first.body).map((r) => r.id)
    const replay = await call(
      '/registrations/seeding',
      'POST',
      { ncRankMen: 13_026, ncRankWomen: 4_501, seed },
      'jap-demo',
    )
    expect(main(replay.body).map((r) => r.id)).toEqual(order)
    expect(
      (await call('/registrations/seeding', 'POST', { ncRankMen: 1, ncRankWomen: 1 })).status,
    ).toBe(403)

    const [a, b] = order
    const swapped = await call(
      '/registrations/seeding/swap',
      'POST',
      { a, b, reason: 'Erreur de classement MOJA' },
      'jap-demo',
    )
    expect(
      main(swapped.body)
        .map((r) => r.id)
        .slice(0, 2),
    ).toEqual([b, a])
    const log = await prisma.tournamentLog.findFirst({
      where: { tournamentId, action: 'seeding.swap' },
    })
    expect((log?.details as { reason?: string } | undefined)?.reason).toBe(
      'Erreur de classement MOJA',
    )
  })

  it('après publication des tableaux : plus de modification ici', async () => {
    for (const status of ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'DRAWS_PUBLISHED'])
      await fetch(`${base}/tournaments/${tournamentId}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
        body: JSON.stringify({ status }),
      })
    const { body } = await call('/registrations')
    const res = await call(`/registrations/${body.registrations[0]?.id}/withdraw`, 'POST', {})
    expect(res.status).toBe(409)
  })
})

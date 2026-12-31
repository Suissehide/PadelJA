import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-fft-rules-e2e'

/** Cahier des charges FFT 2027 (PJA-137) : format minimum par tour et balles neuves. */
describe.skipIf(!hasDatabase)('Format minimum et balles neuves (base du seed)', () => {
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
  const rounds = async () =>
    Object.fromEntries(
      (await ev('/draw')).body.rounds.map((r: AnyBody) => [r.section, r.matchFormat]),
    )
  const setFormat = (section: string, matchFormat: string, confirm = false) =>
    ev('/draw/formats', 'PUT', { section, matchFormat, confirm })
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
        name: 'Règles FFT e2e',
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
        name: 'Test règles',
        startsOn: '2027-02-13',
        endsOn: '2027-02-13',
        courtIds: [courtId],
        events: [{ category: 'P500', gender: 'MEN', matchFormat: 'D2', maxTeams: 16 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 8; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(7_910_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Regle${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    await ev('/draw', 'POST', { format: 'TMC', confirm: true })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('P500 en D2 : demies et finale relevées à B2, le reste garde le format de l’épreuve', async () => {
    expect(await rounds()).toEqual({
      '1-8': 'D2',
      '1-4': 'B2',
      '5-8': 'D2',
      '1-2': 'B2',
      '3-4': 'D2',
      '5-6': 'D2',
      '7-8': 'D2',
    })
    const matches = (await req('/schedule')).body.matches
    const semi = matches.find((m: AnyBody) => m.section === '1-4')
    const quarter = matches.find((m: AnyBody) => m.section === '1-8')
    expect(semi).toMatchObject({ matchFormat: 'B2', durationMin: 75, restMin: 60 })
    expect(quarter).toMatchObject({ matchFormat: 'D2', durationMin: 45, restMin: 30 })
    expect(matches.every((m: AnyBody) => m.newBalls)).toBe(true)
  })

  it('le JAP force un format supérieur ; sous le minimum, il confirme', async () => {
    expect((await setFormat('1-2', 'A1')).status).toBe(200)
    expect((await rounds())['1-2']).toBe('A1')
    const refused = await setFormat('1-2', 'D2')
    expect(refused).toMatchObject({ status: 409, body: { code: 'FORMAT_BELOW_MINIMUM' } })
    expect((await rounds())['1-2']).toBe('A1')
    expect((await setFormat('1-2', 'D2', true)).status).toBe(200)
    expect((await rounds())['1-2']).toBe('D2')
    expect((await setFormat('9-16', 'A1')).status).toBe(404)
  })

  it('changer le format de l’épreuve recalcule chaque tour', async () => {
    await req(`/events/${eventId}`, 'PATCH', { matchFormat: 'A1' })
    expect(new Set(Object.values(await rounds()))).toEqual(new Set(['A1']))
    await req(`/events/${eventId}`, 'PATCH', { matchFormat: 'D2' })
    expect(await rounds()).toMatchObject({ '1-8': 'D2', '1-4': 'B2', '1-2': 'B2' })
  })

  it('lancement avec balles neuves : une boîte comptée ; score contrôlé au format du tour', async () => {
    const quarters = (await ev('/draw')).body.matches.filter((m: AnyBody) => m.section === '1-8')
    for (const [i, m] of quarters.entries()) {
      const started = await req(`/matches/${m.id}/start`, 'POST', {
        version: m.version,
        operationId: `fft-start-${i}-${m.id}`,
        courtId,
        newBalls: true,
      })
      expect(started.status).toBe(201)
      const done = await req(`/matches/${m.id}/score`, 'PUT', {
        version: started.body.version,
        operationId: `fft-score-${i}-${m.id}`,
        score: [{ a: 9, b: 4 }],
      })
      expect(done.status).toBe(200)
    }
    expect((await req('/balls')).body.opened).toBe(4)
    expect(await setFormat('1-8', 'A1')).toMatchObject({
      status: 409,
      body: { code: 'ROUND_STARTED' },
    })
    const semi = (await ev('/draw')).body.matches.find((m: AnyBody) => m.section === '1-4')
    const score = (sets: AnyBody[], key: string) =>
      req(`/matches/${semi.id}/score`, 'PUT', {
        version: semi.version,
        operationId: `fft-${key}-${semi.id}`,
        score: sets,
      })
    expect((await score([{ a: 9, b: 4 }], 'court')).status).toBe(422)
    const ok = await score(
      [
        { a: 6, b: 4 },
        { a: 6, b: 2 },
      ],
      'b2',
    )
    expect(ok.status).toBe(200)
  })

  it('règles coupées : plus de rappel, plus de format relevé à la génération', async () => {
    expect((await req('/fft-rules')).body).toEqual({ minFormats: true, newBalls: true })
    const off = { minFormats: false, newBalls: false }
    expect((await req('/fft-rules', 'PUT', off)).body).toEqual(off)
    expect((await req('/schedule')).body.matches.some((m: AnyBody) => m.newBalls)).toBe(false)
    await prisma.match.deleteMany({ where: { stage: { eventId } } })
    await ev('/draw', 'POST', { format: 'TMC', confirm: true })
    expect(new Set(Object.values(await rounds()))).toEqual(new Set(['D2']))
  })

  it('P250 : poules et rappel des balles à partir des demies seulement', async () => {
    await req('/fft-rules', 'PUT', { minFormats: true, newBalls: true })
    await req(`/events/${eventId}`, 'PATCH', { category: 'P250', matchFormat: 'E' })
    await ev('/draw', 'POST', { format: 'TMC', confirm: true })
    const matches = (await req('/schedule')).body.matches
    const asked = matches.filter((m: AnyBody) => m.newBalls).map((m: AnyBody) => m.section)
    expect(asked.sort()).toEqual(['1-2', '1-4', '1-4', '3-4'])
    expect((await rounds())['1-2']).toBe('B2')
    expect((await ev('/pools', 'POST', { method: 'serpentine' })).status).toBeLessThan(300)
    expect((await ev('/pools')).body.matchFormat).toBe('D2')
  })
})

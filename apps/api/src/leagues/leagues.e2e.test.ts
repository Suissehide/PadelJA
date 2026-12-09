import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { LeaguesService } from './leagues.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const CLUB = 'club-leagues-e2e'

/** Ligues (PJA-75) : calendrier de 6 semaines, saisie par les joueurs et confirmation, classement, rappels. */
describe.skipIf(!hasDatabase)('Ligues (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  const call = async (method: string, path: string, body?: unknown, user = true) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(user ? { 'x-dev-user-id': 'jap-demo' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Club ligues e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
  })

  afterAll(async () => {
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app.close()
  })

  it('6 équipes sur 6 semaines : proposition, contestation, confirmation, forfait, classement public', async () => {
    const created = await call('POST', `/clubs/${CLUB}/leagues`, {
      name: 'Ligue du jeudi',
      level: 'P250',
      startsOn: '2027-01-07',
      weeks: 6,
      teams: ['A', 'B', 'C', 'D', 'E', 'F'].map((n, i) => ({
        name: `Équipe ${n}`,
        email: i < 2 ? `${n.toLowerCase()}@example.test` : null,
      })),
    })
    expect(created.status).toBe(201)
    const l = created.body
    expect(l.matches).toHaveLength(18)
    expect(l.matches.filter((m: AnyBody) => m.week === 2)[0].date).toBe('2027-01-14')
    const m = l.matches[0]
    const tokenOf = (id: string) =>
      new URL(l.links.find((x: AnyBody) => x.id === id).url).searchParams.get('equipe')
    const submit = (team: string, sets: unknown) =>
      call(
        'POST',
        `/public/leagues/${l.code}/results`,
        { token: tokenOf(team), matchId: m.id, sets },
        false,
      )

    const outsider = l.teams
      .map((t: AnyBody) => t.id)
      .find((id: string) => id !== m.a && id !== m.b)
    expect((await submit(outsider, [{ a: 6, b: 4 }])).status).toBe(403)
    expect(
      (
        await submit(m.a, [
          { a: 6, b: 4 },
          { a: 6, b: 3 },
        ])
      ).body.status,
    ).toBe('PROPOSED')
    // L'adversaire conteste : sa version devient la proposition
    expect(
      (
        await submit(m.b, [
          { a: 6, b: 4 },
          { a: 4, b: 6 },
          { a: 7, b: 5 },
        ])
      ).body.status,
    ).toBe('PROPOSED')
    expect(
      (
        await submit(m.a, [
          { a: 6, b: 4 },
          { a: 4, b: 6 },
          { a: 7, b: 5 },
        ])
      ).body.status,
    ).toBe('CONFIRMED')
    expect((await submit(m.b, [{ a: 6, b: 4 }])).status).toBe(409)

    const pub = (
      await call(
        'GET',
        `/public/leagues/${l.code.toLowerCase()}?equipe=${tokenOf(m.a)}`,
        undefined,
        false,
      )
    ).body
    expect(pub.me).toBe(m.a)
    expect(pub.standings[0]).toMatchObject({ id: m.a, points: 3, setDiff: 1, gameDiff: 2 })
    expect(pub.standings[1]).toMatchObject({ id: m.b, points: 1 })
    expect(JSON.stringify(pub)).not.toContain('example.test')

    const second = l.matches[1]
    const after = (
      await call('PUT', `/clubs/${CLUB}/leagues/${l.id}/matches/${second.id}`, {
        sets: null,
        forfeit: second.b,
      })
    ).body
    expect(after.standings.find((s: AnyBody) => s.id === second.b)).toMatchObject({
      points: 0,
      losses: 1,
    })
    expect((await call('GET', `/clubs/${CLUB}/leagues`)).body).toHaveLength(1)

    // Rappel la veille de la journée 2 : seules les équipes avec e-mail qui jouent ce jour-là
    const week2 = l.matches.filter((x: AnyBody) => x.week === 2)
    const expected = week2
      .flatMap((x: AnyBody) => [x.a, x.b])
      .filter((id: string) => id === 't1' || id === 't2').length
    const sent = await app.get(LeaguesService).remindTomorrow(new Date('2027-01-13T12:00:00Z'))
    expect(sent).toBeGreaterThanOrEqual(expected)
  })
})

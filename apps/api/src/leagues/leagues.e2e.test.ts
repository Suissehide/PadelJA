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

  it('aller-retour, trêve, report, barème, retrait et fin de saison automatique (PJA-115)', async () => {
    const l = (
      await call('POST', `/clubs/${CLUB}/leagues`, {
        name: 'Inter-entreprises',
        startsOn: '2027-01-07',
        weeks: 1,
        rounds: 2,
        breaks: ['2027-01-14'],
        scoring: 'BONUS',
        endRule: { kind: 'POINTS', value: 8 },
        teams: Array.from({ length: 8 }, (_, i) => ({ name: `Société ${i + 1}`, email: null })),
      })
    ).body
    expect(l.weeks).toBe(14)
    expect(l.matches).toHaveLength(56)
    // Journée 2 après la trêve du 14 janvier
    expect(l.matches.find((m: AnyBody) => m.week === 2).date).toBe('2027-01-21')
    const path = `/clubs/${CLUB}/leagues/${l.id}`
    const m1 = l.matches.find((m: AnyBody) => m.week === 1)
    const moved = (await call('PUT', `${path}/matches/${m1.id}/date`, { date: '2027-01-09' })).body
    expect(moved.matches.find((m: AnyBody) => m.id === m1.id).date).toBe('2027-01-09')
    // Deux victoires nettes de la même équipe : 4 + 4 = 8 points, la saison se clôt
    const winner = m1.a
    const two = l.matches.filter((m: AnyBody) => m.a === winner || m.b === winner).slice(0, 2)
    for (const m of two)
      await call('PUT', `${path}/matches/${m.id}`, {
        sets:
          m.a === winner
            ? [
                { a: 6, b: 0 },
                { a: 6, b: 1 },
              ]
            : [
                { a: 0, b: 6 },
                { a: 1, b: 6 },
              ],
        forfeit: null,
      })
    const after = (await call('GET', path)).body
    expect(after.standings[0]).toMatchObject({ id: winner, points: 8 })
    expect(after.closed).toBe(true)
    expect(
      (await call('PUT', `${path}/matches/${two[0].id}`, { sets: null, forfeit: null })).status,
    ).toBe(409)
    // Réouverture puis retrait d'une équipe sans match joué : ses matchs disparaissent du classement
    await call('PUT', `${path}/status`, { closed: false })
    const loner = after.standings.find((s: AnyBody) => s.played === 0).id
    const w = (await call('POST', `${path}/teams/${loner}/withdraw`)).body
    expect(w.teams.find((t: AnyBody) => t.id === loner).withdrawn).toBe(true)
    expect(w.standings.find((s: AnyBody) => s.id === loner).played).toBe(0)
  })
})

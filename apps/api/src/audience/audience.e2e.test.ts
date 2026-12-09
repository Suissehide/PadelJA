import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'
// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-audience-e2e'

/** Audience des sponsors (PJA-106) : visite unique, temps TV, clic redirigé, tableau du club. */
describe.skipIf(!hasDatabase)('Audience des sponsors (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  let code = ''
  const req = (path: string, method = 'GET', body?: unknown, agent = 'Navigateur A') =>
    fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'content-type': 'application/json',
        'x-dev-user-id': 'jap-demo',
        'user-agent': agent,
      },
    })
  const cleanup = async () => {
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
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
        name: 'Audience e2e',
        city: 'Pau',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        pro: true,
        tvConfig: {
          channels: [],
          sponsors: [
            {
              name: 'Boulangerie',
              logoUrl: 'https://example.test/b.png',
              url: 'https://example.test/',
              seconds: 8,
            },
            { name: 'Garage', logoUrl: 'https://example.test/g.png', seconds: 5 },
          ],
        },
        memberships: { create: { userId: 'jap-demo', role: 'ADMIN' } },
      },
    })
    const t = (await (
      await req(`/clubs/${CLUB}/tournaments`, 'POST', {
        name: 'Audience',
        startsOn: '2027-06-12',
        endsOn: '2027-06-12',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 }],
      })
    ).json()) as AnyBody
    code = t.code
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'REGISTRATION_OPEN' } })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('compte les visites uniques, la TV et les clics, puis les rend au club', async () => {
    const beacon = (body: unknown, agent?: string) =>
      req(`/public/tournaments/${code}/audience`, 'POST', body, agent)
    expect((await beacon({ kind: 'page' })).status).toBe(204)
    await beacon({ kind: 'page' })
    await beacon({ kind: 'page' }, 'Navigateur B')
    await beacon({ kind: 'tv', sponsor: 'Garage', seconds: 5 })
    await beacon({ kind: 'tv', sponsor: 'Garage', seconds: 5 })
    await beacon({ kind: 'tv', sponsor: 'Inconnu', seconds: 5 })
    const click = await req(`/public/tournaments/${code}/sponsors/0/click`)
    expect(click.status).toBe(302)
    expect(click.headers.get('location')).toBe('https://example.test/')
    // Sponsor sans site : pas de redirection
    expect((await req(`/public/tournaments/${code}/sponsors/1/click`)).status).toBe(404)

    const stats = (await (await req(`/clubs/${CLUB}/sponsor-stats`)).json()) as AnyBody
    expect(stats.sponsors).toEqual([
      { name: 'Boulangerie', views: 2, tvSeconds: 0, clicks: 1 },
      { name: 'Garage', views: 2, tvSeconds: 10, clicks: 0 },
    ])
    expect(stats.tournaments).toEqual([{ name: 'Audience', code, visitors: 2 }])
    // Aucune empreinte ni adresse stockée : seulement des compteurs
    const row = await prisma.audienceDay.findFirstOrThrow({ where: { tournament: { code } } })
    expect(Object.keys(row).sort()).toEqual(['day', 'tournamentId', 'visitors'])
  })
})

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const MAIN = 'org-e2e-main'
const SITE_B = 'org-e2e-b'
const ORG_ADMIN = 'org-admin-e2e'
const SITE_ADMIN = 'site-admin-e2e'

/** Réseau de clubs (PJA-77) : 3 sites, droits croisés, statistiques consolidées. */
describe.skipIf(!hasDatabase)('Réseau de clubs (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  const call = async (user: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const cleanup = async () => {
    // Sites créés par le test, rattachés ou détachés
    const ids = (
      await prisma.club.findMany({
        where: { name: { startsWith: 'Réseau site' } },
        select: { id: true },
      })
    ).map((c) => c.id)
    await prisma.tournament.deleteMany({ where: { clubId: { in: [...ids, MAIN, SITE_B] } } })
    await prisma.organization.deleteMany({ where: { mainClubId: MAIN } })
    await prisma.club.deleteMany({ where: { id: { in: [...ids, MAIN, SITE_B] } } })
    await prisma.user.deleteMany({ where: { id: { in: [ORG_ADMIN, SITE_ADMIN] } } })
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await cleanup()
    for (const id of [ORG_ADMIN, SITE_ADMIN])
      await prisma.user.create({ data: { id, email: `${id}@example.test`, name: id } })
    const club = (id: string, name: string, members: { userId: string; role: 'ADMIN' | 'JAP' }[]) =>
      prisma.club.create({
        data: {
          id,
          name,
          dpaVersion: 'test',
          dpaAcceptedAt: new Date(),
          memberships: { create: members },
        },
      })
    await club(MAIN, 'Réseau principal', [
      { userId: ORG_ADMIN, role: 'ADMIN' },
      { userId: 'jap-demo', role: 'JAP' },
    ])
    await club(SITE_B, 'Réseau site B', [
      { userId: ORG_ADMIN, role: 'ADMIN' },
      { userId: SITE_ADMIN, role: 'ADMIN' },
    ])
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app.close()
  })

  it('club principal, rattachement, nouveau site, droits croisés, consolidation, détachement', async () => {
    const path = `/clubs/${MAIN}/organization`
    expect((await call(ORG_ADMIN, 'POST', path, { name: 'Réseau e2e' })).status).toBe(201)
    expect((await call(SITE_ADMIN, 'POST', `${path}/sites`, { clubId: SITE_B })).status).toBe(403)
    expect((await call(ORG_ADMIN, 'POST', `${path}/sites`, { clubId: SITE_B })).status).toBe(201)
    const org = (
      await call(ORG_ADMIN, 'POST', `${path}/sites`, { name: 'Réseau site C', city: 'Mérignac' })
    ).body
    expect(org.sites).toHaveLength(3)
    expect(org.sites[0]).toMatchObject({ id: MAIN, main: true })
    const siteC = org.sites.find((s: AnyBody) => s.name === 'Réseau site C').id

    // JAP partagé : le JAP du club principal crée un tournoi sur un site
    const t = await call('jap-demo', 'POST', `/clubs/${siteC}/tournaments`, {
      name: 'Tournoi site C',
      startsOn: '2027-03-06',
      endsOn: '2027-03-06',
      courtIds: [],
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 }],
    })
    expect(t.status).toBe(201)
    await prisma.tournament.update({
      where: { id: t.body.id },
      data: { status: 'REGISTRATION_OPEN' },
    })

    // L'admin d'organisation voit chaque site ; l'admin de site ne voit que le sien
    expect((await call(ORG_ADMIN, 'GET', `/clubs/${siteC}/stats`)).status).toBe(200)
    expect((await call(SITE_ADMIN, 'GET', `/clubs/${SITE_B}/stats`)).status).toBe(200)
    expect((await call(SITE_ADMIN, 'GET', `/clubs/${siteC}/stats`)).status).toBe(403)
    expect((await call(SITE_ADMIN, 'GET', `/clubs/${MAIN}/stats`)).status).toBe(403)
    expect((await call(SITE_ADMIN, 'GET', path)).status).toBe(403)
    expect((await call(SITE_ADMIN, 'GET', `/clubs/${SITE_B}/organization`)).status).toBe(404)
    expect(
      (await call(SITE_ADMIN, 'GET', `/clubs/${SITE_B}/organization/network`)).body,
    ).toMatchObject({
      mainClubId: MAIN,
      admin: false,
    })

    const mine = (await call(ORG_ADMIN, 'GET', '/clubs')).body.map((c: AnyBody) => c.id)
    expect(mine).toEqual(expect.arrayContaining([MAIN, SITE_B, siteC]))
    const consolidated = (await call(ORG_ADMIN, 'GET', path)).body
    expect(consolidated.totals.tournaments).toBe(1)
    expect(consolidated.sites.find((s: AnyBody) => s.id === siteC).tournaments).toBe(1)

    expect((await call(ORG_ADMIN, 'DELETE', `${path}/sites/${MAIN}`)).status).toBe(409)
    expect((await call(ORG_ADMIN, 'DELETE', `${path}/sites/${siteC}`)).body.sites).toHaveLength(2)
    expect((await call('jap-demo', 'GET', `/clubs/${siteC}/tournaments`)).status).toBe(403)
  })
})

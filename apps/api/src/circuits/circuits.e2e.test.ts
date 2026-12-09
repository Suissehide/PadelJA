import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-circuits-e2e'

/** Circuits multi-clubs (PJA-98) : création, étapes par code, page publique. */
describe.skipIf(!hasDatabase)('Circuits multi-clubs (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  const req = async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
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
        name: 'Circuits e2e',
        city: 'Pau',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('crée un circuit, ajoute une étape par code, la compte une fois le tournoi terminé', async () => {
    const created = await req(`/clubs/${CLUB}/circuits`, 'POST', {
      name: 'Circuit Béarn',
      scale: [100, 60, 40, 40],
      participation: 5,
      qualifiers: 8,
    })
    expect(created.status).toBe(201)
    const id = created.body.id
    const t = await req(`/clubs/${CLUB}/tournaments`, 'POST', {
      name: 'Étape 1',
      startsOn: '2027-04-10',
      endsOn: '2027-04-10',
      courtIds: [],
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 }],
    })
    // brouillon : refusé
    expect(
      (await req(`/clubs/${CLUB}/circuits/${id}/stages`, 'POST', { code: t.body.code })).status,
    ).toBe(404)
    await prisma.tournament.update({
      where: { id: t.body.id },
      data: { status: 'REGISTRATION_OPEN' },
    })
    const added = await req(`/clubs/${CLUB}/circuits/${id}/stages`, 'POST', { code: t.body.code })
    expect(added.body.stages).toMatchObject([{ name: 'Étape 1', city: 'Pau', done: false }])
    expect(
      (await req(`/clubs/${CLUB}/circuits/${id}/stages`, 'POST', { code: t.body.code })).status,
    ).toBe(409)

    await prisma.tournament.update({ where: { id: t.body.id }, data: { status: 'FINISHED' } })
    const pub = (await fetch(`${base}/public/circuits/${created.body.code}`).then((r) =>
      r.json(),
    )) as AnyBody
    expect(pub).toMatchObject({
      name: 'Circuit Béarn',
      clubName: 'Circuits e2e',
      stages: [{ done: true }],
    })
    expect(pub.standings).toEqual([])

    const removed = await req(`/clubs/${CLUB}/circuits/${id}/stages/${t.body.id}`, 'DELETE')
    expect(removed.body.stages).toEqual([])
    expect((await req(`/clubs/${CLUB}/circuits`)).body).toMatchObject([
      { name: 'Circuit Béarn', stages: 0 },
    ])
  })
})

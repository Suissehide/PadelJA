import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const CLUB = 'club-animations-e2e'

/** Animations (PJA-74) : soirée americano de 16 joueurs menée de bout en bout. */
describe.skipIf(!hasDatabase)('Animations (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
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
        name: 'Club animations e2e',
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

  it('americano 16 joueurs : rounds, scores, classement public', async () => {
    const path = `/clubs/${CLUB}/animations`
    const created = await call('POST', path, {
      name: 'Soirée americano',
      date: '2027-01-15',
      format: 'AMERICANO',
      teams: false,
      courts: 4,
      names: Array.from({ length: 16 }, (_, i) => `Joueur ${i + 1}`),
    })
    expect(created.status).toBe(201)
    const id = created.body.id
    let a = (await call('POST', `${path}/${id}/rounds`)).body
    expect(a.rounds[0].matches).toHaveLength(4)
    expect((await call('POST', `${path}/${id}/rounds`)).status).toBe(409)
    for (const m of a.rounds[0].matches)
      a = (
        await call('PUT', `${path}/${id}/score`, {
          round: 0,
          court: m.court,
          scoreA: 14,
          scoreB: 10,
        })
      ).body
    a = (await call('POST', `${path}/${id}/rounds`)).body
    expect(a.rounds).toHaveLength(2)
    expect(a.standings[0]).toMatchObject({ points: 14, played: 1, wins: 1 })

    const pub = (await (
      await fetch(`${base}/public/animations/${a.code.toLowerCase()}`)
    ).json()) as AnyBody
    expect(pub).toMatchObject({ name: 'Soirée americano', id: '' })
    expect(pub.standings).toHaveLength(16)
    expect((await call('GET', path)).body).toHaveLength(1)
    expect((await call('POST', `${path}/${id}/finish`)).body.finished).toBe(true)
    expect((await call('POST', `${path}/${id}/rounds`)).status).toBe(409)
    expect((await call('GET', `/clubs/club-demo/animations/${id}`)).status).toBe(404)
  })
})

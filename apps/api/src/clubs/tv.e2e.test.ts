import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

const CLUB = 'club-tv-e2e'

/** Mode TV Club Pro (PJA-71) : canaux et sponsors réservés au Club Pro, diffusés dans la vue publique. */
describe.skipIf(!hasDatabase)('Mode TV Club Pro (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let code = ''
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    // biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
    return { status: res.status, body: (await res.json().catch(() => null)) as any }
  }
  // biome-ignore lint/suspicious/noExplicitAny: réponse JSON
  const pub = async (): Promise<any> =>
    (await fetch(`${base}/public/tournaments/${code}/live`)).json()
  const channel = (id: string) => ({
    id,
    name: `Écran ${id}`,
    views: ['CENTRAL', 'SPONSORS'],
    rotateSec: 10,
  })
  const config = {
    channels: [channel('bar'), { ...channel('entree'), views: ['NEXT'] }],
    sponsors: [{ name: 'Boulangerie', logoUrl: 'https://example.test/logo.png', seconds: 8 }],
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
        name: 'Club TV e2e',
        color: '#C8102E',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: {
          create: [
            { userId: 'jap-demo', role: 'ADMIN' },
            { userId: 'jap-demo', role: 'JAP' },
          ],
        },
      },
    })
    const t = await call('POST', `/clubs/${CLUB}/tournaments`, {
      name: 'Test TV',
      startsOn: '2027-03-06',
      endsOn: '2027-03-06',
      courtIds: [],
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
    })
    code = t.body.code
    await prisma.tournament.update({
      where: { id: t.body.id },
      data: { status: 'REGISTRATION_OPEN' },
    })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app.close()
  })

  it('réservé au Club Pro, 8 canaux au plus, diffusé dans la vue publique', async () => {
    expect((await call('PUT', `/clubs/${CLUB}/tv`, config)).status).toBe(403)
    expect((await pub()).tv).toBeNull()

    await prisma.club.update({ where: { id: CLUB }, data: { pro: true } })
    expect((await call('PUT', `/clubs/${CLUB}/tv`, config)).body).toEqual({ pro: true, config })
    expect(
      (
        await call('PUT', `/clubs/${CLUB}/tv`, {
          ...config,
          channels: [channel('a'), channel('a')],
        })
      ).status,
    ).toBe(409)
    const nine = Array.from({ length: 9 }, (_, i) => channel(`c${i}`))
    expect((await call('PUT', `/clubs/${CLUB}/tv`, { ...config, channels: nine })).status).toBe(400)

    await new Promise((r) => setTimeout(r, 2100)) // cache de la vue publique
    const live = await pub()
    expect(live.tv).toMatchObject({ color: '#C8102E', config })
  })
})

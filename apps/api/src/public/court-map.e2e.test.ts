import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'
// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-map-e2e'

/** Plan du club pour le mode TV (PJA-105) : pistes placées, piste indisponible, QR. */
describe.skipIf(!hasDatabase)('Plan du club (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  const req = (path: string, method = 'GET', body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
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
        name: 'Plan e2e',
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

  it('place les pistes, signale l’indisponible et sert le QR de la page publique', async () => {
    const a = (await (await req(`/clubs/${CLUB}/courts`, 'POST', { name: 'P1' })).json()) as AnyBody
    const b = (await (await req(`/clubs/${CLUB}/courts`, 'POST', { name: 'P2' })).json()) as AnyBody
    await req(`/clubs/${CLUB}/courts`, 'POST', { name: 'Hors plan' })
    const moved = await req(`/clubs/${CLUB}/courts/${a.id}`, 'PATCH', { mapX: 0, mapY: 0 })
    expect(((await moved.json()) as AnyBody).mapX).toBe(0)
    await req(`/clubs/${CLUB}/courts/${b.id}`, 'PATCH', {
      mapX: 2,
      mapY: 1,
      mapVertical: true,
      active: false,
    })
    expect((await req(`/clubs/${CLUB}/courts/${b.id}`, 'PATCH', { mapX: 12 })).status).toBe(400)

    const t = (await (
      await req(`/clubs/${CLUB}/tournaments`, 'POST', {
        name: 'Plan',
        startsOn: '2027-06-05',
        endsOn: '2027-06-05',
        courtIds: [a.id],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 }],
      })
    ).json()) as AnyBody
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'REGISTRATION_OPEN' } })
    const live = (await (await req(`/public/tournaments/${t.code}/live`)).json()) as AnyBody
    expect(live.courtMap).toEqual([
      { name: 'P1', x: 0, y: 0, vertical: false, active: true },
      { name: 'P2', x: 2, y: 1, vertical: true, active: false },
    ])
    const qr = await req(`/public/tournaments/${t.code}/qr.png`)
    expect(qr.headers.get('content-type')).toBe('image/png')
  })
})

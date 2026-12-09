import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-photos-e2e'
// En-tête JPEG suivi d'octets quelconques : le serveur ne vérifie que la signature
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)])

/** Photos de matchs (PJA-100). */
describe.skipIf(!hasDatabase)('Photos de matchs (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let code = ''
  const req = async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    const text = await res.text()
    return { status: res.status, body: (text ? JSON.parse(text) : null) as AnyBody }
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
        name: 'Photos e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t = await req(`/clubs/${CLUB}/tournaments`, 'POST', {
      name: 'Test photos',
      startsOn: '2027-05-08',
      endsOn: '2027-05-08',
      courtIds: [],
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 }],
    })
    tournamentId = t.body.id
    code = t.body.code
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('ajout par l’équipe, galerie publique, retrait demandé puis décision du JA', async () => {
    const photo = { data: JPEG.toString('base64'), width: 1600, height: 1200, caption: 'Finale' }
    expect((await req(`/tournaments/${tournamentId}/photos`, 'POST', photo)).status).toBe(400) // sans accord
    const png = { ...photo, data: Buffer.alloc(200, 1).toString('base64'), consent: true }
    expect((await req(`/tournaments/${tournamentId}/photos`, 'POST', png)).body.code).toBe(
      'NOT_JPEG',
    )
    const added = await req(`/tournaments/${tournamentId}/photos`, 'POST', {
      ...photo,
      consent: true,
    })
    expect(added.status).toBe(201)
    const id = added.body.id

    expect((await req(`/public/tournaments/${code}/photos`)).body).toMatchObject([
      { id, caption: 'Finale' },
    ])
    const img = await fetch(`${base}/public/photos/${id}.jpg`)
    expect(img.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await img.arrayBuffer()).equals(JPEG)).toBe(true)

    expect((await req(`/public/photos/${id}/removal`, 'POST')).status).toBe(204)
    expect((await req(`/public/tournaments/${code}/photos`)).body).toEqual([])
    expect((await fetch(`${base}/public/photos/${id}.jpg`)).status).toBe(404)
    expect((await req(`/tournaments/${tournamentId}/photos`)).body[0].hidden).toBe(true)

    expect(
      (await req(`/tournaments/${tournamentId}/photos/${id}/restore`, 'POST')).body[0].hidden,
    ).toBe(false)
    expect((await req(`/tournaments/${tournamentId}/photos/${id}`, 'DELETE')).status).toBe(204)
    expect((await req(`/public/tournaments/${code}/photos`)).body).toEqual([])
  })
})

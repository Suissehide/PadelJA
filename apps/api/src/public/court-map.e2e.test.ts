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
    // Hors de la grille 12 × 8 du club
    expect((await req(`/clubs/${CLUB}/courts/${b.id}`, 'PATCH', { mapX: 11 })).status).toBe(400)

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
      { number: 1, name: 'P1', x: 0, y: 0, vertical: false, active: true },
      { number: 2, name: 'P2', x: 2, y: 1, vertical: true, active: false },
    ])
    const qr = await req(`/public/tournaments/${t.code}/qr.png`)
    expect(qr.headers.get('content-type')).toBe('image/png')
  })

  it('enregistre tout le plan, refuse un chevauchement, sert les éléments du club', async () => {
    const courts = (await (await req(`/clubs/${CLUB}/map`)).json()) as AnyBody
    const [p1, p2] = courts.courts
    const plan = (x2: number) => ({
      courts: [
        { id: p1.id, mapX: 1, mapY: 1, mapVertical: false },
        { id: p2.id, mapX: x2, mapY: 1, mapVertical: false },
      ],
      items: [{ kind: 'JA', x: 8, y: 4, vertical: false }],
    })
    // P1 occupe les colonnes 1 à 4 : P2 en colonne 3 la chevauche
    expect((await req(`/clubs/${CLUB}/map`, 'PUT', plan(3))).status).toBe(400)
    const saved = (await (await req(`/clubs/${CLUB}/map`, 'PUT', plan(6))).json()) as AnyBody
    expect(saved.items).toEqual([{ kind: 'JA', x: 8, y: 4, vertical: false }])
    expect(saved.courts.find((c: AnyBody) => c.id === p2.id).mapX).toBe(6)
    const t = await prisma.tournament.findFirstOrThrow({ where: { clubId: CLUB } })
    // La vue publique est gardée 2 s
    await new Promise((resolve) => setTimeout(resolve, 2100))
    const live = (await (await req(`/public/tournaments/${t.code}/live`)).json()) as AnyBody
    expect(live.mapItems).toEqual([{ kind: 'JA', x: 8, y: 4, vertical: false }])
  })

  it('agrandit et réduit la grille, refuse une pièce qui en sortirait', async () => {
    const before = (await (await req(`/clubs/${CLUB}/map`)).json()) as AnyBody
    expect([before.cols, before.rows]).toEqual([12, 8])
    const [p1, p2] = before.courts
    const plan = (cols: number, rows: number, x2: number) => ({
      cols,
      rows,
      courts: [
        { id: p1.id, mapX: 1, mapY: 1, mapVertical: false },
        { id: p2.id, mapX: x2, mapY: 1, mapVertical: false },
      ],
      items: [],
    })
    const grown = (await (
      await req(`/clubs/${CLUB}/map`, 'PUT', plan(16, 10, 12))
    ).json()) as AnyBody
    expect([grown.cols, grown.rows]).toEqual([16, 10])
    expect(grown.courts.find((c: AnyBody) => c.id === p2.id).mapX).toBe(12)
    // P2 en colonnes 13 à 16 ne tient pas dans 12 colonnes
    expect((await req(`/clubs/${CLUB}/map`, 'PUT', plan(12, 8, 12))).status).toBe(400)
    expect((await req(`/clubs/${CLUB}/map`, 'PUT', plan(3, 8, 6))).status).toBe(400)
    const shrunk = (await (
      await req(`/clubs/${CLUB}/map`, 'PUT', plan(12, 6, 6))
    ).json()) as AnyBody
    expect([shrunk.cols, shrunk.rows]).toEqual([12, 6])
  })
})

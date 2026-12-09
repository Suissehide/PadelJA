import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

/** Club à part : les autres tests tournent en parallèle sur club-demo. */
const CLUB = 'club-caisse-e2e'

/** Encaissements sur place et récapitulatif (PJA-58). Licences 82… */
describe.skipIf(!hasDatabase)('Encaissements sur place (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId: string
  let eventId: string
  const jap = { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' }
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: jap,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const register = async (k: number) => {
    await fetch(`${base}/public/events/${eventId}/registrations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        players: [0, 1].map((j) => ({
          licence: `82000${k}${j}`,
          firstName: 'Caisse',
          lastName: `Paire ${k}${j}`,
          sex: 'M',
          birthYear: 1990,
          ranking: 600,
        })),
        email: `caisse${k}@example.test`,
        phone: '0600000000',
        availability: '',
        consent: true,
        website: '',
        elapsedMs: 20_000,
      }),
    })
    return prisma.registration.findFirstOrThrow({
      where: { eventId, team: { members: { some: { player: { licence: `82000${k}0` } } } } },
    })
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
        name: 'Club caisse e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t = (
      await call('POST', `/clubs/${CLUB}/tournaments`, {
        name: 'Test caisse',
        startsOn: '2027-03-06',
        endsOn: '2027-03-06',
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4, priceCents: 2000 },
        ],
      })
    ).body
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
  })

  afterAll(async () => {
    await prisma.payment.deleteMany({ where: { registration: { eventId: String(eventId) } } })
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '82' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '82' } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('tournoi mixte en ligne + sur place, rejeu hors ligne, correction d’une saisie', async () => {
    const online = await register(1)
    const onSite = await register(2)
    // Payée en ligne frais compris : seul le prix compte dans la caisse
    await prisma.payment.create({
      data: {
        registrationId: online.id,
        amountCents: 2100,
        feeCents: 100,
        method: 'ONLINE',
        status: 'SUCCEEDED',
      },
    })
    const path = `/tournaments/${tournamentId}/payments`
    const cash = {
      teamId: onSite.teamId,
      method: 'CASH',
      amountCents: 1000,
      clientRef: 'e2e-caisse-1',
    }
    expect((await call('POST', `${path}/on-site`, cash)).status).toBe(204)
    // Rejeu de la file hors ligne : pas de second encaissement
    expect((await call('POST', `${path}/on-site`, cash)).status).toBe(204)
    expect(
      (
        await call('POST', `${path}/on-site`, {
          teamId: onSite.teamId,
          method: 'CHECK',
          clientRef: 'e2e-caisse-2',
        })
      ).status,
    ).toBe(204)
    let summary = (await call('GET', `${path}/summary`)).body
    expect(summary.totals).toMatchObject({
      ONLINE: 2000,
      CASH: 1000,
      CHECK: 1000,
      onSite: 2000,
      remaining: 0,
    })
    expect(
      (await call('POST', `${path}/on-site`, { ...cash, clientRef: 'e2e-caisse-3' })).body.code,
    ).toBe('NOTHING_DUE')

    // Correction : le chèque saisi par erreur est retiré, le reste dû revient
    const check = summary.pairs
      .flatMap((p: AnyBody) => p.payments)
      .find((p: AnyBody) => p.method === 'CHECK')
    expect((await call('DELETE', `${path}/${check.id}`)).status).toBe(204)
    summary = (await call('GET', `${path}/summary`)).body
    expect(summary.totals).toMatchObject({ CHECK: 0, remaining: 1000 })
    expect(summary.pairs.find((p: AnyBody) => p.registrationId === onSite.id).remainingCents).toBe(
      1000,
    )
  })
})

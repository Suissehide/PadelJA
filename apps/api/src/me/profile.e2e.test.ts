import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const CLUB = 'club-profil-e2e'
const USER = 'profil-e2e'
const EMAIL = 'profil.e2e@example.test'

/** Espace joueur : profil, partenaires favoris, parts et paiements, profil retrouvé par le JA. Licences 82… */
describe.skipIf(!hasDatabase)('Profil joueur (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId = ''
  let code = ''
  const as = (user: string, init: RequestInit = {}) => ({
    ...init,
    headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
  })

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.user.deleteMany({ where: { id: USER } })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Club profil e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t: AnyBody = await (
      await fetch(
        `${base}/clubs/${CLUB}/tournaments`,
        as('jap-demo', {
          method: 'POST',
          body: JSON.stringify({
            name: 'Test profil',
            startsOn: '2027-04-10',
            endsOn: '2027-04-10',
            courtIds: [],
            events: [
              { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4, priceCents: 2000 },
            ],
          }),
        }),
      )
    ).json()
    tournamentId = t.id
    code = t.code
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
    await prisma.user.create({
      data: { id: USER, email: EMAIL, name: 'Paul Profil', emailVerified: true },
    })
  })

  afterAll(async () => {
    await prisma.payment.deleteMany({ where: { registration: { event: { tournamentId } } } })
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '82' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '82' } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.user.deleteMany({ where: { id: USER } })
    await prisma.$disconnect()
    await app.close()
  })

  it('profil proposé puis enregistré, compte sans club', async () => {
    const me: AnyBody = await (await fetch(`${base}/me`, as(USER))).json()
    expect(me.clubs).toBe(0)
    const jap: AnyBody = await (await fetch(`${base}/me`, as('jap-demo'))).json()
    expect(jap.clubs).toBeGreaterThan(0)

    const first: AnyBody = await (await fetch(`${base}/me/player`, as(USER))).json()
    expect(first).toMatchObject({ saved: false, firstName: 'Paul', lastName: 'Profil' })

    const res = await fetch(
      `${base}/me/player`,
      as(USER, {
        method: 'PUT',
        body: JSON.stringify({
          licence: '8200001',
          firstName: 'Paul',
          lastName: 'PROFIL',
          sex: 'M',
          birthYear: 1992,
          ranking: 900,
          clubName: 'TC Ailleurs',
          phone: '0611223344',
        }),
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      saved: true,
      licence: '8200001',
      shareWithClubs: true,
    })
  })

  it('le JA et le formulaire public retrouvent le profil partagé par la licence', async () => {
    const found: AnyBody = await (
      await fetch(`${base}/clubs/${CLUB}/player-profiles/8200001`, as('jap-demo'))
    ).json()
    expect(found).toMatchObject({ lastName: 'PROFIL', email: EMAIL, phone: '0611223344' })
    // Hors de ses clubs : refusé
    expect((await fetch(`${base}/clubs/${CLUB}/player-profiles/8200001`, as(USER))).status).toBe(
      403,
    )
    const pub: AnyBody = await (
      await fetch(`${base}/public/tournaments/${code}/players/8200001`)
    ).json()
    expect(pub).toMatchObject({ firstName: 'Paul', lastName: 'PROFIL', ranking: 900 })
    expect(pub.email).toBeUndefined()

    // Le joueur retire le partage : plus rien
    await fetch(
      `${base}/me/player`,
      as(USER, {
        method: 'PUT',
        body: JSON.stringify({
          licence: '8200001',
          firstName: 'Paul',
          lastName: 'PROFIL',
          sex: 'M',
          shareWithClubs: false,
        }),
      }),
    )
    expect(
      (await fetch(`${base}/clubs/${CLUB}/player-profiles/8200001`, as('jap-demo'))).status,
    ).toBe(404)
  })

  it('partenaires favoris', async () => {
    const add = (lastName: string) =>
      fetch(
        `${base}/me/partners`,
        as(USER, {
          method: 'POST',
          body: JSON.stringify({ licence: '8200002', firstName: 'Léa', lastName, sex: 'F' }),
        }),
      )
    expect((await add('Partenaire')).status).toBe(201)
    // Même licence : mise à jour, pas de doublon
    await add('PARTENAIRE')
    const list: AnyBody = await (await fetch(`${base}/me/partners`, as(USER))).json()
    expect(list).toMatchObject([{ licence: '8200002', lastName: 'PARTENAIRE' }])
    expect(
      (await fetch(`${base}/me/partners/${list[0].id}`, as('jap-demo', { method: 'DELETE' })))
        .status,
    ).toBe(404)
    expect(
      (await fetch(`${base}/me/partners/${list[0].id}`, as(USER, { method: 'DELETE' }))).status,
    ).toBe(204)
  })

  it('Mes tournois : lien de gestion, parts à payer, historique des paiements', async () => {
    const t: AnyBody = await (
      await fetch(`${base}/tournaments/${tournamentId}`, as('jap-demo'))
    ).json()
    const r = await fetch(`${base}/public/events/${t.events[0].id}/registrations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        players: [
          { licence: '8200001', firstName: 'Paul', lastName: 'PROFIL', sex: 'M', birthYear: 1992 },
          { licence: '8200003', firstName: 'Marc', lastName: 'AMI', sex: 'M', birthYear: 1990 },
        ],
        email: EMAIL,
        phone: '0611223344',
        availability: '',
        consent: true,
        website: '',
        elapsedMs: 20_000,
      }),
    })
    expect(r.status).toBe(201)

    const mine: AnyBody = await (await fetch(`${base}/me/tournaments`, as(USER))).json()
    const row = mine.tournaments.find((x: AnyBody) => x.code === code)
    expect(row.manageToken).toBeTruthy()
    expect(row.shares).toMatchObject([
      { player: 'Paul PROFIL', mine: true, remainingCents: 2000 },
      { player: 'Marc AMI', mine: false, remainingCents: 2000 },
    ])

    // Ma part réglée sur place : elle sort du reste à payer et entre dans l'historique
    const reg = await prisma.registration.findFirstOrThrow({
      where: { event: { tournamentId } },
      include: { shares: { include: { player: true } } },
    })
    const share = reg.shares.find((s) => s.player.licence === '8200001')
    await prisma.payment.create({
      data: {
        registrationId: reg.id,
        shareId: share?.id,
        amountCents: 2000,
        method: 'CASH',
        status: 'SUCCEEDED',
      },
    })
    const after: AnyBody = await (await fetch(`${base}/me/tournaments`, as(USER))).json()
    expect(after.tournaments.find((x: AnyBody) => x.code === code).shares[0].remainingCents).toBe(0)
    const pays: AnyBody = await (await fetch(`${base}/me/payments`, as(USER))).json()
    expect(pays).toMatchObject([
      { tournament: 'Test profil', for: 'Ma part', amountCents: 2000, method: 'CASH' },
    ])
  })
})

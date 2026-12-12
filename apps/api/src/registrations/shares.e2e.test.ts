import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type Stripe from 'stripe'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PaymentsService } from '../payments/payments.service'
import { hasDatabase, testPrisma } from '../test/db'
import { RegistrationsService } from './registrations.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

/** Club à part : les autres tests tournent en parallèle sur club-demo. */
const CLUB = 'club-parts-e2e'

/**
 * Tarifs par joueur, paiement en deux parts, inscription seule et paire formée par le JA
 * (13/12/2026). Stripe simulé par ses webhooks. Licences 84…
 */
describe.skipIf(!hasDatabase)('Parts par joueur et inscriptions seules (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId: string
  let eventId: string
  const jap = { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' }
  const call = async (method: string, path: string, body?: unknown, headers = jap) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const player = (k: string, birthYear = 1990) => ({
    licence: `840000${k}`,
    firstName: 'Part',
    lastName: `Joueur ${k}`,
    sex: 'M' as const,
    birthYear,
    ranking: 700,
  })
  const register = (players: AnyBody[], extra: AnyBody = {}) =>
    call(
      'POST',
      `/public/events/${eventId}/registrations`,
      {
        players,
        email: `capitaine${players[0].licence}@example.test`,
        phone: '0600000000',
        availability: '',
        consent: true,
        website: '',
        elapsedMs: 20_000,
        ...extra,
      },
      { 'content-type': 'application/json' } as typeof jap,
    )
  const regs = async () =>
    (await call('GET', `/tournaments/${tournamentId}/events/${eventId}/registrations`)).body
      .registrations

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
        name: 'Padel Club des Lucioles',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        stripeAccountId: 'acct_parts_e2e',
        stripeChargesEnabled: true,
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t = (
      await call('POST', `/clubs/${CLUB}/tournaments`, {
        name: 'Test parts',
        startsOn: '2027-03-06',
        endsOn: '2027-03-06',
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4, priceCents: 1000 },
        ],
      })
    ).body
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
    // Licencié du club, connu par MOJA : il aura le tarif membre d'office
    await prisma.player.create({
      data: {
        clubId: CLUB,
        ...player('1'),
        lastName: 'JOUEUR 1',
        clubName: 'PC LUCIOLES',
        source: 'MOJA',
      },
    })
  })

  afterAll(async () => {
    await prisma.payment.deleteMany({ where: { registration: { eventId: String(eventId) } } })
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '84' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '84' } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('tarifs par joueur : membre et jeune d’office, tarif choisi par le JAP, une part chacun', async () => {
    const rates = await call('PUT', `/tournaments/${tournamentId}/events/${eventId}/rates`, {
      rates: [
        { label: 'Membre', kind: 'MEMBER', priceCents: 700 },
        { label: 'Jeune', kind: 'YOUTH', priceCents: 500 },
        { label: 'Invité', kind: 'OTHER', priceCents: 0 },
      ],
    })
    expect(rates.body).toHaveLength(3)
    const r = await register([player('1'), player('2', 2012)], {
      partnerEmail: 'partenaire@example.test',
    })
    expect(r.body).toMatchObject({ status: 'CONFIRMED', paymentDue: true })
    const reg = (await regs())[0]
    expect(reg.shares).toMatchObject([
      { rateLabel: 'Membre', priceCents: 700, rateManual: false },
      { rateLabel: 'Jeune', priceCents: 500 },
    ])
    // Le JAP invite le second joueur ; il revient au tarif d'office ensuite
    const invite = rates.body.find((x: AnyBody) => x.label === 'Invité').id
    const path = `/tournaments/${tournamentId}/events/${eventId}/registrations/${reg.id}/shares`
    let after = (await call('PUT', `${path}/${reg.shares[1].id}/rate`, { rateId: invite })).body
    expect(after.registrations[0].shares[1]).toMatchObject({ priceCents: 0, rateManual: true })
    after = (await call('PUT', `${path}/${reg.shares[1].id}/rate`, { rateId: null })).body
    expect(after.registrations[0].shares[1]).toMatchObject({ priceCents: 500, rateManual: false })

    // Lien de gestion : chaque part, son lien de paiement, frais par joueur
    const token = String(r.body.manageUrl).split('/').pop()
    const managed = (await call('GET', `/public/registrations/${token}`)).body
    expect(managed).toMatchObject({ amountDueCents: 1200 + 2 * managed.feeCents, paid: false })
    expect(managed.shares).toHaveLength(2)
    const payToken = String(managed.shares[1].payUrl).split('/').pop()
    expect((await call('GET', `/public/shares/${payToken}`)).body).toMatchObject({
      payable: true,
      shares: [{ remainingCents: 700 }, { remainingCents: 500 }],
    })
  })

  it('une part payée en ligne ne confirme pas la place ; relance au payeur, puis place libérée et remboursée', async () => {
    const reg = (await regs())[0]
    const payments = app.get(PaymentsService)
    await payments.handle({
      id: 'evt_part',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_parts_e2e',
          payment_status: 'paid',
          payment_intent: 'pi_parts_e2e',
          amount_total: 800,
          metadata: { registrationId: reg.id, shareId: reg.shares[0].id, fee: '100' },
        },
      },
    } as unknown as Stripe.Event)
    let saved = await prisma.registration.findUniqueOrThrow({ where: { id: reg.id } })
    expect(saved.offerExpiresAt).not.toBeNull()
    expect((await regs())[0].shares.map((s: AnyBody) => s.paidCents)).toEqual([700, 0])

    // Délai passé : une relance, la place reste tenue un délai de plus
    const registrations = app.get(RegistrationsService)
    await prisma.registration.update({
      where: { id: reg.id },
      data: { offerExpiresAt: new Date(Date.now() - 1000) },
    })
    await registrations.expireOffer(reg.id)
    saved = await prisma.registration.findUniqueOrThrow({ where: { id: reg.id } })
    expect(saved.status).toBe('CONFIRMED')
    expect(saved.offerExpiresAt?.getTime()).toBeGreaterThan(Date.now())
    expect(
      await prisma.tournamentLog.count({
        where: { tournamentId, action: 'payment.partner_reminder' },
      }),
    ).toBe(1)

    // Toujours rien : la place est libérée
    await prisma.registration.update({
      where: { id: reg.id },
      data: { offerExpiresAt: new Date(Date.now() - 1000) },
    })
    await registrations.expireOffer(reg.id)
    expect((await prisma.registration.findUniqueOrThrow({ where: { id: reg.id } })).status).toBe(
      'WITHDRAWN',
    )
  })

  it('inscriptions seules : pas de place prise, puis paire formée par le JA', async () => {
    const a = await register([player('3')])
    const b = await register([player('4')])
    expect(a.body.status).toBe('SOLO')
    expect(b.body.status).toBe('SOLO')
    const solos = (await regs()).filter((r: AnyBody) => r.status === 'SOLO')
    expect(solos).toHaveLength(2)
    expect(
      (await call('GET', `/tournaments/${tournamentId}/payments/summary`)).body.pairs.some(
        (p: AnyBody) => p.registrationId === solos[0].id,
      ),
    ).toBe(false)
    const paired = (
      await call('POST', `/tournaments/${tournamentId}/events/${eventId}/registrations/pair`, {
        registrationIds: [solos[0].id, solos[1].id],
      })
    ).body.registrations.find((r: AnyBody) => r.id === solos[0].id)
    expect(paired).toMatchObject({ status: 'CONFIRMED' })
    expect(paired.players).toHaveLength(2)
    expect(paired.shares.map((s: AnyBody) => s.priceCents)).toEqual([1000, 1000])
    expect(await prisma.registration.count({ where: { id: solos[1].id } })).toBe(0)

    // Encaissement sur place de la part d'un seul joueur
    const share = paired.shares[0].id
    await call('POST', `/tournaments/${tournamentId}/payments/on-site`, {
      teamId: paired.teamId,
      method: 'CASH',
      shareId: share,
      clientRef: 'e2e-parts-cash',
    })
    const pair = (
      await call('GET', `/tournaments/${tournamentId}/payments/summary`)
    ).body.pairs.find((p: AnyBody) => p.registrationId === paired.id)
    expect(pair).toMatchObject({ state: 'partiel', dueCents: 2000, remainingCents: 1000 })
    expect(pair.shares.map((s: AnyBody) => s.remainingCents)).toEqual([0, 1000])
  })
})

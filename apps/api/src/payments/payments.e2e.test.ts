import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type Stripe from 'stripe'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { PaymentsService } from './payments.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const ACCOUNT = 'acct_test_padelja_e2e'
/** Club à part : les autres tests tournent en parallèle sur club-demo. */
const CLUB = 'club-paiement-e2e'

/** Paiement en ligne Stripe Connect (PJA-56), sans appel réseau : webhooks simulés. Licences 83… */
describe.skipIf(!hasDatabase)('Paiement des inscriptions (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId: string
  let eventId: string
  let token = ''
  let registrationId = ''

  const post = async (path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const managed = async () =>
    (await fetch(`${base}/public/registrations/${token}`)).json() as Promise<AnyBody>
  const stripeEvent = (type: string, object: object) =>
    ({ id: `evt_${type}`, type, data: { object } }) as unknown as Stripe.Event
  const session = () =>
    stripeEvent('checkout.session.completed', {
      id: 'cs_test_e2e',
      payment_status: 'paid',
      payment_intent: 'pi_test_e2e',
      amount_total: 2200,
      metadata: { registrationId, shareId: '', fee: '200' },
    })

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
        name: 'Club paiement e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        stripeAccountId: ACCOUNT,
        stripeChargesEnabled: true,
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const res = await fetch(`${base}/clubs/${CLUB}/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test paiement en ligne',
        startsOn: '2027-03-06',
        endsOn: '2027-03-06',
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4, priceCents: 1000 },
        ],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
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
      where: { members: { some: { player: { licence: { startsWith: '83' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '83' } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('place tenue jusqu’au paiement, montant frais compris, confirmation sans payer refusée', async () => {
    const r = await post(`/public/events/${eventId}/registrations`, {
      players: [0, 1].map((k) => ({
        licence: `830000${k}`,
        firstName: 'Paie',
        lastName: `Paire ${k}`,
        sex: 'M',
        birthYear: 1990,
        ranking: 500,
      })),
      email: 'capitaine@example.test',
      phone: '0600000000',
      availability: '',
      consent: true,
      website: '',
      elapsedMs: 20_000,
    })
    expect(r.body).toMatchObject({ status: 'CONFIRMED', paymentDue: true })
    token = String(r.body.manageUrl).split('/').pop() ?? ''
    registrationId = (await prisma.registration.findFirstOrThrow({ where: { eventId } })).id
    expect(await managed()).toMatchObject({ amountDueCents: 2200, paid: false })
    expect((await post(`/public/registrations/${token}/confirm`)).body.code).toBe(
      'PAYMENT_REQUIRED',
    )
    // Sans clé Stripe (dev, CI), la session de paiement est refusée proprement
    expect((await post(`/public/registrations/${token}/checkout`)).body.code).toBe(
      'PAYMENTS_DISABLED',
    )
  })

  it('webhook de paiement rejoué : un seul paiement, place définitive, reçu envoyé', async () => {
    const payments = app.get(PaymentsService)
    await payments.handle(session())
    await payments.handle(session())
    const rows = await prisma.payment.findMany({ where: { registrationId } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'SUCCEEDED', amountCents: 2200, feeCents: 200 })
    expect(await managed()).toMatchObject({
      paid: true,
      amountDueCents: null,
      offerExpiresAt: null,
    })
  })

  it('remboursement partiel, désistement dans le délai, annulation de l’épreuve', async () => {
    const payments = app.get(PaymentsService)
    const refunds: { amount?: number; refund_application_fee?: boolean }[] = []
    // Stripe simulé : on vérifie ce qui lui est demandé
    ;(payments as unknown as { stripe: unknown }).stripe = {
      refunds: { create: async (params: (typeof refunds)[number]) => refunds.push(params) },
    }
    const jap = { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' }
    const payment = await prisma.payment.findFirstOrThrow({ where: { registrationId } })
    const res = await fetch(`${base}/tournaments/${tournamentId}/payments/${payment.id}/refund`, {
      method: 'POST',
      headers: jap,
      body: JSON.stringify({ amountCents: 500, reason: 'Geste commercial' }),
    })
    expect(await res.json()).toEqual({ refundedCents: 500, status: 'PARTIALLY_REFUNDED' })
    expect(refunds[0]).toMatchObject({ amount: 500, refund_application_fee: false })

    // Désistement de la paire elle-même, avant J-1 : remboursée moins la retenue du club
    await prisma.club.update({
      where: { id: CLUB },
      data: { refundDeadlineDays: 1, refundRetainedCents: 100 },
    })
    const second = await post(`/public/events/${eventId}/registrations`, {
      players: [0, 1].map((k) => ({
        licence: `830001${k}`,
        firstName: 'Paie',
        lastName: `Seconde ${k}`,
        sex: 'M',
        birthYear: 1990,
        ranking: 600,
      })),
      email: 'second@example.test',
      phone: '0600000000',
      availability: '',
      consent: true,
      website: '',
      elapsedMs: 20_000,
    })
    const secondId = (
      await prisma.registration.findFirstOrThrow({
        where: { eventId, id: { not: registrationId } },
      })
    ).id
    await payments.handle(
      stripeEvent('checkout.session.completed', {
        id: 'cs_test_e2e_2',
        payment_status: 'paid',
        payment_intent: 'pi_test_e2e_2',
        amount_total: 2200,
        metadata: { registrationId: secondId, shareId: '', fee: '200' },
      }),
    )
    const secondToken = String(second.body.manageUrl).split('/').pop()
    expect((await post(`/public/registrations/${secondToken}/withdraw`)).body.status).toBe(
      'WITHDRAWN',
    )
    expect(refunds[1]).toMatchObject({ amount: 2100 })

    // Annulation : le reste de la première paire est rendu, commission comprise
    const cancel = await fetch(`${base}/tournaments/${tournamentId}/events/${eventId}/cancel`, {
      method: 'POST',
      headers: jap,
    })
    expect(await cancel.json()).toEqual({ withdrawn: 1, refunded: 1 })
    expect(refunds[2]).toMatchObject({ amount: 1700, refund_application_fee: true })
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({
      status: 'REFUNDED',
      refundedCents: 2200,
    })
  })

  it('échec, litige et compte désactivé', async () => {
    const payments = app.get(PaymentsService)
    await payments.handle(
      stripeEvent('charge.dispute.created', {
        payment_intent: 'pi_test_e2e',
        reason: 'fraudulent',
      }),
    )
    expect((await prisma.payment.findFirstOrThrow({ where: { registrationId } })).status).toBe(
      'DISPUTED',
    )
    await payments.handle(
      stripeEvent('payment_intent.payment_failed', {
        id: 'pi_test_failed',
        amount: 2100,
        metadata: { registrationId },
      }),
    )
    expect(await prisma.payment.count({ where: { registrationId, status: 'FAILED' } })).toBe(1)
    await payments.handle(stripeEvent('account.updated', { id: ACCOUNT, charges_enabled: false }))
    expect(
      (await prisma.club.findUniqueOrThrow({ where: { id: CLUB } })).stripeChargesEnabled,
    ).toBe(false)
    const logs = await prisma.tournamentLog.findMany({
      where: { tournamentId, action: { startsWith: 'payment.' } },
    })
    expect(logs.map((l) => l.action).sort()).toEqual([
      'payment.disputed',
      'payment.refunded',
      'payment.refunded',
      'payment.refunded',
      'payment.succeeded',
      'payment.succeeded',
    ])
  })
})

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import Stripe from 'stripe'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { JobsService } from '../jobs/jobs.service'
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
    // Tâches lancées à la main : les autres tests partagent la même file
    vi.spyOn(app.get(JobsService), 'send').mockResolvedValue(null)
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
      body: JSON.stringify({ reason: 'Pas assez de paires' }),
    })
    expect(await cancel.json()).toEqual({ withdrawn: 1, refunding: 1 })
    expect(await payments.refundMarked(tournamentId, 'jap-demo')).toBe(0)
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

  /** Nouvelle paire inscrite, ses deux parts à payer (1 000 centimes chacune, 100 de frais). */
  const pair = async (k: number) => {
    const res = await post(`/public/events/${eventId}/registrations`, {
      players: [0, 1].map((i) => ({
        licence: `83${k}000${i}`,
        firstName: 'Paie',
        lastName: `Trou ${k}${i}`,
        sex: 'M',
        birthYear: 1990,
        ranking: 700 + k,
      })),
      email: `trou${k}@example.test`,
      phone: '0600000000',
      availability: '',
      consent: true,
      website: '',
      elapsedMs: 20_000,
    })
    const manage = String(res.body.manageUrl).split('/').pop() ?? ''
    const reg = await prisma.registration.findUniqueOrThrow({
      where: { manageToken: manage },
      include: { shares: { orderBy: { createdAt: 'asc' } } },
    })
    return { id: reg.id, token: manage, shares: reg.shares.map((x) => x.id) }
  }
  const paidSession = (id: string, registration: string, shares: string[], account = ACCOUNT) => ({
    ...stripeEvent('checkout.session.completed', {
      id: `cs_${id}`,
      payment_status: 'paid',
      payment_intent: `pi_${id}`,
      amount_total: 1100 * shares.length,
      metadata: {
        registrationId: registration,
        shareId: shares.length === 1 ? shares[0] : '',
        fee: String(100 * shares.length),
        shares: shares.map((x) => `${x}:1000`).join(','),
      },
    }),
    account,
  })
  const stubStripe = (stub: object) => {
    ;(app.get(PaymentsService) as unknown as { stripe: unknown }).stripe = stub
  }
  /** Épreuve annulée plus haut et compte désactivé : rouverts pour les essais suivants. */
  const reopen = async () => {
    await prisma.event.update({ where: { id: eventId }, data: { cancelledAt: null } })
    await prisma.club.update({
      where: { id: CLUB },
      data: { stripeChargesEnabled: true, refundDeadlineDays: 1, refundRetainedCents: 500 },
    })
  }

  it('carte refusée puis acceptée dans la même session : le paiement compte', async () => {
    await reopen()
    const payments = app.get(PaymentsService)
    const p = await pair(1)
    await payments.handle(
      stripeEvent('payment_intent.payment_failed', {
        id: 'pi_retry',
        amount: 2200,
        metadata: { registrationId: p.id },
      }),
    )
    await payments.handle(paidSession('retry', p.id, p.shares))
    await payments.handle(paidSession('retry', p.id, p.shares))
    const rows = await prisma.payment.findMany({ where: { registrationId: p.id } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'SUCCEEDED', amountCents: 2200, feeCents: 200 })
    const reg = await prisma.registration.findUniqueOrThrow({ where: { id: p.id } })
    expect(reg.offerExpiresAt).toBeNull()
  })

  it('événement venu du compte Stripe d’un autre club : ignoré', async () => {
    const p = await pair(2)
    await app
      .get(PaymentsService)
      .handle(paidSession('autre', p.id, p.shares, 'acct_un_autre_club'))
    expect(await prisma.payment.count({ where: { registrationId: p.id } })).toBe(0)
    await prisma.registration.update({ where: { id: p.id }, data: { status: 'WITHDRAWN' } })
  })

  it('part payée deux fois : seul le doublon est remboursé, frais compris', async () => {
    const refunds: object[] = []
    stubStripe({ refunds: { create: async (params: object) => refunds.push(params) } })
    const payments = app.get(PaymentsService)
    const p = await pair(3)
    const [first = '', second = ''] = p.shares
    await payments.handle(paidSession('part', p.id, [first]))
    await payments.handle(paidSession('deux', p.id, [first, second]))
    expect(refunds).toHaveLength(1)
    expect(refunds[0]).toMatchObject({
      payment_intent: 'pi_deux',
      amount: 1100,
      refund_application_fee: true,
    })
    const reg = await prisma.registration.findUniqueOrThrow({ where: { id: p.id } })
    expect(reg.offerExpiresAt).toBeNull()
    const cash = await payments.summary(tournamentId)
    expect(cash.pairs.find((x) => x.registrationId === p.id)).toMatchObject({ state: 'paye' })
    await prisma.registration.update({ where: { id: p.id }, data: { status: 'WITHDRAWN' } })
  })

  it('désistement : la retenue par paire n’est prise qu’une fois pour deux parts', async () => {
    const refunds: { amount: number }[] = []
    stubStripe({ refunds: { create: async (params: { amount: number }) => refunds.push(params) } })
    const payments = app.get(PaymentsService)
    const p = await pair(4)
    const [first = '', second = ''] = p.shares
    await payments.handle(paidSession('moitie1', p.id, [first]))
    await payments.handle(paidSession('moitie2', p.id, [second]))
    await post(`/public/registrations/${p.token}/withdraw`)
    expect(refunds.reduce((n, x) => n + x.amount, 0)).toBe(2200 - 500)
  })

  it('retour de Stripe : le paiement est validé sans webhook, une seule fois', async () => {
    const p = await pair(5)
    const event = paidSession('retour', p.id, p.shares)
    stubStripe({
      checkout: { sessions: { retrieve: async () => event.data.object } },
    })
    const confirm = () =>
      fetch(`${base}/public/checkout/confirm`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: p.token, sessionId: 'cs_retour' }),
      })
    expect((await confirm()).status).toBe(204)
    await app.get(PaymentsService).handle(event)
    expect((await confirm()).status).toBe(204)
    expect(await prisma.payment.count({ where: { registrationId: p.id } })).toBe(1)
    const reg = await prisma.registration.findUniqueOrThrow({ where: { id: p.id } })
    expect(reg.offerExpiresAt).toBeNull()
  })

  describe('avec une clé de test', () => {
    const service = () => app.get(PaymentsService)
    const configured = () => service() as unknown as { env: Record<string, unknown> }
    let env: Record<string, unknown>
    beforeAll(() => {
      env = configured().env
      configured().env = {
        ...env,
        STRIPE_SECRET_KEY: 'sk_test_padelja',
        STRIPE_WEBHOOK_SECRET: 'whsec_padelja',
      }
    })
    afterAll(() => {
      configured().env = env
    })

    it('webhook signé : l’événement de l’autre mode (test ou réel) est ignoré', async () => {
      await prisma.registration.updateMany({ where: { eventId }, data: { status: 'WITHDRAWN' } })
      const stripe = new Stripe('sk_test_padelja')
      stubStripe(stripe)
      const p = await pair(6)
      const send = (livemode: boolean) => {
        const payload = JSON.stringify({ ...paidSession('mode', p.id, p.shares), livemode })
        const header = stripe.webhooks.generateTestHeaderString({
          payload,
          secret: 'whsec_padelja',
        })
        return service().webhook(Buffer.from(payload), header)
      }
      await send(true)
      expect(await prisma.payment.count({ where: { registrationId: p.id } })).toBe(0)
      await send(false)
      expect(await prisma.payment.count({ where: { registrationId: p.id } })).toBe(1)
    })

    it('Checkout : carte seulement, retour avec la session, une clé par contenu', async () => {
      const calls: { params: Stripe.Checkout.SessionCreateParams; key: string }[] = []
      stubStripe({
        checkout: {
          sessions: {
            create: async (
              params: Stripe.Checkout.SessionCreateParams,
              o: { idempotencyKey: string },
            ) => {
              calls.push({ params, key: o.idempotencyKey })
              return { url: 'https://checkout.stripe.com/c/pay/cs_test' }
            },
          },
        },
      })
      const p = await pair(7)
      expect((await post(`/public/registrations/${p.token}/checkout`)).status).toBe(201)
      const { payToken } = await prisma.registrationShare.findUniqueOrThrow({
        where: { id: p.shares[0] ?? '' },
      })
      expect((await post(`/public/shares/${payToken}/checkout`, { both: true })).status).toBe(201)
      expect(calls[0]?.params).toMatchObject({
        allowed_payment_method_types: ['card'],
        payment_intent_data: { application_fee_amount: 200 },
      })
      expect(calls[0]?.params.success_url).toContain('paiement=ok&session={CHECKOUT_SESSION_ID}')
      expect(calls[0]?.key).not.toBe(calls[1]?.key)
    })

    it('compte Stripe créé avec une autre clé : le club en reçoit un neuf', async () => {
      stubStripe({
        v2: {
          core: {
            accounts: { create: async () => ({ id: 'acct_test_neuf' }) },
            accountLinks: {
              create: async ({ account }: { account: string }) => {
                if (account === ACCOUNT)
                  throw Object.assign(new Error('No such account'), { code: 'resource_missing' })
                return { url: `https://connect.stripe.com/${account}` }
              },
            },
          },
        },
      })
      expect(await service().onboarding(CLUB)).toEqual({
        url: 'https://connect.stripe.com/acct_test_neuf',
      })
      expect(await prisma.club.findUniqueOrThrow({ where: { id: CLUB } })).toMatchObject({
        stripeAccountId: 'acct_test_neuf',
        stripeChargesEnabled: false,
      })
    })
  })
})

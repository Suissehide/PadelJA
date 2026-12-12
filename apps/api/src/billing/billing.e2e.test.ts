import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type Stripe from 'stripe'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { BillingService } from './billing.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

/** Club à part : les autres tests tournent en parallèle sur club-demo. */
const CLUB = 'club-abonnement-e2e'
const CUSTOMER = 'cus_test_pro_e2e'

/** Abonnement Club Pro (Stripe Billing) : simulation sans Stripe et webhooks rejoués, sans réseau. */
describe.skipIf(!hasDatabase)('Abonnement Club Pro', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string

  const call = async (method: string, path: string, body?: unknown, user = 'jap-demo') => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const club = () => prisma.club.findUniqueOrThrow({ where: { id: CLUB } })
  const subscription = (
    type: string,
    sub: { id: string; status: string; cancel_at_period_end?: boolean },
  ) =>
    ({
      id: `evt_${type}_${sub.status}`,
      type,
      data: {
        object: {
          customer: CUSTOMER,
          metadata: { clubId: CLUB },
          cancel_at: null,
          cancel_at_period_end: false,
          items: { data: [{ current_period_end: 1_900_000_000 }] },
          ...sub,
        },
      },
    }) as unknown as Stripe.Event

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
        name: 'Club abonnement e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: {
          create: [
            { userId: 'jap-demo', role: 'ADMIN' },
            { userId: 'adjoint-demo', role: 'JAP' },
          ],
        },
      },
    })
  })
  afterAll(async () => {
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await app?.close()
    await prisma.$disconnect()
  })

  it('simulation sans Stripe : abonnement, résiliation programmée, fin', async () => {
    const start = await call('GET', `/clubs/${CLUB}/billing`)
    expect(start.body).toMatchObject({
      mode: 'simulation',
      pro: false,
      status: null,
      priceCents: 2900,
    })

    const checkout = await call('POST', `/clubs/${CLUB}/billing/checkout`)
    expect(checkout.status).toBe(201)
    expect(checkout.body.url).toMatch(/\/abonnement\?abonnement=ok$/)
    expect(await club()).toMatchObject({ pro: true, proStatus: 'active' })
    expect((await call('POST', `/clubs/${CLUB}/billing/checkout`)).body.code).toBe(
      'ALREADY_SUBSCRIBED',
    )

    const cancel = await call('POST', `/clubs/${CLUB}/billing/simulate`, { event: 'cancel' })
    expect(cancel.body.pro).toBe(true)
    expect(cancel.body.cancelAt).toBe(cancel.body.renewsAt)
    expect(cancel.body.invoices).toHaveLength(1)
    expect(cancel.body.paymentMethod).toMatch(/4242$/)

    const end = await call('POST', `/clubs/${CLUB}/billing/simulate`, { event: 'end' })
    expect(end.body).toMatchObject({ pro: false, status: 'canceled', cancelAt: null })
  })

  it('réservé à l’admin du club pour payer, lisible par le JAP', async () => {
    expect((await call('GET', `/clubs/${CLUB}/billing`, undefined, 'adjoint-demo')).status).toBe(
      200,
    )
    expect(
      (await call('POST', `/clubs/${CLUB}/billing/checkout`, undefined, 'adjoint-demo')).status,
    ).toBe(403)
  })

  it('webhooks : ouverture, impayé, résiliation, et Club Pro offert conservé', async () => {
    const billing = app.get(BillingService)
    await prisma.club.update({
      where: { id: CLUB },
      data: { pro: false, proStatus: null, stripeCustomerId: CUSTOMER },
    })

    await billing.handle(
      subscription('customer.subscription.created', { id: 'sub_e2e', status: 'active' }),
    )
    expect(await club()).toMatchObject({ pro: true, stripeSubscriptionId: 'sub_e2e' })
    expect((await club()).proPeriodEnd?.getTime()).toBe(1_900_000_000_000)

    await billing.handle(
      subscription('customer.subscription.updated', { id: 'sub_e2e', status: 'past_due' }),
    )
    expect((await club()).pro).toBe(true)

    await billing.handle(
      subscription('customer.subscription.updated', {
        id: 'sub_e2e',
        status: 'active',
        cancel_at_period_end: true,
      }),
    )
    expect((await club()).proCancelAt?.getTime()).toBe(1_900_000_000_000)

    // Un ancien abonnement qui se termine ne coupe pas l'abonnement en cours
    await billing.handle(
      subscription('customer.subscription.deleted', { id: 'sub_old', status: 'canceled' }),
    )
    expect((await club()).pro).toBe(true)

    await billing.handle(
      subscription('customer.subscription.deleted', { id: 'sub_e2e', status: 'canceled' }),
    )
    expect(await club()).toMatchObject({ pro: false, proStatus: 'canceled', proCancelAt: null })
    const log = await prisma.auditLog.findFirst({
      where: { target: CLUB, actorId: 'stripe' },
      orderBy: { createdAt: 'desc' },
    })
    expect(log?.after).toMatchObject({ pro: false, status: 'canceled' })

    // Offert par la plateforme : reste ouvert même sans abonnement
    await prisma.club.update({ where: { id: CLUB }, data: { proManual: true } })
    await billing.handle(
      subscription('customer.subscription.updated', { id: 'sub_e2e', status: 'canceled' }),
    )
    expect((await club()).pro).toBe(true)
  })

  it('webhook non signé refusé', async () => {
    const res = await fetch(`${base}/stripe/billing-webhook`, { method: 'POST', body: '{}' })
    expect(res.status).toBe(409)
  })
})

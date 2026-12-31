import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { PaymentsService } from '../payments/payments.service'
import { hasDatabase, testPrisma } from '../test/db'
import { NoticesService } from './notices.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
type Notice = Parameters<NoticesService['send']>[0]

/** Club à part : les autres tests tournent en parallèle sur club-demo. */
const CLUB = 'club-annulation-e2e'
const PAIRS = 30
/** Part d'un joueur : 10 € au club et 1 € de frais. */
const SHARE = 1100

/** Annuler ou reporter un tournoi (PJA-125), Stripe simulé. Licences 85… */
describe.skipIf(!hasDatabase)('Annuler ou reporter un tournoi (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let payments: PaymentsService
  const queued: { name: string; data: AnyBody }[] = []
  const mails: { to: string; subject: string; text: string }[] = []
  const refunds: { payment_intent: string; amount: number; refund_application_fee: boolean }[] = []
  /** Paiements que Stripe refuse de rembourser. */
  const refused = new Set<string>()

  const call = async (
    method: string,
    path: string,
    body?: unknown,
    user: string | null = 'jap-demo',
  ) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(user && { 'x-dev-user-id': user }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const publicCall = (method: string, path: string, body?: unknown) =>
    call(method, path, body, null)
  /** Messages mis en file, envoyés comme le ferait la tâche. */
  const sendNotices = async () => {
    const list = queued.filter((q) => q.name === 'cancellation.notice')
    queued.length = 0
    for (const n of list) await app.get(NoticesService).send(n.data as Notice)
  }

  let licence = 85_00000
  /** Tournoi ouvert, deux épreuves, `pairs` paires dans la première, chaque part payée en ligne. */
  async function tournament(pairs: number) {
    const created = await call('POST', `/clubs/${CLUB}/tournaments`, {
      name: 'Open de la pluie',
      startsOn: '2027-03-06',
      endsOn: '2027-03-07',
      courtIds: [],
      events: ['MEN', 'WOMEN'].map((gender) => ({
        category: 'P100',
        gender,
        matchFormat: 'D2',
        maxTeams: 32,
        priceCents: 1000,
      })),
    })
    expect(created.status).toBe(201)
    const id = created.body.id as string
    const [eventId, otherId] = ['MEN', 'WOMEN'].map(
      (g) => created.body.events.find((e: AnyBody) => e.gender === g).id as string,
    )
    await prisma.tournament.update({ where: { id }, data: { status: 'REGISTRATION_OPEN' } })
    await prisma.event.updateMany({
      where: { tournamentId: id },
      data: { startsAt: new Date('2027-03-06T08:00:00.000Z') },
    })
    for (let i = 0; i < pairs; i++) {
      const players = [0, 1].map((k) => {
        const n = licence++
        return {
          clubId: CLUB,
          licence: String(n),
          firstName: `Zoé${k}`,
          lastName: `Pluie ${n}`,
          sex: 'M' as const,
          birthYear: 1990,
          ranking: 700,
          email: `${n}@example.test`,
        }
      })
      await prisma.registration.create({
        data: {
          event: { connect: { id: String(eventId) } },
          status: 'CONFIRMED',
          contactEmail: players[0]?.email,
          manageToken: `gerer-${id}-${i}`,
          team: {
            create: {
              members: {
                create: players.map((p, k) => ({ position: k + 1, player: { create: p } })),
              },
            },
          },
        },
      })
    }
    const regs = await prisma.registration.findMany({
      where: { eventId },
      include: { team: { include: { members: { include: { player: true } } } } },
      orderBy: { manageToken: 'asc' },
    })
    for (const r of regs)
      for (const m of r.team.members) {
        const share = await prisma.registrationShare.create({
          data: {
            registrationId: r.id,
            playerId: m.playerId,
            email: m.player.email,
            payToken: `part-${r.id}-${m.position}`,
            priceCents: 1000,
          },
        })
        await prisma.payment.create({
          data: {
            registrationId: r.id,
            shareId: share.id,
            method: 'ONLINE',
            status: 'SUCCEEDED',
            amountCents: SHARE,
            feeCents: 100,
            stripePaymentIntentId: `pi_${share.id}`,
          },
        })
      }
    return { id, code: created.body.code as string, eventId: String(eventId), otherId, regs }
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    payments = app.get(PaymentsService)
    // Tâches lancées à la main : les autres tests partagent la même file
    vi.spyOn(app.get(JobsService), 'send').mockImplementation(async (name, data) => {
      queued.push({ name, data })
      return null
    })
    vi.spyOn(app.get(MailService), 'send').mockImplementation(async (m) => {
      mails.push(m)
    })
    ;(payments as unknown as { stripe: unknown }).stripe = {
      refunds: {
        create: async (p: (typeof refunds)[number]) => {
          if (refused.has(p.payment_intent)) throw new Error('Solde insuffisant')
          refunds.push(p)
        },
      },
      paymentIntents: {
        retrieve: async () => ({
          status: 'succeeded',
          latest_charge: { amount_refunded: 0, refunded: false },
        }),
      },
    }
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Club de la pluie',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        stripeAccountId: 'acct_annulation_e2e',
        stripeChargesEnabled: true,
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
  })

  afterAll(async () => {
    await prisma.payment.deleteMany({
      where: { registration: { event: { tournament: { clubId: CLUB } } } },
    })
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '85' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '85' } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('annuler un tournoi de 30 paires payées rembourse toutes les parts en une action', async () => {
    const t = await tournament(PAIRS)
    // Une 31e paire a payé en espèces : signalée, jamais remboursée d'office
    const cash = await call('POST', `/tournaments/${t.id}/events/${t.eventId}/registrations`, {
      players: [0, 1].map((k) => ({
        licence: `85900${k}0`,
        firstName: 'Sur',
        lastName: `Place ${k}`,
        sex: 'M',
        birthYear: 1990,
        ranking: 700,
      })),
    })
    expect(cash.status).toBe(201)
    const cashReg = await prisma.registration.findFirstOrThrow({
      where: { eventId: t.eventId, manageToken: null },
    })
    await prisma.payment.create({
      data: { registrationId: cashReg.id, method: 'CASH', status: 'SUCCEEDED', amountCents: 2000 },
    })

    expect((await call('POST', `/tournaments/${t.id}/cancel`, { reason: 'x' })).status).toBe(400)
    const res = await call('POST', `/tournaments/${t.id}/cancel`, { reason: 'Pluie annoncée' })
    expect(res.body).toEqual({ withdrawn: PAIRS + 1, refunding: PAIRS * 2 })
    // Deux clics : une seule annulation
    expect((await call('POST', `/tournaments/${t.id}/cancel`, { reason: 'Encore' })).status).toBe(
      409,
    )

    // Un refus de Stripe n'arrête pas les autres et se relance depuis le bilan
    const stuck = await prisma.payment.findFirstOrThrow({
      where: { registrationId: t.regs[3]?.id },
    })
    refused.add(String(stuck.stripePaymentIntentId))
    expect(await payments.refundMarked(t.id, 'jap-demo')).toBe(1)
    expect(refunds).toHaveLength(PAIRS * 2 - 1)
    expect(refunds.every((r) => r.amount === SHARE && r.refund_application_fee)).toBe(true)
    await sendNotices()
    const report = (await call('GET', `/tournaments/${t.id}/cancellation`)).body
    expect(report).toMatchObject({
      cancelled: { reason: 'Pluie annoncée' },
      postponed: null,
      refunds: { total: PAIRS * 2, done: PAIRS * 2 - 1, pending: 0 },
      onSite: { payments: 1, cents: 2000 },
      notice: { emails: PAIRS * 2, emailsFailed: 0, unreachable: [expect.any(String)] },
    })
    expect(report.refunds.failed).toEqual([
      expect.objectContaining({ paymentId: stuck.id, amountCents: SHARE }),
    ])
    refused.clear()
    const retry = await call('POST', `/tournaments/${t.id}/cancellation/retry`)
    expect(retry.body.refunds).toMatchObject({ done: PAIRS * 2, refundedCents: PAIRS * 2 * SHARE })
    expect(
      await prisma.payment.count({
        where: { status: 'REFUNDED', registration: { eventId: t.eventId } },
      }),
    ).toBe(PAIRS * 2)

    // Page publique « annulé », tournoi figé
    expect((await publicCall('GET', `/public/tournaments/${t.code}/state`)).body).toMatchObject({
      state: 'CANCELLED',
      reason: 'Pluie annoncée',
      refunded: true,
    })
    expect((await call('PATCH', `/tournaments/${t.id}`, { name: 'Autre nom' })).body.code).toBe(
      'TOURNAMENT_CANCELLED',
    )
    // Un reçu et un message par joueur
    expect(mails.filter((m) => m.subject.startsWith('Tournoi annulé ·'))).toHaveLength(PAIRS * 2)
  })

  it('annuler une épreuve laisse l’autre ouverte', async () => {
    const t = await tournament(2)
    const res = await call('POST', `/tournaments/${t.id}/events/${t.eventId}/cancel`, {
      reason: 'Pas assez de paires',
    })
    expect(res.body).toEqual({ withdrawn: 2, refunding: 4 })
    expect(await payments.refundMarked(t.id, null)).toBe(0)
    const players = [0, 1].map((k) => ({
      licence: `85910${k}0`,
      firstName: 'Tard',
      lastName: `Venue ${k}`,
      sex: 'F',
      birthYear: 1990,
      ranking: 700,
    }))
    const register = (eventId: string | undefined) =>
      call('POST', `/tournaments/${t.id}/events/${eventId}/registrations`, { players })
    expect((await register(t.eventId)).body.code).toBe('EVENT_CANCELLED')
    expect((await register(t.otherId)).status).toBe(201)
    const page = (await publicCall('GET', `/public/tournaments/${t.code}/registration`)).body
    const cancelled = page.events.filter((e: AnyBody) => e.cancelled)
    expect(cancelled.map((e: AnyBody) => e.id)).toEqual([t.eventId])
  })

  it('reporter garde les inscriptions ; confirmer garde sa place, refuser rembourse tout', async () => {
    const t = await tournament(3)
    refunds.length = 0
    mails.length = 0
    queued.length = 0
    const res = await call('POST', `/tournaments/${t.id}/postpone`, {
      startsOn: '2027-04-03',
      reason: 'Terrains inondés',
    })
    expect(res.body).toEqual({ asked: 3 })
    await sendNotices()
    expect(mails).toHaveLength(6)
    expect(mails.every((m) => m.text.includes('/inscription/payer/part-'))).toBe(true)

    const after = await prisma.tournament.findUniqueOrThrow({
      where: { id: t.id },
      include: { events: true },
    })
    expect(after.endsOn.toISOString()).toContain('2027-04-04')
    // 9 h à Paris avant et après le passage à l'heure d'été
    expect(after.events[0]?.startsAt?.toISOString()).toBe('2027-04-03T07:00:00.000Z')
    expect((await publicCall('GET', `/public/tournaments/${t.code}`)).body.postponedFrom).toBe(
      '2027-03-06',
    )

    const token = (pair: number, k: number) => `part-${t.regs[pair]?.id}-${k}`
    const answer = (pair: number, k: number, keep: boolean) =>
      publicCall('POST', `/public/shares/${token(pair, k)}/postpone`, { keep })
    expect((await answer(0, 1, true)).status).toBe(201)
    expect((await answer(0, 2, true)).status).toBe(201)
    // Paire 1 : le premier confirme, le second ne peut pas
    expect((await answer(1, 1, true)).status).toBe(201)
    expect((await answer(1, 2, false)).body.cancelled ?? false).toBe(false)
    expect(await payments.refundMarked(t.id, null)).toBe(0)
    expect(refunds.map((r) => [r.amount, r.refund_application_fee])).toEqual([
      [SHARE, true],
      [SHARE, true],
    ])
    mails.length = 0
    await sendNotices()
    // Seul le partenaire est prévenu
    expect(mails.map((m) => m.subject)).toEqual(['Ta paire est désistée · Open de la pluie'])

    const report = (await call('GET', `/tournaments/${t.id}/cancellation`)).body
    expect(report.postponed).toMatchObject({
      from: '2027-03-06',
      confirmed: 1,
      waiting: 1,
      withdrawn: 1,
    })
    // Inscriptions et paiements des autres intacts
    expect(
      await prisma.payment.count({
        where: {
          status: 'SUCCEEDED',
          registrationId: { in: [0, 2].map((i) => String(t.regs[i]?.id)) },
        },
      }),
    ).toBe(4)
    expect(
      await prisma.registration.count({ where: { eventId: t.eventId, status: 'CONFIRMED' } }),
    ).toBe(2)
  })

  it('un tournoi commencé ne se reporte plus, un adjoint n’annule pas', async () => {
    const t = await tournament(0)
    await prisma.tournamentReferee.create({
      data: { tournamentId: t.id, userId: 'adjoint-demo', role: 'ASSISTANT' },
    })
    expect(
      (await call('POST', `/tournaments/${t.id}/cancel`, { reason: 'Pluie' }, 'adjoint-demo'))
        .status,
    ).toBe(403)
    expect(
      (
        await call('POST', `/tournaments/${t.id}/postpone`, {
          startsOn: '2020-01-01',
          reason: 'Pluie',
        })
      ).body.code,
    ).toBe('PAST_DATE')
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'IN_PROGRESS' } })
    expect(
      (
        await call('POST', `/tournaments/${t.id}/postpone`, {
          startsOn: '2027-04-03',
          reason: 'Pluie',
        })
      ).body.code,
    ).toBe('NOT_POSTPONABLE')
  })
})

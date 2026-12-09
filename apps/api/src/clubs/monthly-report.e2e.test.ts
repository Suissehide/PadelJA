import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { MailService } from '../mail/mail.service'
import { hasDatabase, testPrisma } from '../test/db'
import { MonthlyReportService } from './monthly-report.service'

process.env.DEV_AUTH_HEADER = 'true'
// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-monthly-e2e'

/** Bilan mensuel (PJA-107) : chiffres du mois, comparaison, pas d'envoi à vide ni au club qui l'a coupé. Licences 76… */
describe.skipIf(!hasDatabase)('Bilan mensuel du club (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const cleanup = async () => {
    await prisma.payment.deleteMany({
      where: { registration: { event: { tournament: { clubId: CLUB } } } },
    })
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({ where: { members: { some: { player: { clubId: CLUB } } } } })
    await prisma.player.deleteMany({ where: { clubId: CLUB } })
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
        name: 'Bilan e2e',
        city: 'Nantes',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'ADMIN' } },
      },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('compte le mois, compare au précédent et envoie seulement un bilan non vide', async () => {
    const t = (
      await call('POST', `/clubs/${CLUB}/tournaments`, {
        name: 'Bilan mars',
        startsOn: '2027-03-13',
        endsOn: '2027-03-13',
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4, priceCents: 2000 },
        ],
      })
    ).body
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'REGISTRATION_OPEN' } })
    await fetch(`${base}/public/events/${t.events[0].id}/registrations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        players: [0, 1].map((j) => ({
          licence: `760000${j}`,
          firstName: 'Bilan',
          lastName: `Joueur ${j}`,
          sex: 'M',
          birthYear: 1990,
          ranking: 600,
        })),
        email: 'bilan@example.test',
        phone: '0600000000',
        availability: '',
        consent: true,
        website: '',
        elapsedMs: 20_000,
      }),
    })
    const reg = await prisma.registration.findFirstOrThrow({ where: { eventId: t.events[0].id } })
    await call('POST', `/tournaments/${t.id}/payments/on-site`, {
      teamId: reg.teamId,
      method: 'CASH',
      clientRef: 'e2e-monthly-1',
    })
    // Encaissement daté du mois du tournoi
    await prisma.payment.updateMany({
      where: { registrationId: reg.id },
      data: { createdAt: new Date('2027-03-13T10:00:00Z') },
    })

    const march = (await call('GET', `/clubs/${CLUB}/monthly-report?month=2027-03`)).body
    expect(march.current).toMatchObject({
      tournaments: 1,
      teams: 1,
      fill: 0.25,
      onSiteCents: 2000,
      onlineCents: 0,
    })
    expect(march.previous).toMatchObject({ tournaments: 0, teams: 0, onSiteCents: 0 })
    expect(march.categories).toEqual([{ label: 'P100 Messieurs', teams: 1, capacity: 4 }])
    expect(march.empty).toBe(false)
    expect((await call('GET', `/clubs/${CLUB}/monthly-report?month=2027-05`)).body.empty).toBe(true)

    const mail = app.get(MailService)
    const send = vi.spyOn(mail, 'send').mockResolvedValue()
    const mine = () => send.mock.calls.filter(([m]) => m.subject.includes('Bilan e2e'))
    const monthly = app.get(MonthlyReportService)
    await monthly.sendAll(new Date('2027-06-01T08:00:00Z')) // mai : vide
    expect(mine()).toHaveLength(0)
    await monthly.sendAll(new Date('2027-04-01T08:00:00Z'))
    expect(mine()).toHaveLength(1)
    expect(mine()[0]?.[0].html).toContain('20 €')
    send.mockClear()
    await call('PATCH', `/clubs/${CLUB}`, { monthlyReport: false })
    await monthly.sendAll(new Date('2027-04-01T08:00:00Z'))
    expect(mine()).toHaveLength(0)
    send.mockRestore()
  })
})

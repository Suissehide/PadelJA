import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const CLUB = 'club-joueur-e2e'
const USER = 'joueur-e2e'
const EMAIL = 'Joueur.E2E@example.test'

/** Espace joueur et calendrier .ics (PJA-65). Licences 81… */
describe.skipIf(!hasDatabase)('Espace joueur (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId = ''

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
        name: 'Club joueur e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t: AnyBody = await (
      await fetch(`${base}/clubs/${CLUB}/tournaments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
        body: JSON.stringify({
          name: 'Test joueur',
          startsOn: '2027-03-06',
          endsOn: '2027-03-06',
          courtIds: [],
          events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
        }),
      })
    ).json()
    tournamentId = t.id
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
    // Inscription en ligne AVANT la création du compte, avec l'e-mail de contact
    const res = await fetch(`${base}/public/events/${t.events[0].id}/registrations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        players: [0, 1].map((j) => ({
          licence: `810000${j}`,
          firstName: 'Joueur',
          lastName: `E2E ${j}`,
          sex: 'M',
          birthYear: 1990,
          ranking: 600,
        })),
        email: 'joueur.e2e@example.test',
        phone: '0600000000',
        availability: '',
        consent: true,
        website: '',
        elapsedMs: 20_000,
      }),
    })
    expect(res.status).toBe(201)
    await prisma.user.create({
      data: { id: USER, email: EMAIL, name: 'Joueur', emailVerified: true },
    })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '81' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '81' } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.user.deleteMany({ where: { id: USER } })
    await prisma.$disconnect()
    await app.close()
  })

  it('rattache l’inscription antérieure, calendrier .ics, suppression du compte', async () => {
    const me: AnyBody = await (
      await fetch(`${base}/me/tournaments`, { headers: { 'x-dev-user-id': USER } })
    ).json()
    expect(me.stats).toMatchObject({ tournaments: 1, played: 0 })
    expect(me.tournaments).toMatchObject([
      {
        name: 'Test joueur',
        club: 'Club joueur e2e',
        pair: 'Joueur E2E 0 / Joueur E2E 1',
        upcoming: true,
      },
    ])
    // Statistiques de jeu (PJA-109) : aucun match joué, épreuve pas terminée
    const stats: AnyBody = await (
      await fetch(`${base}/me/stats`, { headers: { 'x-dev-user-id': USER } })
    ).json()
    expect(stats).toMatchObject({ matches: { won: 0, lost: 0 }, bestPartner: null, form: [] })
    expect(stats.palmares).toMatchObject([
      { tournament: 'Test joueur', event: 'P100 Messieurs', place: null },
    ])
    const path = new URL(me.calendarUrl).pathname
    const cal = await fetch(`${base}${path}`)
    expect(cal.headers.get('content-type')).toContain('text/calendar')
    const text = await cal.text()
    expect(text).toContain('BEGIN:VCALENDAR')
    expect(text).toContain('DTSTART;VALUE=DATE:20270306')
    expect(text).toContain('SUMMARY:Padel · Test joueur · P100')
    const english = await (await fetch(`${base}${path}?lang=en`)).text()
    expect(english).toContain('SUMMARY:Padel · Test joueur · P100 Men')
    expect((await fetch(`${base}${path.replace(/\.[^.]+\.ics$/, '.faux.ics')}`)).status).toBe(403)

    // Suppression du compte : les inscriptions restent au tournoi, le lien calendrier ne renvoie plus rien
    expect(
      (await fetch(`${base}/me`, { method: 'DELETE', headers: { 'x-dev-user-id': USER } })).status,
    ).toBe(204)
    expect(await prisma.registration.count({ where: { event: { tournamentId } } })).toBe(1)
    expect((await fetch(`${base}${path}`)).status).toBe(404)
  })
})

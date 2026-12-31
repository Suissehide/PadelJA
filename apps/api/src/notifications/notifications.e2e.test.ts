import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { MyNotifications, NotificationLog, ScheduleView } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WebPushError } from 'web-push'
import { ConvocationsService } from '../draws/convocations.service'
import { type MailContent, MailService } from '../mail/mail.service'
import { type PushNote, PushService } from '../push/push.service'
import { RegistrationsService } from '../registrations/registrations.service'
import { hasDatabase, testPrisma } from '../test/db'
import { NotificationsService } from './notifications.service'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

/** Notifications aux joueurs (PJA-141), licences 79… et comptes notif-… */
describe.skipIf(!hasDatabase)('Notifications joueur (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let notifications: NotificationsService
  const tournaments: string[] = []
  const pushed: { user: string | null; note: PushNote }[] = []
  const mails: MailContent[] = []

  const call = async (path: string, method = 'GET', body?: unknown, user = 'jap-demo') => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(user && { 'x-dev-user-id': user }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    return { status: res.status, body: (text ? JSON.parse(text) : null) as AnyBody }
  }
  const device = (user: string) => ({
    token: `https://fcm.googleapis.com/fcm/send/${user}`,
    platform: 'web',
    keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
  })
  /** Envois depuis le dernier appel, par destinataire. */
  const flush = async () => {
    await notifications.idle()
    const out = {
      push: Object.fromEntries(pushed.map((x) => [x.user, x.note])),
      mails: mails.map((m) => m.to),
    }
    pushed.length = 0
    mails.length = 0
    return out
  }
  const create = async (name: string, startsOn: string, maxTeams: number) => {
    const court = await prisma.court.findFirstOrThrow({ where: { clubId: 'club-demo' } })
    const t = (
      await call('/clubs/club-demo/tournaments', 'POST', {
        name,
        startsOn,
        endsOn: startsOn,
        courtIds: [court.id],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams }],
      })
    ).body
    tournaments.push(t.id)
    return { court, id: t.id as string, code: t.code as string, eventId: t.events[0].id as string }
  }
  const player = (n: number, email?: string) => ({
    licence: `79${String(n).padStart(5, '0')}`,
    firstName: 'Notif',
    lastName: `J${n}`,
    sex: 'M',
    birthYear: 1990,
    ranking: 100 + n,
    ...(email && { email }),
  })
  const log = async (tournamentId: string) =>
    (await call(`/tournaments/${tournamentId}/notifications`)).body as NotificationLog

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    notifications = app.get(NotificationsService)
    app.get(PushService).webTransport = async (d, note) => {
      if (d.token.endsWith('gone')) throw new WebPushError('gone', 410, {}, '', d.token)
      pushed.push({ user: d.userId, note })
    }
    app.get(MailService).send = async (m) => void mails.push(m)
    for (const id of ['notif-a', 'notif-b', 'notif-c', 'notif-d'])
      await prisma.user.upsert({
        where: { id },
        update: {},
        create: { id, email: `${id}@example.test`, emailVerified: true },
      })
    for (const id of ['notif-a', 'notif-b', 'notif-c', 'notif-d'])
      expect((await call('/me/push', 'POST', device(id), id)).status).toBe(204)
  })

  afterAll(async () => {
    await notifications.idle()
    await prisma.tournament.deleteMany({ where: { id: { in: tournaments } } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '79' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '79' } } })
    await prisma.user.deleteMany({ where: { id: { startsWith: 'notif-' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('un abonnement ne peut viser que les services push connus', async () => {
    for (const token of ['http://fcm.googleapis.com/x', 'https://evil.test/fcm.googleapis.com/x'])
      expect((await call('/me/push', 'POST', { ...device('x'), token }, 'notif-a')).status).toBe(
        400,
      )
  })

  it('place libérée : les deux joueurs, chacun son lien, puis relance et réglages', async () => {
    const t = await create('Notif places', '2027-03-20', 4)
    await prisma.event.update({ where: { id: t.eventId }, data: { blockedSpots: 3 } })
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'REGISTRATION_OPEN' } })
    const register = (n: number, email: string, partnerEmail?: string) =>
      call(
        `/public/events/${t.eventId}/registrations`,
        'POST',
        {
          players: [player(n), player(n + 1)],
          email,
          partnerEmail,
          phone: '0600000000',
          availability: '',
          consent: true,
          website: '',
          elapsedMs: 20_000,
        },
        '',
      )
    const first = await register(0, 'premier@example.test')
    // Épreuve complète : « Me prévenir si une place se libère »
    expect((await call(`/me/spot-watches/${t.eventId}`, 'PUT', undefined, 'notif-c')).body).toEqual(
      {
        eventIds: [t.eventId],
      },
    )
    const second = await register(2, 'notif-a@example.test', 'notif-b@example.test')
    const token = (r: { body: AnyBody }) => r.body.manageUrl.split('/').pop()
    await flush()

    await call(`/public/registrations/${token(first)}/withdraw`, 'POST', undefined, '')
    let sent = await flush()
    expect(sent.push['notif-a']).toMatchObject({ title: 'Une place se libère' })
    expect(sent.push['notif-a']?.body).toContain('confirme avant')
    expect(sent.push['notif-a']?.url).toContain(`/inscription/gerer/${token(second)}`)
    expect(sent.push['notif-b']?.body).toContain('Ton partenaire doit la confirmer')
    expect(sent.push['notif-b']?.url).toContain('/inscription/payer/')
    // Une paire attendait : celui qui suit l'épreuve n'est pas prévenu
    expect(sent.push['notif-c']).toBeUndefined()
    expect(sent.mails).toEqual(
      expect.arrayContaining(['notif-a@example.test', 'notif-b@example.test']),
    )

    // Un joueur coupe ce type : plus rien, sur aucun canal, et le JAP le voit
    const settings = (await call('/me/notifications', 'GET', undefined, 'notif-b'))
      .body as MyNotifications
    expect(settings.devices).toBe(1)
    const none = { push: false, email: false, sms: false }
    await call('/me/notifications', 'PUT', { ...settings.prefs, SPOT: none }, 'notif-b')
    const reg = await prisma.registration.findFirstOrThrow({
      where: { eventId: t.eventId, status: 'CONFIRMED' },
    })
    const service = app.get(RegistrationsService)
    const expiresAt = String(reg.offerExpiresAt?.toISOString())
    await service.remindOffer(reg.id, expiresAt)
    sent = await flush()
    expect(Object.keys(sent.push)).toEqual(['notif-a'])
    expect(sent.mails).toEqual(['notif-a@example.test'])
    const [last] = await log(t.id)
    expect(last).toMatchObject({ kind: 'OFFER_REMINDER' })
    expect(last?.deliveries).toContainEqual({
      recipient: 'Notif J3',
      channel: 'NONE',
      status: 'OPTED_OUT',
    })

    // Offre confirmée : la relance programmée ne part plus
    await call(`/public/registrations/${token(second)}/confirm`, 'POST', undefined, '')
    await service.remindOffer(reg.id, expiresAt)
    expect((await flush()).push).toEqual({})

    // Dernière paire retirée, personne n'attend : le joueur qui suivait est prévenu, une seule fois
    await call(`/public/registrations/${token(second)}/withdraw`, 'POST', undefined, '')
    sent = await flush()
    expect(sent.push['notif-c']).toMatchObject({ title: 'Une place s’est libérée' })
    expect((await call('/me/spot-watches', 'GET', undefined, 'notif-c')).body.eventIds).toEqual([])
    expect((await log(t.id))[0]).toMatchObject({ kind: 'SPOT_OPEN', team: null })
    expect((await log(t.id))[0]?.deliveries.every((d) => d.recipient === null)).toBe(true)

    // Épreuve annulée : aucune place à annoncer (PJA-125)
    await call(`/me/spot-watches/${t.eventId}`, 'PUT', undefined, 'notif-c')
    await flush()
    await call(`/tournaments/${t.id}/events/${t.eventId}/cancel`, 'POST', {
      reason: 'Trop peu de paires',
      sms: false,
    })
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: t.eventId } })).cancelledAt,
    ).not.toBeNull()
    expect((await flush()).push['notif-c']).toBeUndefined()
    expect((await call(`/me/spot-watches/${t.eventId}`, 'PUT', undefined, 'notif-c')).status).toBe(
      404,
    )
  })

  it('convocation, réponse, horaire changé, rappel, résultats et place finale', async () => {
    const t = await create('Notif matchs', '2027-03-27', 4)
    const ev = `/tournaments/${t.id}/events/${t.eventId}`
    for (let i = 0; i < 4; i++)
      await call(`${ev}/registrations`, 'POST', {
        status: 'CONFIRMED',
        players: [
          player(10 + i * 2, `notif-${'abcd'[i]}@example.test`),
          player(11 + i * 2, i === 0 ? 'sans-compte@example.test' : undefined),
        ],
      })
    await call(`${ev}/registrations/seeding`, 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    await call(`${ev}/draw`, 'POST', { format: 'TMC', confirm: true })
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'REGISTRATION_CLOSED' } })
    const { court } = t
    const view = async () => (await call(`/tournaments/${t.id}/schedule`)).body as ScheduleView
    const semis = (await view()).matches.filter((m) => !m.after.length)
    const plan = (at: string) =>
      call(`/tournaments/${t.id}/schedule`, 'PUT', {
        slots: semis.map((m) => ({
          matchId: m.id,
          courtId: court.id,
          scheduledAt: at,
          locked: false,
        })),
      })
    const teamOf = async (user: string) =>
      (
        await prisma.teamMember.findFirstOrThrow({
          where: {
            player: { email: `${user}@example.test`, licence: { startsWith: '79' } },
            team: { registrations: { some: { eventId: t.eventId } } },
          },
        })
      ).teamId
    const a = await teamOf('notif-a')
    await plan('2027-03-27T08:00:00.000Z')
    // Planning retouché avant toute convocation : personne n'est dérangé
    await plan('2027-03-27T08:15:00.000Z')
    expect((await flush()).push).toEqual({})

    const convoked = await call(`/tournaments/${t.id}/convocations`, 'POST', {
      teamIds: semis.flatMap((m) => [m.teamAId, m.teamBId]),
      channel: 'EMAIL',
    })
    let sent = await flush()
    const note = sent.push['notif-a']
    expect(note?.title).toBe(`Convocation samedi 27 mars 09h15, ${court.name}`)
    expect(sent.mails).toContain('sans-compte@example.test')
    expect(convoked.body.sent.find((x: AnyBody) => x.teamId === a).emails).toBe(2)

    // « Je confirme » depuis la notification
    const respond = (n: PushNote | undefined, response = 'CONFIRMED') =>
      call(
        `/public/convocations/${n?.respond?.id}/response`,
        'POST',
        { response, at: n?.respond?.at },
        '',
      )
    expect((await respond(note)).body.response).toBe('CONFIRMED')
    const status = async (teamId: string) =>
      (await call(`/tournaments/${t.id}/convocations`)).body.teams.find(
        (x: AnyBody) => x.teamId === teamId,
      ).status
    expect(await status(a)).toBe('CONFIRMED')

    // Horaire changé : à reconfirmer ; l'ancienne notification ne vaut plus
    await plan('2027-03-27T09:00:00.000Z')
    sent = await flush()
    const moved = sent.push['notif-a']
    expect(moved).toMatchObject({ title: 'Horaire modifié' })
    expect(moved?.body).toContain('À reconfirmer : samedi 27 mars 10h00')
    expect(sent.mails).toEqual([])
    expect(await status(a)).toBe('STALE')
    expect((await respond(note)).body.code).toBe('SCHEDULE_CHANGED')
    expect((await respond(moved)).body).toMatchObject({
      response: 'CONFIRMED',
      next: { changed: false },
    })
    expect(await status(a)).toBe('CONFIRMED')

    // La veille : seules les paires sans réponse sont relancées, une seule fois
    await prisma.tournament.update({
      where: { id: t.id },
      data: { startsOn: new Date('2027-03-26') },
    })
    const reminders = app.get(ConvocationsService)
    await reminders.remindTomorrow(new Date('2027-03-26T17:00:00Z'))
    sent = await flush()
    expect(Object.keys(sent.push).sort()).toEqual(['notif-b', 'notif-c', 'notif-d'])
    await reminders.remindTomorrow(new Date('2027-03-26T17:00:00Z'))
    expect((await flush()).push).toEqual({})

    // Score validé : les deux paires, chacune son score et sa suite
    const score = async (matchId: string, sets: { a: number; b: number }[]) => {
      const { version } = await prisma.match.findUniqueOrThrow({ where: { id: matchId } })
      const r = await call(`/tournaments/${t.id}/matches/${matchId}/score`, 'PUT', {
        score: sets,
        version,
        operationId: `notif-${matchId}-${version}`,
      })
      expect(r.status).toBe(200)
      return flush()
    }
    const mine = semis.find((m) => m.teamAId === a || m.teamBId === a)
    const other = semis.find((m) => m !== mine)
    const asA = mine?.teamAId === a
    const nine = (won: boolean) => (won ? { a: 9, b: 4 } : { a: 4, b: 9 })
    sent = await score(String(mine?.id), [nine(asA)])
    expect(Object.keys(sent.push)).toHaveLength(2)
    expect(sent.push['notif-a']?.title).toBe('Victoire 9-4')
    expect(sent.push['notif-a']?.body).toContain('Prochain match : ')
    const loser = Object.entries<PushNote | undefined>(sent.push).find(
      ([u]) => u !== 'notif-a',
    )?.[1]
    expect(loser?.title).toBe('Défaite 4-9')
    // TMC : la paire battue joue un match de classement
    expect(loser?.body).toContain('Prochain match : ')
    // Score corrigé
    sent = await score(String(mine?.id), [asA ? { a: 9, b: 5 } : { a: 5, b: 9 }])
    expect(sent.push['notif-a']?.title).toBe('Score corrigé : Victoire 9-5')

    await score(String(other?.id), [nine(true)])
    let open = (await view()).matches.filter((m) => m.status !== 'FINISHED')
    for (const m of open) {
      sent = await score(m.id, [nine(true)])
      open = open.filter((x) => x !== m)
      const finals = (await log(t.id)).filter((x) => x.kind === 'FINAL')
      expect(finals).toHaveLength(open.length ? 0 : 4)
    }
    expect(sent.push['notif-a']?.title).toMatch(/^Classement final : /)
    expect(sent.push['notif-a']?.url).toContain(`/podium/${t.code}?event=${t.eventId}`)

    // Tournoi terminé : une correction ne dérange plus personne, et la place finale n'est pas renvoyée
    await prisma.tournament.update({ where: { id: t.id }, data: { status: 'FINISHED' } })
    sent = await score(String(mine?.id), [nine(asA)])
    expect(sent.push).toEqual({})
  })

  it('abonnement révoqué : effacé au premier refus', async () => {
    await call(
      '/me/push',
      'POST',
      { ...device('x'), token: `${device('x').token}-gone` },
      'notif-d',
    )
    const mine = () => call('/me/notifications', 'GET', undefined, 'notif-d')
    expect((await mine()).body.devices).toBe(2)
    await notifications.notify({
      tournamentId: String(tournaments[0]),
      type: 'SPOT',
      kind: 'SPOT_OPEN',
      users: [{ userId: 'notif-d', locale: 'fr' }],
      text: () => ({ title: 'Test', body: 'Test' }),
    })
    expect((await mine()).body.devices).toBe(1)
  })
})

import type { INestApplication } from '@nestjs/common'
import { Test, type TestingModule } from '@nestjs/testing'
import type { MessagesView, PublicLive } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { MailContent } from '../mail/mail.service'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'
const CLUB = 'club-messages-e2e'

describe.skipIf(!hasDatabase)('Message du JA aux joueurs (base du seed)', () => {
  const prisma = testPrisma()
  let moduleRef: TestingModule
  let app: INestApplication
  let base = ''
  let id = ''
  let code = ''
  let events: { id: string }[] = []
  const mails: MailContent[] = []
  const pushed: { to: string; title: string }[] = []

  const call = (path: string, method = 'GET', body?: unknown, user = 'jap-demo') =>
    fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
  const view = async () =>
    (await (await call(`/tournaments/${id}/messages`)).json()) as MessagesView
  const send = (body: object) =>
    call(`/tournaments/${id}/messages`, 'POST', {
      kind: 'RAIN',
      audience: 'ALL',
      clientRef: `ref-${Math.random()}`,
      ...body,
    })
  const banners = async () =>
    ((await (await call(`/public/tournaments/${code}/live`)).json()) as PublicLive).messages ?? []
  /** Attend la fin de la tâche de fond du dernier message. */
  const sent = async () => {
    for (let i = 0; i < 100; i++) {
      const [last] = (await view()).messages
      if (last?.sentAt) return last
      await new Promise((r) => setTimeout(r, 100))
    }
    throw new Error('Envoi jamais terminé')
  }
  const pair = (event: number, n: number, players: { email?: string; phone?: string }[]) =>
    call(`/tournaments/${id}/events/${events[event]?.id}/registrations`, 'POST', {
      status: 'CONFIRMED',
      players: players.map((p, k) => ({
        licence: String(6_170_000 + n * 2 + k),
        firstName: 'Test',
        lastName: `Msg${n}${k}`,
        sex: 'M',
        ranking: 100 + n * 10 + k,
        email: null,
        phone: null,
        ...p,
      })),
    })

  beforeAll(async () => {
    delete process.env.SMS_TOKEN
    const { AppModule } = await import('../app.module.js')
    moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    const { MailService } = await import('../mail/mail.service.js')
    moduleRef.get(MailService).send = async (m) => {
      if (m.to.startsWith('refus')) throw new Error('adresse refusée')
      mails.push(m)
    }
    const { PushService } = await import('../push/push.service.js')
    moduleRef.get(PushService).transport = async (messages) => {
      pushed.push(...messages)
      return messages.map(() => ({ status: 'ok' }))
    }
    // File partagée avec les autres fichiers de test, dont l'API prendrait la tâche sans ces envois simulés
    const { JobsService } = await import('../jobs/jobs.service.js')
    const { MessagesService } = await import('./messages.service.js')
    moduleRef.get(JobsService).send = async (_name, data) => {
      await moduleRef.get(MessagesService).deliver((data as { messageId: string }).messageId)
      return null
    }
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Club messages',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        smsCredits: 1,
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const t = (await (
      await call(`/clubs/${CLUB}/tournaments`, 'POST', {
        name: 'Open messages',
        startsOn: '2027-02-06',
        endsOn: '2027-02-07',
        courtIds: [],
        events: [
          { category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 },
          { category: 'P250', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 },
        ],
      })
    ).json()) as { id: string; code: string; events: { id: string }[] }
    ;({ id, code, events } = t)
    await pair(0, 0, [
      { email: 'a@example.test', phone: '0600000001' },
      { email: 'b@example.test' },
    ])
    await pair(0, 1, [{ email: 'refus@example.test' }, { phone: '0600000002' }])
    // Même joueur dans les deux épreuves (même e-mail, même mobile) : prévenu une seule fois
    await pair(1, 2, [
      { email: 'A@example.test', phone: '06 00 00 00 01' },
      { phone: '0123456789' },
    ])
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { clubId: CLUB } } } },
    })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.user.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('compte les destinataires et le coût avant l’envoi', async () => {
    const v = await view()
    expect(v).toMatchObject({ published: false, credits: 1, messages: [] })
    expect(v.audiences[0]).toMatchObject({ audience: 'ALL', pairs: 3, emails: 3, sms: 2 })
    expect(v.audiences.filter((a) => a.audience === 'EVENT').map((a) => a.pairs)).toEqual([2, 1])
    // Brouillon : pas de page publique, donc pas de bandeau
    expect((await send({ channels: ['BANNER'] })).status).toBe(409)
    // Arbitres du tournoi seulement
    expect((await call(`/tournaments/${id}/messages`, 'GET', undefined, 'inconnu')).status).toBe(
      401,
    )
  })

  it('envoie par tous les moyens, dans la langue de chacun, et affiche le bandeau', async () => {
    await prisma.tournament.update({ where: { id }, data: { status: 'IN_PROGRESS' } })
    const regs = await prisma.registration.findMany({
      where: { eventId: events[0]?.id },
      orderBy: { createdAt: 'asc' },
    })
    await prisma.registration.updateMany({
      where: { eventId: events[0]?.id },
      data: { locale: 'en' },
    })
    await prisma.pushToken.create({
      data: {
        token: `ExponentPushToken[${id}]`,
        teamId: regs[0]?.teamId,
        platform: 'ios',
        locale: 'es',
      },
    })
    // Deuxième joueur connecté : son appareil est lié à son compte, pas à la paire
    await prisma.user.create({
      data: {
        id: CLUB,
        email: 'B@example.test',
        pushTokens: { create: { token: `ExponentPushToken[${CLUB}]`, platform: 'android' } },
      },
    })
    expect(await banners()).toEqual([])
    const clientRef = `ref-${id}`
    const body = {
      kind: 'DELAY',
      minutes: 30,
      audience: 'EVENT',
      eventId: events[0]?.id,
      channels: ['EMAIL', 'SMS', 'PUSH', 'BANNER'],
      clientRef,
    }
    expect((await send(body)).status).toBe(201)
    expect(await banners()).toMatchObject([
      { kind: 'DELAY', minutes: 30, audience: 'EVENT', eventLabel: 'P100 Messieurs' },
    ])
    const last = await sent()
    // 1 crédit pour 2 SMS : le second ne part pas et le JA le voit ; l'adresse refusée est comptée
    expect(last).toMatchObject({
      pairs: 2,
      emails: 2,
      sms: 1,
      pushes: 2,
      failures: 1,
      smsIssue: 'NO_CREDITS',
      bannerOn: true,
    })
    expect(mails.map((m) => m.to).sort()).toEqual(['a@example.test', 'b@example.test'])
    expect(mails[0]?.subject).toBe('Delay · Open messages')
    expect(mails[0]?.text).toContain(`/t/${code}`)
    expect(pushed.map((p) => p.title).sort()).toEqual([
      'Retard · Open messages',
      'Retraso · Open messages',
    ])

    // Même envoi demandé deux fois, ou tâche rejouée : rien de plus
    await send(body)
    const { MessagesService } = await import('./messages.service.js')
    await moduleRef.get(MessagesService).deliver(last.id)
    expect((await view()).messages).toHaveLength(1)
    expect(mails).toHaveLength(2)

    const log = await prisma.tournamentLog.findFirstOrThrow({
      where: { tournamentId: id, action: 'message.sent' },
    })
    expect(log.details).toMatchObject({ kind: 'DELAY', minutes: 30, pairs: 2 })

    const removed = await call(`/tournaments/${id}/messages/${last.id}/banner`, 'DELETE')
    expect(removed.status).toBe(200)
    expect(await banners()).toEqual([])
  })

  it('vise les paires pas pointées, un créneau, et refuse un envoi vide ou un SMS trop long', async () => {
    mails.length = 0
    const [p250] = await prisma.registration.findMany({ where: { eventId: events[1]?.id } })
    await prisma.registration.updateMany({
      where: { event: { tournamentId: id } },
      data: { checkedInAt: new Date() },
    })
    expect((await send({ audience: 'ABSENT', channels: ['EMAIL'] })).status).toBe(409)
    await prisma.registration.update({ where: { id: p250?.id }, data: { checkedInAt: null } })
    await send({ audience: 'ABSENT', channels: ['EMAIL'] })
    expect(await sent()).toMatchObject({ pairs: 1, emails: 1 })
    expect(mails.map((m) => [m.to, m.subject])).toEqual([
      ['a@example.test', 'Pluie · Open messages'],
    ])

    const slotAt = '2027-02-06T09:00:00.000Z'
    await prisma.stage.create({
      data: {
        eventId: events[1]?.id ?? '',
        type: 'BRACKET',
        name: 'Tableau',
        position: 1,
        matches: { create: { round: 1, order: 1, teamAId: p250?.teamId, scheduledAt: slotAt } },
      },
    })
    expect((await view()).audiences.at(-1)).toMatchObject({ audience: 'SLOT', slotAt, pairs: 1 })
    await send({ audience: 'SLOT', slotAt, channels: ['EMAIL'] })
    expect(await sent()).toMatchObject({ audience: 'SLOT', slotAt, pairs: 1 })

    const long = { kind: 'FREE', text: 'a'.repeat(200) }
    expect((await send({ ...long, channels: ['SMS'] })).status).toBe(400)
    expect((await send({ ...long, channels: ['BANNER'], bannerFor: 'TOURNAMENT' })).status).toBe(
      201,
    )
    const m = await prisma.tournamentMessage.findFirstOrThrow({
      where: { tournamentId: id },
      orderBy: { createdAt: 'desc' },
    })
    expect(m.bannerUntil?.toISOString()).toBe('2027-02-08T00:00:00.000Z')
    expect(m.sentAt).not.toBeNull()
  })
})

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { MailContent } from '../mail/mail.service'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

describe.skipIf(!hasDatabase)('Clubs, pistes, invitations (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let clubId = ''
  const sent: MailContent[] = []
  const prisma = testPrisma()

  const call = (path: string, user: string, method = 'GET', body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
  const tokenOf = (mail: MailContent) => /token=([\w-]+)/.exec(mail.text)?.[1] ?? ''

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const { MailService } = await import('../mail/mail.service.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    vi.spyOn(moduleRef.get(MailService), 'send').mockImplementation(async (m) => {
      sent.push(m)
    })
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
  })

  afterAll(async () => {
    if (clubId) await prisma.club.delete({ where: { id: clubId } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('pas de club sans accepter le contrat ; le créateur devient admin et JAP', async () => {
    const refused = await call('/clubs', 'autre-demo', 'POST', { name: 'Padel Test' })
    expect(refused.status).toBe(400)
    const res = await call('/clubs', 'autre-demo', 'POST', {
      name: 'Padel Test',
      city: 'Mérignac',
      dpaAccepted: true,
    })
    expect(res.status).toBe(201)
    const club = (await res.json()) as { id: string; roles: string[] }
    clubId = club.id
    expect(club.roles).toEqual(['ADMIN', 'JAP'])
    const row = await prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    expect(row.dpaAcceptedAt).toBeInstanceOf(Date)
    expect(row.dpaAcceptedById).toBe('autre-demo')
  })

  it('l’adjoint voit les pistes mais ne peut ni les modifier ni inviter', async () => {
    expect((await call('/clubs/club-demo/courts', 'adjoint-demo')).status).toBe(200)
    expect(
      (await call('/clubs/club-demo/courts', 'adjoint-demo', 'POST', { name: 'P9' })).status,
    ).toBe(403)
    expect(
      (
        await call('/clubs/club-demo/invitations', 'adjoint-demo', 'POST', {
          email: 'x@padelja.dev',
          role: 'ASSISTANT',
        })
      ).status,
    ).toBe(403)
  })

  it('l’admin ajoute une piste et invite un JAP, qui voit ensuite le club et ses pistes', async () => {
    const court = await call(`/clubs/${clubId}/courts`, 'autre-demo', 'POST', {
      name: 'Piste 1',
      lighting: true,
    })
    expect(court.status).toBe(201)
    expect(await court.json()).toMatchObject({ name: 'Piste 1', position: 0, lighting: true })
    expect((await call(`/clubs/${clubId}/courts`, 'jap-demo')).status).toBe(403)

    const inv = await call(`/clubs/${clubId}/invitations`, 'autre-demo', 'POST', {
      email: 'JAP@padelja.dev',
      role: 'JAP',
    })
    expect(inv.status).toBe(201)
    const mail = sent.at(-1) as MailContent
    expect(mail.to).toBe('jap@padelja.dev')

    // Mauvais compte : refus, l'invitation reste valable
    const wrong = await call('/invitations/accept', 'adjoint-demo', 'POST', {
      token: tokenOf(mail),
    })
    expect(wrong.status).toBe(403)

    const ok = await call('/invitations/accept', 'jap-demo', 'POST', { token: tokenOf(mail) })
    expect(ok.status).toBe(201)
    const mine = (await (await call('/clubs', 'jap-demo')).json()) as { id: string }[]
    expect(mine.map((c) => c.id)).toEqual(expect.arrayContaining(['club-demo', clubId]))
    const courts = await (await call(`/clubs/${clubId}/courts`, 'jap-demo')).json()
    expect(courts).toHaveLength(1)

    // Une seule fois
    const again = await call('/invitations/accept', 'jap-demo', 'POST', { token: tokenOf(mail) })
    expect(again.status).toBe(404)
  })

  it('fermer une piste : date et motif, impact, outils, puis réouverture (à la main ou la nuit)', async () => {
    const [court] = (await (await call(`/clubs/${clubId}/courts`, 'autre-demo')).json()) as {
      id: string
    }[]
    const path = `/clubs/${clubId}/courts/${court?.id}`
    // Aucun tournoi dans ce club : rien à replanifier
    const impact = await call(`${path}/impact?until=2099-12-31`, 'autre-demo')
    expect(impact.status).toBe(200)
    expect(await impact.json()).toEqual({ tournaments: [] })
    expect((await call(`${path}/impact`, 'adjoint-demo')).status).toBe(403)

    const closed = await call(path, 'autre-demo', 'PATCH', {
      active: false,
      closedUntil: '2020-01-01',
      closedReason: '  Éclairage en panne ',
    })
    expect(await closed.json()).toMatchObject({
      active: false,
      closedUntil: '2020-01-01',
      closedReason: 'Éclairage en panne',
    })
    // La date est passée : le passage de la nuit la rouvre et efface la fermeture
    const { ClubsService } = await import('./clubs.service.js')
    expect(await app.get(ClubsService).reopenDue()).toBeGreaterThanOrEqual(1)
    const reopened = await prisma.court.findUniqueOrThrow({ where: { id: court?.id } })
    expect(reopened).toMatchObject({ active: true, closedUntil: null, closedReason: null })

    // Sans date : jusqu'à nouvel ordre, pas rouverte la nuit ; rouvrir à la main efface le motif
    await call(path, 'autre-demo', 'PATCH', { active: false, closedReason: 'Travaux' })
    await app.get(ClubsService).reopenDue()
    expect((await prisma.court.findUniqueOrThrow({ where: { id: court?.id } })).active).toBe(false)
    const open = await call(path, 'autre-demo', 'PATCH', { active: true })
    expect(await open.json()).toMatchObject({ active: true, closedUntil: null, closedReason: null })

    const tools = await call(`/clubs/${clubId}/tools`, 'autre-demo')
    expect(await tools.json()).toMatchObject({
      leagues: { running: 0, total: 0 },
      circuits: 0,
      animations: { total: 0, lastOn: null },
      tv: { pro: false, channels: 0 },
      sites: 1,
    })
  })

  it('un JAP n’invite que des adjoints ; une invitation révoquée ne marche plus', async () => {
    expect(
      (
        await call(`/clubs/${clubId}/invitations`, 'jap-demo', 'POST', {
          email: 'a@padelja.dev',
          role: 'JAP',
        })
      ).status,
    ).toBe(403)
    const inv = await call(`/clubs/${clubId}/invitations`, 'jap-demo', 'POST', {
      email: 'adjoint@padelja.dev',
      role: 'ASSISTANT',
    })
    expect(inv.status).toBe(201)
    const { id } = (await inv.json()) as { id: string }
    const token = tokenOf(sent.at(-1) as MailContent)
    expect((await call(`/clubs/${clubId}/invitations/${id}`, 'jap-demo', 'DELETE')).status).toBe(
      204,
    )
    expect((await call('/invitations/accept', 'adjoint-demo', 'POST', { token })).status).toBe(404)
  })

  it('le dernier admin ne peut pas être retiré', async () => {
    const res = await call(`/clubs/${clubId}/members/autre-demo/ADMIN`, 'autre-demo', 'DELETE')
    expect(res.status).toBe(400)
  })
  it('équipe : chacun gère selon son rôle, l’API refuse le reste', async () => {
    const roles = (body: unknown) => body as { userId: string; role: string }[]
    // Le JAP ne se donne pas de rôle et ne touche pas à l'admin
    const selfPromo = await call(`/clubs/${clubId}/members/jap-demo`, 'jap-demo', 'PUT', {
      roles: ['JAP', 'ADMIN'],
    })
    expect(selfPromo.status).toBe(403)
    expect((await call(`/clubs/${clubId}/members/autre-demo`, 'jap-demo', 'DELETE')).status).toBe(
      403,
    )
    // L'admin ajoute un rôle à un membre
    const granted = await call(`/clubs/${clubId}/members/jap-demo`, 'autre-demo', 'PUT', {
      roles: ['JAP', 'ASSISTANT'],
    })
    expect(granted.status).toBe(200)
    const team = roles(await granted.json()).filter((m) => m.userId === 'jap-demo')
    expect(team.map((m) => m.role).sort()).toEqual(['ASSISTANT', 'JAP'])
    // Le dernier admin ne lâche pas son rôle d'admin
    const drop = await call(`/clubs/${clubId}/members/autre-demo`, 'autre-demo', 'PUT', {
      roles: ['JAP'],
    })
    expect(drop.status).toBe(400)
    // Un membre peut quitter le club
    const left = await call(`/clubs/${clubId}/members/jap-demo`, 'jap-demo', 'DELETE')
    expect(left.status).toBe(200)
    expect(roles(await left.json()).some((m) => m.userId === 'jap-demo')).toBe(false)
  })
})

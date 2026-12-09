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
})

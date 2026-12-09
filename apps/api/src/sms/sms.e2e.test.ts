import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { SmsService } from './sms.service'

const CLUB = 'club-sms-e2e'

/** SMS (PJA-60) sans fournisseur (mode dev) : crédits, arrêt à zéro avec alerte, accusés signés. */
describe.skipIf(!hasDatabase)('SMS (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let sms: SmsService

  beforeAll(async () => {
    process.env.SMS_WEBHOOK_SIGNATURE = 'secret-e2e'
    delete process.env.SMS_TOKEN
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    sms = app.get(SmsService)
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Club SMS e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        smsCredits: 2,
        memberships: { create: { userId: 'jap-demo', role: 'ADMIN' } },
      },
    })
  })

  afterAll(async () => {
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('décompte les crédits, s’arrête à zéro, alerte le club et lit les accusés', async () => {
    const r = await sms.send(CLUB, null, [
      { to: '06 12 34 56 78', text: 'Un' },
      { to: '01 23 45 67 89', text: 'Fixe : ignoré, rien décompté' },
      { to: '0712345678', text: 'Deux' },
      { to: '0612345679', text: 'Trois : plus de crédit' },
    ])
    expect(r).toEqual({ sent: 2, reason: 'NO_CREDITS' })
    const club = await prisma.club.findUniqueOrThrow({ where: { id: CLUB } })
    expect(club.smsCredits).toBe(0)
    expect(club.smsAlertAt).not.toBeNull()
    const [first] = await prisma.smsMessage.findMany({
      where: { clubId: CLUB },
      orderBy: { createdAt: 'asc' },
    })
    expect(first).toMatchObject({ to: '33612345678', status: 'SENT' })

    const receipt = (signature: string) =>
      fetch(`${base}/sms/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-smsfactor-signature': signature },
        body: JSON.stringify({ message_id: first?.id, status: 3, destination: '33612345678' }),
      })
    expect((await receipt('faux')).status).toBe(401)
    expect((await receipt('secret-e2e')).status).toBe(200)
    expect(
      (await prisma.smsMessage.findUniqueOrThrow({ where: { id: String(first?.id) } })).status,
    ).toBe('DELIVERED')
  })
})

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadEnv } from '../config/env'
import { hasDatabase, testPrisma } from '../test/db'
import { createAuth } from './better-auth'

describe.skipIf(!hasDatabase)('authentification : lien magique et sessions (base réelle)', () => {
  const prisma = testPrisma()
  const sent: string[] = []
  const auth = createAuth(
    prisma,
    { ...loadEnv(), BETTER_AUTH_SECRET: 'secret-de-test-secret-de-test-123456' },
    async (mail) => {
      sent.push(mail.text)
    },
  )
  const email = `jap-${Date.now()}@test.padelja.dev`

  async function requestLink() {
    await auth.api.signInMagicLink({ body: { email, callbackURL: '/' }, headers: new Headers() })
    const url = sent.at(-1)?.match(/https?:\/\/\S+/)?.[0]
    if (!url) throw new Error('lien absent')
    return new URL(url).searchParams.get('token') as string
  }

  const verify = (token: string) =>
    auth.api.magicLinkVerify({ query: { token }, headers: new Headers(), asResponse: true })

  const sessionCookie = (response: Response) => response.headers.get('set-cookie') ?? ''

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email } })
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } })
    await prisma.$disconnect()
  })

  it('le lien ouvre une session de plus de 7 jours, puis il est refusé une seconde fois', async () => {
    const token = await requestLink()
    const first = await verify(token)
    expect(sessionCookie(first)).toContain('session_token')
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: sessionCookie(first) }),
    })
    expect(session?.user.email).toBe(email)
    const days = (session!.session.expiresAt.getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(7)

    const second = await verify(token)
    expect(sessionCookie(second)).not.toContain('session_token')
  })

  it('un lien de plus de 15 minutes est refusé', async () => {
    const token = await requestLink()
    await prisma.verification.updateMany({
      where: { value: { contains: email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    expect(sessionCookie(await verify(token))).not.toContain('session_token')
  })

  it('une session révoquée ne connecte plus', async () => {
    const cookie = sessionCookie(await verify(await requestLink()))
    const headers = new Headers({ cookie })
    const session = await auth.api.getSession({ headers })
    await auth.api.revokeSession({ body: { token: session!.session.token }, headers })
    expect(await auth.api.getSession({ headers })).toBeNull()
  })
})

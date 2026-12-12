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

  /** Demande un lien : un seul e-mail part, avec le lien et le code à 6 chiffres. */
  async function requestCode() {
    const before = sent.length
    await requestLink()
    expect(sent.length).toBe(before + 1)
    const code = sent.at(-1)?.match(/code[^:\n]*: (\d{6})/)?.[1]
    if (!code) throw new Error('code absent')
    return code
  }

  const signInWithCode = (otp: string) =>
    auth.api.signInEmailOTP({ body: { email, otp }, headers: new Headers(), asResponse: true })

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

  it("le code de l'e-mail ouvre une session, puis il est refusé une seconde fois", async () => {
    const code = await requestCode()
    const first = await signInWithCode(code)
    expect(sessionCookie(first)).toContain('session_token')
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: sessionCookie(first) }),
    })
    expect(session?.user.email).toBe(email)

    const second = await signInWithCode(code)
    expect(second.status).toBe(400)
    expect(sessionCookie(second)).not.toContain('session_token')
  })

  it('le lien du même e-mail marche toujours quand le code existe', async () => {
    await requestCode()
    const url = sent.at(-1)?.match(/https?:\/\/\S+/)?.[0] as string
    const response = await verify(new URL(url).searchParams.get('token') as string)
    expect(sessionCookie(response)).toContain('session_token')
  })

  it('après 3 codes faux, même le bon code est refusé', async () => {
    const code = await requestCode()
    const wrong = code === '000000' ? '111111' : '000000'
    for (let i = 0; i < 3; i++)
      expect((await signInWithCode(wrong)).status).toBeGreaterThanOrEqual(400)
    expect(sessionCookie(await signInWithCode(code))).not.toContain('session_token')
  })

  it('un code de plus de 15 minutes est refusé', async () => {
    const code = await requestCode()
    await prisma.verification.updateMany({
      where: { identifier: `sign-in-otp-${email}` },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    expect(sessionCookie(await signInWithCode(code))).not.toContain('session_token')
  })

  describe('compte démo : code fixe, sans e-mail', () => {
    const demoEmail = `demo-${Date.now()}@test.padelja.dev`
    const demoMails: string[] = []
    const demoAuth = createAuth(
      prisma,
      {
        ...loadEnv(),
        BETTER_AUTH_SECRET: 'secret-de-test-secret-de-test-123456',
        DEMO_EMAIL: demoEmail,
        DEMO_CODE: '424242',
      },
      async (mail) => {
        demoMails.push(mail.to)
      },
    )
    const request = (to: string) =>
      demoAuth.api.signInMagicLink({
        body: { email: to, callbackURL: '/' },
        headers: new Headers(),
      })
    const signIn = (to: string, otp: string) =>
      demoAuth.api.signInEmailOTP({
        body: { email: to, otp },
        headers: new Headers(),
        asResponse: true,
      })

    afterAll(() => prisma.user.deleteMany({ where: { email: demoEmail } }))

    it('le code fixe connecte l’adresse démo, à chaque nouvelle demande', async () => {
      for (let i = 0; i < 2; i++) {
        await request(demoEmail.toUpperCase())
        expect(sessionCookie(await signIn(demoEmail, '424242'))).toContain('session_token')
      }
      expect(demoMails).not.toContain(demoEmail)
    })

    it('le code fixe ne vaut pas pour une autre adresse', async () => {
      await request(email)
      expect(demoMails).toContain(email)
      expect(sessionCookie(await signIn(email, '424242'))).not.toContain('session_token')
    })
  })
})

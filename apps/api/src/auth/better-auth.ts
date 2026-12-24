import { expo } from '@better-auth/expo'
import { pickLocale } from '@padelja/shared'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { emailOTP, magicLink } from 'better-auth/plugins'
import type { Env } from '../config/env'
import type { PrismaClient } from '../generated/prisma/client'
import type { MailContent } from '../mail/mail.service'
import { MAGIC_LINK_EXPIRES_SEC, magicLinkMail, signInCodeMail } from './auth.mails'

const DAY = 24 * 60 * 60

/** Langue de l'interface qui demande la connexion, envoyée par l'app dans Accept-Language. */
const localeOf = (ctx?: { headers?: Headers; request?: Request }) =>
  pickLocale((ctx?.headers ?? ctx?.request?.headers)?.get('accept-language'))

/** Fournisseur actif seulement si ses deux variables sont renseignées (le dev tourne sans Google ni Apple). */
function provider(clientId?: string, clientSecret?: string) {
  return clientId && clientSecret ? { clientId, clientSecret } : undefined
}

/**
 * Better Auth (PJA-13) : lien magique, Google, Apple ; sessions stockées dans Postgres.
 * L'e-mail du lien magique porte aussi un code à 6 chiffres (plugin emailOTP) : sur téléphone, le lien
 * s'ouvre parfois dans un autre navigateur que celui de la demande ; le code se tape sur /connexion.
 * Session de 30 jours prolongée à chaque usage (au plus une fois par jour) : le JAP ne se reconnecte pas le jour J.
 * Sur téléphone, le cookie de session vit dans le stockage sécurisé (plugin expo) ; sur le web, cookie du navigateur.
 */
export function createAuth(
  prisma: PrismaClient,
  env: Env,
  sendMail: (mail: MailContent) => Promise<unknown>,
) {
  // Compte démo : code fixe, pas d'e-mail (l'adresse n'a pas de boîte) ; inactif sans les deux variables
  const demoCode = env.DEMO_EMAIL && env.DEMO_CODE ? env.DEMO_CODE : undefined
  const isDemo = (email: string) => Boolean(demoCode) && email.toLowerCase() === env.DEMO_EMAIL

  // Le code est créé par le plugin emailOTP (stocké haché, 3 essais) : l'instance n'existe qu'après betterAuth()
  let createSignInCode: (email: string) => Promise<string> = async () => {
    throw new Error('auth non initialisée')
  }

  const auth = betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    socialProviders: {
      google: provider(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
      apple: provider(env.APPLE_CLIENT_ID, env.APPLE_CLIENT_SECRET),
    },
    // L'app web, le schéma de l'app native (retour du lien magique, de Google et d'Apple), `exp://` en dev, le POST d'Apple
    trustedOrigins: [
      ...env.CORS_ORIGINS,
      env.APP_URL,
      'padelja://',
      ...(env.NODE_ENV === 'production' ? [] : ['exp://']),
      'https://appleid.apple.com',
    ],
    user: {
      additionalFields: {
        licence: { type: 'string', required: false, input: false },
        japLevel: { type: 'string', required: false, input: false },
      },
    },
    plugins: [
      // Jeton à usage unique (consommé atomiquement à la vérification), valable 15 minutes, et code à 6 chiffres
      magicLink({
        expiresIn: MAGIC_LINK_EXPIRES_SEC,
        sendMagicLink: async ({ email, url }, ctx) => {
          const code = await createSignInCode(email)
          if (!isDemo(email)) await sendMail(magicLinkMail(email, url, code, localeOf(ctx)))
        },
      }),
      // Même durée que le lien ; « Renvoyer un code » passe par sendVerificationOTP (e-mail avec le code seul)
      emailOTP({
        otpLength: 6,
        expiresIn: MAGIC_LINK_EXPIRES_SEC,
        storeOTP: 'hashed',
        allowedAttempts: 3,
        // Vide : code aléatoire du plugin
        generateOTP: ({ email, type }) =>
          type === 'sign-in' && isDemo(email) ? demoCode : undefined,
        sendVerificationOTP: async ({ email, otp, type }, ctx) => {
          if (type === 'sign-in' && !isDemo(email))
            await sendMail(signInCodeMail(email, otp, localeOf(ctx)))
        },
      }),
      expo(),
    ],
  })

  createSignInCode = (email) =>
    auth.api.createVerificationOTP({ body: { email: email.toLowerCase(), type: 'sign-in' } })

  return auth
}

export type Auth = ReturnType<typeof createAuth>

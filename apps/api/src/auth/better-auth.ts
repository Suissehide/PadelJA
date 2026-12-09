import { expo } from '@better-auth/expo'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { magicLink } from 'better-auth/plugins'
import type { Env } from '../config/env'
import type { PrismaClient } from '../generated/prisma/client'
import type { MailContent } from '../mail/mail.service'
import { MAGIC_LINK_EXPIRES_SEC, magicLinkMail } from './auth.mails'

const DAY = 24 * 60 * 60

/** Fournisseur actif seulement si ses deux variables sont renseignées (le dev tourne sans Google ni Apple). */
function provider(clientId?: string, clientSecret?: string) {
  return clientId && clientSecret ? { clientId, clientSecret } : undefined
}

/**
 * Better Auth (PJA-13) : lien magique, Google, Apple ; sessions stockées dans Postgres.
 * Session de 30 jours prolongée à chaque usage (au plus une fois par jour) : le JAP ne se reconnecte pas le jour J.
 * Sur téléphone, le cookie de session vit dans le stockage sécurisé (plugin expo) ; sur le web, cookie du navigateur.
 */
export function createAuth(
  prisma: PrismaClient,
  env: Env,
  sendMail: (mail: MailContent) => Promise<unknown>,
) {
  return betterAuth({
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
      // Jeton à usage unique (consommé atomiquement à la vérification), valable 15 minutes
      magicLink({
        expiresIn: MAGIC_LINK_EXPIRES_SEC,
        sendMagicLink: async ({ email, url }) => {
          await sendMail(magicLinkMail(email, url))
        },
      }),
      expo(),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>

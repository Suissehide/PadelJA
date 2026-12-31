import { config } from 'dotenv'

// Lit apps/api/.env s'il existe, sinon le .env à la racine du monorepo
config({ path: ['.env', '../../.env'], quiet: true })

import { z } from 'zod'

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().default(3000),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:8081')
      .transform((value) => value.split(',').map((origin) => origin.trim())),
    /** Dev uniquement : l'en-tête `x-dev-user-id` vaut connexion (comptes du seed). Refusé en production. */
    DEV_AUTH_HEADER: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    /** URL publique de l'API : base des liens magiques et des retours Google / Apple. */
    BETTER_AUTH_URL: z.url().default('http://localhost:3000'),
    /** Clé de signature des sessions (32 caractères min.), obligatoire en production. */
    BETTER_AUTH_SECRET: z.string().min(32).optional(),
    /** Adresse de l'app web : redirection après un lien magique ouvert sur ordinateur. */
    APP_URL: z.url().default('http://localhost:8081'),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    APPLE_CLIENT_ID: z.string().optional(),
    APPLE_CLIENT_SECRET: z.string().optional(),
    /** SMTP : Mailpit en dev (par défaut), Resend en production (smtps://resend:<clé>@smtp.resend.com:465). */
    SMTP_URL: z.url().optional(),
    MAIL_FROM: z.string().default('Padel JA <noreply@padelja.fr>'),
    /**
     * Compte démo (relecture App Store / Google Play, démonstrations) : code fixe à 6 chiffres accepté
     * pour cette seule adresse, sans e-mail envoyé. Inactif si l'une des deux variables est vide.
     */
    DEMO_EMAIL: z
      .email()
      .transform((value) => value.toLowerCase())
      .optional(),
    DEMO_CODE: z
      .string()
      .regex(/^\d{6}$/, 'DEMO_CODE : 6 chiffres')
      .optional(),
    /** Requêtes par minute et par IP sur les routes publiques. */
    PUBLIC_RATE_LIMIT: z.coerce.number().int().positive().default(60),
    /** Suivi des erreurs (Sentry ou GlitchTip) : sans DSN, rien n'est envoyé. */
    SENTRY_DSN: z.url().optional(),
    SENTRY_ENVIRONMENT: z.string().optional(),
    /** Version déployée (tag git), posée par le build. */
    SENTRY_RELEASE: z.string().optional(),
    /** Stripe Connect (PJA-56) : sans clé, le paiement en ligne est désactivé. Clés de test sk_test_… en dev. */
    STRIPE_SECRET_KEY: z.string().optional(),
    /** Secret du point de terminaison webhook (Connect), whsec_… */
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    /**
     * Abonnement Club Pro (Stripe Billing, compte de la plateforme) : prix mensuel récurrent (price_…).
     * Sans prix ou sans clé : simulation hors production (boutons de test), abonnement fermé en production.
     */
    STRIPE_PRO_PRICE_ID: z.string().optional(),
    /** Taux de TVA appliqué au prix HT (txr_…, 20 % non inclus) ; facultatif. */
    STRIPE_PRO_TAX_RATE_ID: z.string().optional(),
    /** Secret du point de terminaison webhook du compte plateforme (abonnements), whsec_… */
    STRIPE_BILLING_WEBHOOK_SECRET: z.string().optional(),
    /** Commission Padel JA par joueur inscrit, en centimes. */
    PLATFORM_FEE_CENTS: z.coerce.number().int().min(0).default(100),
    /** SMS (PJA-60), jeton d'API SMSFactor : sans jeton, les SMS sont écrits dans le journal de l'API. */
    SMS_TOKEN: z.string().optional(),
    /** Expéditeur affiché (11 caractères alphanumériques max, sans accent). */
    SMS_SENDER: z
      .string()
      .regex(/^[A-Za-z0-9]{1,11}$/)
      .optional(),
    /** Signature choisie à la création du webhook DLR SMSFactor (en-tête X-SMSFactor-Signature). */
    SMS_WEBHOOK_SIGNATURE: z.string().optional(),
    /** Push (PJA-61) : jeton d'accès Expo, facultatif (requis si « Enhanced security » est activé sur le projet EAS). */
    EXPO_ACCESS_TOKEN: z.string().optional(),
    /**
     * Push web (PJA-141) : clés VAPID de la plateforme (`npx web-push generate-vapid-keys`). Sans elles, seule
     * l'app native reçoit des notifications. Les changer oblige chaque navigateur à se réabonner.
     */
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    /** Contact transmis aux services push : mailto:… ou adresse https ; par défaut l'adresse de MAIL_FROM. */
    VAPID_SUBJECT: z
      .string()
      .regex(/^(mailto:|https:\/\/)/)
      .optional(),
    /** Connecteur Ten'Up (PJA-84) : lecture nocturne des pages publiques des tournois. Désactivé par défaut. */
    TENUP_CONNECTOR_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  })
  .refine((env) => !(env.NODE_ENV === 'production' && env.DEV_AUTH_HEADER), {
    message: 'DEV_AUTH_HEADER interdit en production',
  })
  // Sans secret, les QR de score, les liens de ligue et de calendrier seraient signés avec une clé connue
  .refine((env) => !(env.NODE_ENV === 'production' && !env.BETTER_AUTH_SECRET), {
    message: 'BETTER_AUTH_SECRET obligatoire en production',
  })

export type Env = z.output<typeof envSchema>

/** Variables d'environnement validées au démarrage : l'API refuse de démarrer si l'une est invalide. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  // Une variable vide vaut une variable absente : le compose passe `VAR=` pour les réglages facultatifs
  return envSchema.parse(Object.fromEntries(Object.entries(source).filter(([, v]) => v !== '')))
}

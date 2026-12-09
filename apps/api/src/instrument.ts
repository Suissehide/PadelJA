import * as Sentry from '@sentry/nestjs'
import { loadEnv } from './config/env'

// Suivi des erreurs (PJA-49), chargé avant tout le reste pour instrumenter Nest, HTTP et Prisma.
// Sentry ou GlitchTip (compatible) ; sans SENTRY_DSN, le SDK ne fait rien (dev, tests).
const env = loadEnv()

Sentry.init({
  dsn: env.SENTRY_DSN,
  environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
  release: env.SENTRY_RELEASE,
  // RGPD : ni utilisateur, ni cookies, ni corps (noms, licences, scores), ni paramètres d'URL
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: { request: { allow: ['user-agent', 'content-type'] }, response: false },
    httpBodies: [],
    urlQueryParams: false,
  },
  tracesSampleRate: 0,
})

import * as Sentry from '@sentry/react-native'

/**
 * Suivi des erreurs de l'app (PJA-49), web et natif : plantages et erreurs JS envoyés à Sentry
 * (ou GlitchTip). Sans EXPO_PUBLIC_SENTRY_DSN (dev, Expo Go), rien n'est envoyé.
 */
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  environment:
    process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ?? (__DEV__ ? 'development' : 'production'),
  release: process.env.EXPO_PUBLIC_SENTRY_RELEASE,
  // RGPD : ni IP ni données de l'appareil liées à l'utilisateur, pas de suivi des performances
  sendDefaultPii: false,
  tracesSampleRate: 0,
})

export { Sentry }

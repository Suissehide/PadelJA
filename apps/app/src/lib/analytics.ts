import { Platform } from 'react-native'

/**
 * Mesure d'usage Umami (PJA-49) : quelques événements clés, sans cookie ni donnée de joueur
 * (ni identifiant, ni nom, ni URL avec des ids). Sans EXPO_PUBLIC_UMAMI_URL, rien n'est envoyé.
 */
const UMAMI_URL = process.env.EXPO_PUBLIC_UMAMI_URL
const WEBSITE = process.env.EXPO_PUBLIC_UMAMI_WEBSITE_ID

/** Requêtes réussies de l'API → événement Umami. */
const EVENTS: [method: string, path: RegExp, name: string][] = [
  ['POST', /\/clubs\/[^/]+\/tournaments$/, 'tournoi-cree'],
  ['POST', /\/imports$/, 'import'],
  ['POST', /\/ranking\/export$/, 'export'],
  ['PUT', /\/matches\/[^/]+\/score$/, 'score-saisi'],
  ['POST', /\/matches\/[^/]+\/action$/, 'score-saisi'],
]

export function eventFor(method: string, url: string): string | undefined {
  const path = new URL(url).pathname
  return EVENTS.find(([m, re]) => m === method && re.test(path))?.[2]
}

export function track(name: string) {
  if (!UMAMI_URL || !WEBSITE) return
  fetch(`${UMAMI_URL}/api/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'event',
      payload: {
        website: WEBSITE,
        hostname: Platform.OS === 'web' ? location.hostname : `app-${Platform.OS}`,
        language: 'fr-FR',
        url: '/',
        name,
      },
    }),
  }).catch(() => {})
}

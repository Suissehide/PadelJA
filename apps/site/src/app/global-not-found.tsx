import type { Metadata } from 'next'
import { PathLocaleProvider } from '@/i18n/PathLocaleProvider'
import Screen from '@/screens/not-found'
import './globals.css'
import { RnwStyles } from './rnw-styles'

export const metadata: Metadata = {
  title: '404 · Padel JA',
  robots: { index: false },
}

/** Page 404, seule page hors de `[locale]` : rendue d'avance en français, puis dans la langue de l'adresse. */
export default function GlobalNotFound() {
  return (
    <html lang="fr">
      <body>
        <RnwStyles>
          <PathLocaleProvider>
            <Screen />
          </PathLocaleProvider>
        </RnwStyles>
      </body>
    </html>
  )
}

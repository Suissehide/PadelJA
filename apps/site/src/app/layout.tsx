import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import type { ReactNode } from 'react'
import './globals.css'
import { RnwStyles } from './rnw-styles'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://padelja.qwetle.fr'
const DESCRIPTION =
  "Padel JA gère ton tournoi de padel FFT de l'import MOJA au classement : tableaux, poules, planning des pistes, convocations, scores en direct, même hors ligne. Gratuit le jour J."

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Padel JA', template: '%s · Padel JA' },
  description: DESCRIPTION,
  applicationName: 'Padel JA',
  openGraph: { type: 'website', locale: 'fr_FR', siteName: 'Padel JA', description: DESCRIPTION },
}

export const viewport: Viewport = { themeColor: '#F2EFE8' }

const UMAMI_URL = process.env.NEXT_PUBLIC_UMAMI_URL
const UMAMI_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <RnwStyles>{children}</RnwStyles>
        {UMAMI_URL && UMAMI_ID ? (
          <Script
            src={`${UMAMI_URL}/script.js`}
            data-website-id={UMAMI_ID}
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  )
}

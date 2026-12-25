import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import type { ReactNode } from 'react'
import { LocaleProvider } from '@/i18n'
import { INTL, isLocale, LOCALES } from '@/i18n/locales'
import { serverT } from '@/i18n/metadata'
import '../globals.css'
import { notFound } from 'next/navigation'
import { RnwStyles } from '../rnw-styles'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://padelja.qwetle.fr'
const DESCRIPTION =
  "Padel JA gère ton tournoi de padel FFT de l'import MOJA au classement : tableaux, poules, planning des pistes, convocations, scores en direct, même hors ligne. Gratuit le jour J."

type Props = { params: Promise<{ locale: string }> }

export const dynamicParams = false
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const description = serverT(locale)(DESCRIPTION)
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: 'Padel JA', template: '%s · Padel JA' },
    description,
    applicationName: 'Padel JA',
    openGraph: {
      type: 'website',
      locale: isLocale(locale) ? INTL[locale].replace('-', '_') : undefined,
      siteName: 'Padel JA',
      description,
    },
  }
}

export const viewport: Viewport = { themeColor: '#F2EFE8' }

const UMAMI_URL = process.env.NEXT_PUBLIC_UMAMI_URL
const UMAMI_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID

export default async function RootLayout({ children, params }: Props & { children: ReactNode }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return (
    <html lang={locale}>
      <body>
        <RnwStyles>
          <LocaleProvider locale={locale}>{children}</LocaleProvider>
        </RnwStyles>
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

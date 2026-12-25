import type { Metadata } from 'next'
import { Landing } from '@/components/Landing'
import { alternates, serverT } from '@/i18n/metadata'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const title = 'Padel JA · Logiciel de tournoi de padel pour juges-arbitres et clubs'
  return { title: { absolute: serverT(locale)(title) }, alternates: alternates(locale, '/') }
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Padel JA',
  applicationCategory: 'SportsApplication',
  operatingSystem: 'iOS, Android, Web',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
}

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: données structurées statiques
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Landing />
    </>
  )
}

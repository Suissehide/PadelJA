import type { Metadata } from 'next'
import { Landing } from '@/components/Landing'

export const metadata: Metadata = {
  title: { absolute: 'Padel JA · Logiciel de tournoi de padel pour juges-arbitres et clubs' },
  alternates: { canonical: '/' },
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

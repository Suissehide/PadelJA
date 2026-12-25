import type { Metadata } from 'next'
import { alternates, serverT } from '@/i18n/metadata'
import Screen from '@/screens/circuit/[code]'

type Props = { params: Promise<{ locale: string; code: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, code } = await params
  const t = serverT(locale)
  return {
    title: t('Circuit de padel'),
    description: t('Calendrier des étapes et classement général du circuit de padel.'),
    alternates: alternates(locale, `/circuit/${code}`),
  }
}

export default function Page() {
  return <Screen />
}

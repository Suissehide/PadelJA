import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FEATURES, featureBySlug } from '@/components/features'
import { alternates, serverT } from '@/i18n/metadata'
import Screen from '@/screens/[feature]'

type Props = { params: Promise<{ locale: string; feature: string }> }

export const dynamicParams = false
export const generateStaticParams = () => FEATURES.map((f) => ({ feature: f.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, feature } = await params
  const f = featureBySlug(feature)
  if (!f) return {}
  const t = serverT(locale)
  return {
    title: t(f.title),
    description: t(f.lead),
    alternates: alternates(locale, `/${f.slug}`),
  }
}

export default async function Page({ params }: Props) {
  if (!featureBySlug((await params).feature)) notFound()
  return <Screen />
}

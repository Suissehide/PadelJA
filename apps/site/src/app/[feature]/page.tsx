import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FEATURES, featureBySlug } from '@/components/features'
import Screen from '@/screens/[feature]'

type Props = { params: Promise<{ feature: string }> }

export const dynamicParams = false
export const generateStaticParams = () => FEATURES.map((f) => ({ feature: f.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = featureBySlug((await params).feature)
  if (!f) return {}
  return { title: f.title, description: f.lead, alternates: { canonical: `/${f.slug}` } }
}

export default async function Page({ params }: Props) {
  if (!featureBySlug((await params).feature)) notFound()
  return <Screen />
}

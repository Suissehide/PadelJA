import { colors, fonts, rules } from '@padelja/design-system'
import { Link, router } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect } from 'react'
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { track } from '@/lib/analytics'

const NAV = [
  { href: '/jap', label: 'Pour les JAP' },
  { href: '/clubs', label: 'Clubs' },
  { href: '/tournois', label: 'Tournois' },
  { href: '/outils', label: 'Outils gratuits' },
  { href: '/academie', label: 'Académie JA' },
  { href: '/tarifs', label: 'Tarifs' },
  { href: '/connexion', label: 'Connexion' },
] as const

/**
 * Site vitrine (PJA-66) : en-tête, pied de page, titre et description pour les moteurs de recherche.
 * Une visite de page = un événement Umami (`vue-<page>`), sans cookie.
 */
export function SitePage({
  title,
  description,
  page,
  children,
}: {
  title: string
  description: string
  page: string
  children: React.ReactNode
}) {
  const { width } = useWindowDimensions()
  const narrow = width < 760
  useEffect(() => track(`vue-${page}`), [page])
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.scroll}>
      <Head>
        <title>{`${title} · Padel JA`}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={`${title} · Padel JA`} />
        <meta property="og:description" content={description} />
      </Head>
      <View style={[styles.header, narrow && styles.headerNarrow]}>
        <Link href="/" style={styles.logo}>
          PADEL JA
        </Link>
        <View style={styles.nav}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} style={styles.navLink}>
              {n.label}
            </Link>
          ))}
        </View>
      </View>
      <View style={[styles.body, narrow && styles.bodyNarrow]}>{children}</View>
      <View style={styles.footer}>
        <Text style={styles.small}>Padel JA · l'outil des juges-arbitres de padel</Text>
        <View style={styles.nav}>
          <Link href="/faq" style={styles.small}>
            FAQ
          </Link>
          <Link href="/outils/tableau" style={styles.small}>
            Calculateur de tableau
          </Link>
          <Link href="/outils/bareme" style={styles.small}>
            Barème de points FFT
          </Link>
          <Link href="/mentions-legales" style={styles.small}>
            Mentions légales et confidentialité
          </Link>
        </View>
      </View>
    </ScrollView>
  )
}

/** Appel à l'action vers la création de compte JAP ou le contact club, mesuré dans Umami. */
export function cta(name: string, href: '/connexion' | '/clubs' | '/club-nouveau') {
  track(`cta-${name}`)
  router.push(href)
}

export const site = StyleSheet.create({
  kicker: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.8, color: colors.grisTexte },
  hero: {
    fontFamily: fonts.display,
    fontSize: 64,
    lineHeight: 70,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  h1: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 50,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  h2: { fontFamily: fonts.display, fontSize: 24, color: colors.encre, textTransform: 'uppercase' },
  p: { fontFamily: fonts.mono, fontSize: 15, lineHeight: 23, color: colors.encre, maxWidth: 720 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: {
    flex: 1,
    minWidth: 240,
    borderTopWidth: rules.section,
    borderColor: colors.encre,
    paddingTop: 12,
    gap: 8,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
})

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  scroll: { minHeight: '100%' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 48,
    paddingVertical: 22,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    gap: 16,
  },
  headerNarrow: { flexDirection: 'column', alignItems: 'flex-start', paddingHorizontal: 20 },
  logo: { fontFamily: fonts.display, fontSize: 34, color: colors.encre },
  nav: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  navLink: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  body: {
    paddingHorizontal: 48,
    paddingVertical: 40,
    gap: 28,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    flex: 1,
  },
  bodyNarrow: { paddingHorizontal: 20, paddingVertical: 24 },
  footer: {
    borderTopWidth: rules.ligne,
    borderColor: colors.encre,
    paddingHorizontal: 48,
    paddingVertical: 20,
    gap: 10,
  },
  small: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
})

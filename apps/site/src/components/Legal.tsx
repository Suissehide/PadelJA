'use client'

import { colors, fonts, rules } from '@padelja/design-system'
import { type Href, Link } from 'expo-router'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text, useT } from '@/i18n'
import { SitePage, site } from './Site'

/** Version des textes légaux, affichée sous le titre de chaque page. */
export const LEGAL_UPDATED = '13 décembre 2026'

/** Pages légales : CGU, confidentialité, mentions légales, avec les liens de l'une à l'autre. */
export function LegalPage({
  page,
  title,
  description,
  intro,
  children,
}: {
  page: string
  title: string
  description: string
  intro?: ReactNode
  children: ReactNode
}) {
  const t = useT()
  return (
    <SitePage page={page} title={title} description={description}>
      <View style={styles.page}>
        <Text style={site.h1} role="heading" aria-level={1}>
          {title}
        </Text>
        <Text style={site.kicker}>
          {t('DERNIÈRE MISE À JOUR : {date}', { date: t(LEGAL_UPDATED).toUpperCase() })}
        </Text>
        {t.locale === 'fr' ? null : (
          <Text style={site.p}>
            Ce texte est une traduction : en cas d'écart, la version française fait foi.
          </Text>
        )}
        {intro ? <Text style={[site.p, styles.intro]}>{intro}</Text> : null}
        {children}
        <View style={styles.others}>
          <LegalLink href="/cgu">Conditions d'utilisation</LegalLink>
          <LegalLink href="/confidentialite">Confidentialité</LegalLink>
          <LegalLink href="/mentions-legales">Mentions légales</LegalLink>
        </View>
      </View>
    </SitePage>
  )
}

/** Partie numérotée d'un texte légal : titre et paragraphes. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={site.h2} role="heading" aria-level={2}>
        {title}
      </Text>
      {children}
    </View>
  )
}

export function P({ children }: { children: ReactNode }) {
  return <Text style={site.p}>{children}</Text>
}

/** Intertitre dans une partie (« Joueurs d'un tournoi »). */
export function Sub({ children }: { children: ReactNode }) {
  return <Text style={[site.kicker, styles.sub]}>{children}</Text>
}

/** Liste à puces d'un texte légal. */
export function Items({ items }: { items: readonly ReactNode[] }) {
  return (
    <View style={styles.items}>
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: liste fixe, jamais réordonnée
        <View key={i} style={styles.item}>
          <Text style={site.p}>—</Text>
          <Text style={[site.p, styles.grow]}>{item}</Text>
        </View>
      ))}
    </View>
  )
}

export function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href as Href} style={styles.link}>
      {children}
    </Link>
  )
}

/** Information à fournir avant la mise en ligne publique, surlignée pour ne pas passer inaperçue. */
export function ToFill({ children }: { children: string }) {
  const t = useT()
  return <Text style={styles.toFill}>{t('[{what} : à compléter]', { what: t(children) })}</Text>
}

const styles = StyleSheet.create({
  page: { gap: 20, maxWidth: 760 },
  intro: { fontSize: 17, lineHeight: 26 },
  section: {
    gap: 12,
    paddingTop: 20,
    borderTopWidth: rules.ligne,
    borderColor: colors.encre,
  },
  items: { gap: 8 },
  sub: { color: colors.encre, paddingTop: 6 },
  item: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  link: { fontFamily: fonts.monoBold, textDecorationLine: 'underline', color: colors.encre },
  toFill: { backgroundColor: '#ffe27a', fontFamily: fonts.monoBold },
  others: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
    paddingTop: 24,
    borderTopWidth: rules.section,
    borderColor: colors.encre,
  },
})

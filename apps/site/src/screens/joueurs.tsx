'use client'

import { colors, fonts } from '@padelja/design-system'
import type { TournamentSearchResult } from '@padelja/shared'
import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { CodeForm } from '@/components/CodeForm'
import { Hero, hover, Section, SectionTitle, SitePage, Steps, site } from '@/components/Site'
import { api } from '@/lib/api'

const DURING = [
  ['Je suis là'],
  ['Je serai en retard'],
  ['Mon match est appelé'],
  ['Je saisis mon score'],
] as const

const MONTHS = [
  'JANV.',
  'FÉVR.',
  'MARS',
  'AVR.',
  'MAI',
  'JUIN',
  'JUIL.',
  'AOÛT',
  'SEPT.',
  'OCT.',
  'NOV.',
  'DÉC.',
]

/** Page Joueurs (maquette S4) : suivre son tournoi avec le code, prochains tournois. */
export default function PlayersPage() {
  const [list, setList] = useState<TournamentSearchResult | null>(null)
  useEffect(() => {
    api.GET('/public/tournaments', { params: { query: {} } }).then((r) => setList(r.data ?? []))
  }, [])
  return (
    <SitePage
      page="joueurs"
      bleed
      title="Pour les joueurs de padel"
      description="Suis ton tournoi de padel en direct avec son code : ton heure, ta piste, ton adversaire, l'alerte quand ton match est appelé. Gratuit, sans compte."
    >
      <Hero
        kicker="POUR LES JOUEURS"
        title="Ton heure, ta piste, ton adversaire"
        points={[
          'Suivi en direct avec le code',
          'Alerte quand ton match est appelé',
          'Gratuit, sur iPhone, Android et web',
        ]}
      >
        <Text style={site.kicker}>TU JOUES ? ENTRE TON CODE</Text>
        <CodeForm label="VOIR MON TOURNOI →" />
      </Hero>
      <Section tone="blanc">
        <SectionTitle kicker="Pendant le tournoi" title="Tout depuis ton téléphone" />
        <Steps items={DURING} />
      </Section>
      <Section>
        <View style={styles.listHead}>
          <Text style={styles.listTitle}>Prochains tournois</Text>
          <Link href="/tournois" style={styles.all} {...hover('u')}>
            Tout voir →
          </Link>
        </View>
        {list?.length === 0 ? (
          <Text style={site.p}>Aucun tournoi à venir pour l'instant.</Text>
        ) : null}
        {list?.slice(0, 3).map(({ tournament: t, events }) => {
          const d = new Date(`${t.startsOn}T12:00:00`)
          const free = events.reduce((n, e) => n + (e.open ? e.freeSpots : 0), 0)
          return (
            <Link
              key={t.code}
              href={`/inscription/${t.code}`}
              style={styles.item}
              {...hover('rowBlanc')}
            >
              <View style={styles.date}>
                <Text style={styles.day}>{d.getDate()}</Text>
                <Text style={styles.month}>{MONTHS[d.getMonth()]}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.name}>{t.name}</Text>
                <Text style={site.p}>
                  {t.clubName}
                  {t.city ? ` · ${t.city}` : ''}
                </Text>
                <Text style={site.kicker}>{events.map((e) => e.label).join(' · ')}</Text>
              </View>
              <Text style={styles.spots}>{free > 0 ? `${free} places` : 'Complet'}</Text>
            </Link>
          )
        })}
      </Section>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  listHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 20,
    gap: 16,
  },
  listTitle: {
    fontFamily: fonts.display,
    fontSize: 40,
    color: colors.encre,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  all: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.encre },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingVertical: 16,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
  date: { width: 64, alignItems: 'center' },
  day: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, color: colors.encre },
  month: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  name: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  spots: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.pisteHover },
})

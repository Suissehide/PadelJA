'use client'

import { Button, Choices, Field } from '@padelja/design-system'
import { getRules } from '@padelja/fft-rules'
import type { TournamentSearchResult } from '@padelja/shared'
import { Link } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { RawText, Text, useT } from '@/i18n'
import { useLabel } from '@/i18n/label'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'

type Gender = 'MEN' | 'WOMEN' | 'MIXED'
const GENDERS: { value: Gender | ''; label: string }[] = [
  { value: '', label: 'Tous' },
  { value: 'MEN', label: 'Messieurs' },
  { value: 'WOMEN', label: 'Dames' },
  { value: 'MIXED', label: 'Mixte' },
]
const day = (iso: string, intl: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(intl, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  })

/** Recherche de tournois côté joueur (PJA-97) : ville, catégorie, genre, date ; places restantes à jour. */
export default function TournamentSearch() {
  const t = useT()
  const label = useLabel()
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('')
  const [gender, setGender] = useState<Gender | ''>('')
  const [list, setList] = useState<TournamentSearchResult | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/public/tournaments', {
      params: {
        query: {
          city: city || undefined,
          category: category || undefined,
          gender: gender || undefined,
        },
      },
    })
    setList(res.data ?? [])
  }, [city, category, gender])
  useEffect(() => {
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [load])

  return (
    <SitePage
      page="tournois"
      title="Trouver un tournoi de padel près de chez vous"
      description="Tournois de padel FFT à venir : filtrez par ville, catégorie (P25 à P2000) et genre, voyez les places restantes et inscrivez-vous en ligne."
    >
      <Text style={site.kicker}>TOURNOIS · INSCRIPTION EN LIGNE</Text>
      <Text style={site.h1}>Trouver un tournoi</Text>
      <View style={site.row}>
        <Field label={t('Ville')} value={city} onChangeText={setCity} />
      </View>
      <Choices<string>
        options={[
          { value: '', label: t('Toutes') },
          ...getRules().categories.map((c) => ({ value: c, label: c })),
        ]}
        value={category}
        onChange={setCategory}
      />
      <Choices<Gender | ''>
        options={GENDERS.map((g) => ({ ...g, label: t(g.label) }))}
        value={gender}
        onChange={setGender}
      />
      {list === null ? null : list.length === 0 ? (
        <Text style={site.p}>Aucun tournoi à venir avec ces filtres.</Text>
      ) : (
        list.map(({ tournament, events }) => (
          <View key={tournament.code} style={site.card}>
            <RawText style={site.h2}>{tournament.name}</RawText>
            <RawText style={site.p}>
              {tournament.clubName}
              {tournament.city ? ` · ${tournament.city}` : ''} · {day(tournament.startsOn, t.intl)}
              {tournament.endsOn !== tournament.startsOn
                ? t(' au {date}', { date: day(tournament.endsOn, t.intl) })
                : ''}
            </RawText>
            {events.map((e) => (
              <Text key={e.id} style={site.p}>
                {label(e.label)} ·{' '}
                {!e.open
                  ? t('inscriptions closes')
                  : e.freeSpots > 0
                    ? t('{free} place(s) sur {max}', { free: e.freeSpots, max: e.maxTeams })
                    : t("complet, {n} en liste d'attente", { n: e.waitlist })}
              </Text>
            ))}
            <View style={site.actions}>
              {events.some((e) => e.open) ? (
                <Link href={`/inscription/${tournament.code}`} style={site.h2}>
                  S'inscrire →
                </Link>
              ) : null}
              <Button
                label={t('Ajouter à mon agenda')}
                variant="discret"
                onPress={() =>
                  Linking.openURL(`${API_URL}/public/tournaments/${tournament.code}/agenda.ics`)
                }
              />
            </View>
          </View>
        ))
      )}
    </SitePage>
  )
}

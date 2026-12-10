'use client'

import { Button, Choices, Field } from '@padelja/design-system'
import { getRules } from '@padelja/fft-rules'
import type { TournamentSearchResult } from '@padelja/shared'
import { Link } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, Text, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'

type Gender = 'MEN' | 'WOMEN' | 'MIXED'
const GENDERS: { value: Gender | ''; label: string }[] = [
  { value: '', label: 'Tous' },
  { value: 'MEN', label: 'Messieurs' },
  { value: 'WOMEN', label: 'Dames' },
  { value: 'MIXED', label: 'Mixte' },
]
const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  })

/** Recherche de tournois côté joueur (PJA-97) : ville, catégorie, genre, date ; places restantes à jour. */
export default function TournamentSearch() {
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
    const t = setTimeout(load, 300)
    return () => clearTimeout(t)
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
        <Field label="Ville" value={city} onChangeText={setCity} />
      </View>
      <Choices<string>
        options={[
          { value: '', label: 'Toutes' },
          ...getRules().categories.map((c) => ({ value: c, label: c })),
        ]}
        value={category}
        onChange={setCategory}
      />
      <Choices<Gender | ''> options={GENDERS} value={gender} onChange={setGender} />
      {list === null ? null : list.length === 0 ? (
        <Text style={site.p}>Aucun tournoi à venir avec ces filtres.</Text>
      ) : (
        list.map(({ tournament: t, events }) => (
          <View key={t.code} style={site.card}>
            <Text style={site.h2}>{t.name}</Text>
            <Text style={site.p}>
              {t.clubName}
              {t.city ? ` · ${t.city}` : ''} · {day(t.startsOn)}
              {t.endsOn !== t.startsOn ? ` au ${day(t.endsOn)}` : ''}
            </Text>
            {events.map((e) => (
              <Text key={e.id} style={site.p}>
                {e.label} ·{' '}
                {!e.open
                  ? 'inscriptions closes'
                  : e.freeSpots > 0
                    ? `${e.freeSpots} place(s) sur ${e.maxTeams}`
                    : `complet, ${e.waitlist} en liste d'attente`}
              </Text>
            ))}
            <View style={site.actions}>
              {events.some((e) => e.open) ? (
                <Link href={`/inscription/${t.code}`} style={site.h2}>
                  S'inscrire →
                </Link>
              ) : null}
              <Button
                label="Ajouter à mon agenda"
                variant="discret"
                onPress={() =>
                  Linking.openURL(`${API_URL}/public/tournaments/${t.code}/agenda.ics`)
                }
              />
            </View>
          </View>
        ))
      )}
    </SitePage>
  )
}

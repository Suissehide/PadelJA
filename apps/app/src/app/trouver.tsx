import {
  Checkbox,
  Choices,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  TournamentCard,
} from '@padelja/design-system'
import { getRules } from '@padelja/fft-rules'
import type { MessageKey, TournamentSearchResult } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api } from '@/lib/api'
import { useT } from '@/lib/i18n'

type Gender = 'MEN' | 'WOMEN' | 'MIXED'
const GENDERS: { value: Gender | ''; label: MessageKey }[] = [
  { value: '', label: 'find.all' },
  { value: 'MEN', label: 'gender.MEN' },
  { value: 'WOMEN', label: 'gender.WOMEN' },
  { value: 'MIXED', label: 'gender.MIXED' },
]

/**
 * Espace joueur · Trouver un tournoi (maquette Web · Joueur J7) : filtres à gauche (ville,
 * catégorie, épreuve, places disponibles), tournois à venir à droite, places restantes à jour.
 * Remplace le lien vers la page du site vitrine.
 */
export default function FindTournamentScreen() {
  const tr = useT()
  const desktop = useDesktop()
  const params = useLocalSearchParams<{ ville?: string }>()
  const [city, setCity] = useState(params.ville ?? '')
  const [category, setCategory] = useState('')
  const [gender, setGender] = useState<Gender | ''>('')
  const [freeOnly, setFreeOnly] = useState(false)
  const [list, setList] = useState<TournamentSearchResult | null>(null)

  // Recherche lancée depuis la barre du haut alors que la page est déjà ouverte
  useEffect(() => {
    if (params.ville !== undefined) setCity(params.ville)
  }, [params.ville])

  const load = useCallback(async () => {
    const res = await api.GET('/public/tournaments', {
      params: {
        query: {
          city: city.trim() || undefined,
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

  const shown = (list ?? []).filter(
    ({ events }) => !freeOnly || events.some((e) => e.open && e.freeSpots > 0),
  )

  const filters = (
    <View style={[styles.filters, desktop && styles.filtersDesk]}>
      <Text style={styles.band}>{tr('find.filters')}</Text>
      <Field
        label={tr('find.city')}
        value={city}
        onChangeText={setCity}
        placeholder={tr('welcome.codeExample', { code: 'Bordeaux' })}
      />
      <Text style={styles.band}>{tr('find.category')}</Text>
      <Choices<string>
        options={[
          { value: '', label: tr('find.all') },
          ...getRules().categories.map((c) => ({ value: c, label: c })),
        ]}
        value={category}
        onChange={setCategory}
      />
      <Text style={styles.band}>{tr('find.event')}</Text>
      <Choices<Gender | ''>
        options={GENDERS.map((g) => ({ ...g, label: tr(g.label) }))}
        value={gender}
        onChange={setGender}
      />
      <Checkbox checked={freeOnly} onChange={setFreeOnly} label={tr('find.freeOnly')} />
    </View>
  )

  const results = (
    <View style={styles.results}>
      <Text style={styles.count}>
        {list === null
          ? tr('common.loading').toUpperCase()
          : tr.n('find.count', shown.length).toUpperCase()}
      </Text>
      {list !== null && !shown.length ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{tr('find.none')}</Text>
        </View>
      ) : null}
      <View style={[styles.grid, desktop && styles.gridDesk]}>
        {shown.map(({ tournament: t, events }) => {
          const open = events.filter((e) => e.open)
          const free = open.reduce((n, e) => n + Math.max(0, e.freeSpots), 0)
          const start = new Date(`${t.startsOn}T12:00:00`)
          return (
            <View key={t.code} style={desktop ? styles.cell : null}>
              <TournamentCard
                day={String(start.getDate())}
                month={tr.date(start, { month: 'short' })}
                title={t.name}
                club={`${t.clubName}${t.city ? ` · ${t.city}` : ''}`}
                events={events.map((e) => tr.label(e.label)).join(' · ')}
                places={
                  !open.length
                    ? tr('public.event.closed')
                    : free
                      ? tr.n('reg.spots', free)
                      : tr('public.event.waitlist')
                }
                full={!!open.length && !free}
                onPress={() =>
                  open.length
                    ? router.push({ pathname: '/inscription/[code]', params: { code: t.code } })
                    : router.push({ pathname: '/t/[code]', params: { code: t.code } })
                }
              />
            </View>
          )
        })}
      </View>
      <Meta>{tr('find.live')}</Meta>
    </View>
  )

  if (desktop)
    return (
      <ScrollView contentContainerStyle={styles.deskPage}>
        <PageHeader kicker={tr('find.kickerLong')} title={tr('nav.find')} />
        <View style={styles.deskBody}>
          {filters}
          {results}
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('find.kicker')}</Kicker>
          <Title>{tr('nav.find')}</Title>
        </Header>
        {filters}
        {results}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 20 },
  deskPage: { flexGrow: 1 },
  deskBody: { flexDirection: 'row', alignItems: 'flex-start', gap: 32, padding: 32 },
  filters: { gap: 12 },
  filtersDesk: {
    width: 300,
    padding: 20,
    backgroundColor: colors.blanc,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  band: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.8, color: colors.grisTexte },
  results: { flex: 1, minWidth: 0, gap: 14 },
  count: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  grid: { gap: 12 },
  gridDesk: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '49%', flexGrow: 1, minWidth: 320 },
  empty: { padding: 18, borderWidth: rules.ligne, borderStyle: 'dashed', borderColor: '#888888' },
  emptyText: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 19, color: '#555555' },
})

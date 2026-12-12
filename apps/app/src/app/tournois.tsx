import { BottomNav, colors, fonts, Meta, rules, Title } from '@padelja/design-system'
import type { Tournament } from '@padelja/shared'
import { STATUS_LABEL } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk, TableHead, TableRow, Tag } from '@/components/Desk'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/** Tous les tournois du JA, du plus récent au plus ancien (menu « Tournois »). */
export default function TournamentsScreen() {
  const desktop = useDesktop()
  const [list, setList] = useState<Tournament[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api
      .GET('/tournaments')
      .then(({ data, error: e }) =>
        data
          ? setList([...data].sort((a, b) => b.startsOn.localeCompare(a.startsOn)))
          : setError(errorMessage(e)),
      )
      .catch(() => setError('Serveur injoignable'))
  }, [])
  // Bureau : la vue d'ensemble ; téléphone : le menu du tournoi
  const open = (id: string) =>
    router.push({ pathname: desktop ? '/vue/[id]' : '/tournoi/[id]', params: { id } })
  const empty = list?.length === 0 ? <Meta>Aucun tournoi pour l'instant.</Meta> : null
  const loading = list ? null : <Meta>{error ?? 'Chargement…'}</Meta>

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader
          kicker={list ? `${list.length} TOURNOI${list.length > 1 ? 'S' : ''}` : ' '}
          title="Tournois"
        >
          <DeskButton label="Nouveau tournoi" onPress={() => router.push('/tournoi-nouveau')} />
        </PageHeader>
        <View style={styles.body}>
          <TableHead columns={COLUMNS} />
          {list?.map((t) => {
            const live = t.status === 'IN_PROGRESS'
            return (
              <TableRow key={t.id} columns={COLUMNS} live={live} onPress={() => open(t.id)}>
                <Tag
                  label={STATUS_LABEL[t.status]}
                  tone={live ? 'live' : t.status === 'FINISHED' ? 'done' : 'plain'}
                />
                <Text style={[desk.pair, live && desk.onLive]} numberOfLines={1}>
                  {t.name}
                </Text>
                <Text style={[desk.data, live && desk.onLive]}>{longDate(t.startsOn)}</Text>
                <Text style={[desk.data, live && desk.onLive]}>{t.code}</Text>
              </TableRow>
            )
          })}
          {empty}
          {loading}
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.mContent}>
        <Title>Tournois</Title>
        <View style={styles.mList}>
          {list?.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="link"
              onPress={() => open(t.id)}
              style={styles.mRow}
            >
              <View style={styles.grow}>
                <Text style={styles.mTitle} numberOfLines={1}>
                  {t.name}
                </Text>
                <Meta>
                  {longDate(t.startsOn)} · {STATUS_LABEL[t.status]}
                </Meta>
              </View>
              <Text style={styles.mArrow}>→</Text>
            </Pressable>
          ))}
        </View>
        {empty}
        {loading}
      </ScrollView>
      <BottomNav
        items={['Accueil', 'Tournois', 'Compte']}
        active="Tournois"
        onSelect={(label) =>
          label === 'Accueil'
            ? router.push('/')
            : label === 'Compte'
              ? router.push('/compte')
              : null
        }
      />
    </SafeAreaView>
  )
}

const COLUMNS = [
  { label: 'Statut', width: 190 },
  { label: 'Tournoi', flex: 1 },
  { label: 'Date', width: 190 },
  { label: 'Code', width: 90 },
]

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  body: { padding: 32 },
  grow: { flex: 1, minWidth: 0 },
  mContent: { padding: 16, gap: 14 },
  mList: { borderTopWidth: rules.ligne, borderColor: colors.encre, marginHorizontal: -16 },
  mRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  mTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mArrow: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.encre },
})

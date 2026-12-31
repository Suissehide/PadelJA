import { BottomNav, colors, fonts, Meta, rules, Tabs, Title } from '@padelja/design-system'
import type { Tournament } from '@padelja/shared'
import { STATUS_LABEL } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk, TableHead, TableRow, Tag } from '@/components/Desk'
import { EmptyTournaments } from '@/components/Onboarding'
import { TrashList, useTrash } from '@/components/TrashList'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/**
 * Tous les tournois du JA, du plus récent au plus ancien (menu « Tournois »), et l'onglet Corbeille
 * (`?vue=corbeille`, maquette Web 03 / 03b).
 */
export default function TournamentsScreen() {
  const desktop = useDesktop()
  const { vue, id } = useLocalSearchParams<{ vue?: string; id?: string }>()
  const tab: 'tous' | 'corbeille' = vue === 'corbeille' ? 'corbeille' : 'tous'
  const trash = useTrash()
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
      .catch(() => setError(tr('error.offline')))
  }, [])
  // Bureau : la vue d'ensemble ; téléphone : le menu du tournoi
  const open = (id: string) =>
    router.push({ pathname: desktop ? '/vue/[id]' : '/tournoi/[id]', params: { id } })
  const loading = list ? null : <Meta>{error ?? tr('common.loading')}</Meta>
  const count = (n: number | undefined) => (n === undefined ? '' : ` · ${n}`)
  const tabs = (
    <Tabs
      items={[
        { key: 'tous', label: tr('tournois.tournois', { n: count(list?.length) }) },
        { key: 'corbeille', label: tr('tournois.corbeille', { n: count(trash.items?.length) }) },
      ]}
      active={tab}
      onSelect={(k) =>
        router.setParams({ vue: k === 'corbeille' ? 'corbeille' : undefined, id: undefined })
      }
    />
  )
  const trashList = (
    <TrashList items={trash.items} reload={trash.load} openedId={id} desktop={desktop} />
  )

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader
          kicker={
            list
              ? tr.n('tournois.tournoi', list.length, {
                  trash: trash.items?.length
                    ? tr('tournois.dansCorbeille', { n: trash.items.length })
                    : '',
                })
              : ' '
          }
          title={tr('ja.tournois')}
        >
          <DeskButton
            label={tr('ja.nouveauTournoi')}
            onPress={() => router.push('/tournoi-nouveau')}
          />
        </PageHeader>
        {tabs}
        {tab === 'corbeille' ? (
          <View style={styles.body}>{trashList}</View>
        ) : list?.length === 0 ? (
          <View style={styles.body}>
            <EmptyTournaments desktop />
          </View>
        ) : (
          <View style={styles.body}>
            <TableHead columns={COLUMNS} />
            {list?.map((t) => {
              const live = t.status === 'IN_PROGRESS'
              return (
                <TableRow key={t.id} columns={COLUMNS} live={live} onPress={() => open(t.id)}>
                  <Tag
                    label={tr.label(STATUS_LABEL[t.status])}
                    tone={
                      live
                        ? 'live'
                        : t.status === 'FINISHED' || t.status === 'CANCELLED'
                          ? 'done'
                          : 'plain'
                    }
                  />
                  <Text style={[desk.pair, live && desk.onLive]} numberOfLines={1}>
                    {t.name}
                  </Text>
                  <Text style={[desk.data, live && desk.onLive]}>{longDate(t.startsOn)}</Text>
                  <Text style={[desk.data, live && desk.onLive]}>{t.code}</Text>
                </TableRow>
              )
            })}
            {loading}
          </View>
        )}
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.mContent}>
        <Title>{tr('ja.tournois')}</Title>
        <View style={styles.mTabs}>{tabs}</View>
        {tab === 'corbeille' ? (
          trashList
        ) : list?.length === 0 ? (
          <EmptyTournaments desktop={false} />
        ) : (
          <>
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
                      {longDate(t.startsOn)} · {tr.label(STATUS_LABEL[t.status])}
                    </Meta>
                  </View>
                  <Text style={styles.mArrow}>→</Text>
                </Pressable>
              ))}
            </View>
            {loading}
          </>
        )}
      </ScrollView>
      <BottomNav
        items={[tr('ja.accueil'), tr('ja.tournois'), tr('ja.compte')]}
        active={tr('ja.tournois')}
        onSelect={(label) =>
          label === tr('ja.accueil')
            ? router.push('/')
            : label === tr('ja.compte')
              ? router.push('/compte')
              : null
        }
      />
    </SafeAreaView>
  )
}

const COLUMNS = [
  {
    get label() {
      return tr('ja.statut')
    },
    width: 190,
  },
  {
    get label() {
      return tr('ja.tournoi')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('ja.date')
    },
    width: 190,
  },
  {
    get label() {
      return tr('ja.code')
    },
    width: 90,
  },
]

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  body: { padding: 32 },
  grow: { flex: 1, minWidth: 0 },
  mContent: { padding: 16, gap: 14 },
  mTabs: { marginHorizontal: -16 },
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

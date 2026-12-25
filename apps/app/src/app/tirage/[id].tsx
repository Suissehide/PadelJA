import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  Title,
  useToastError,
} from '@padelja/design-system'
import type { DrawView, EventRegistrations, TournamentDetail } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskButton, desk, Tag } from '@/components/Desk'
import { DeskBody, deskScreen, EventSwitch, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'

const GENDER = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const

type Action = 'start' | 'next' | 'pot' | 'all' | 'stop'

/**
 * Tirage en direct (PJA-90) : le tableau est déjà tiré avec sa graine ; le JAP révèle les paires une à une
 * ou par chapeau, la page publique et la TV les affichent au fur et à mesure.
 */
export default function LiveDrawScreen() {
  const desktop = useDesktop()
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const path = { tournamentId, eventId: id }
  const [view, setView] = useState<DrawView | null>(null)
  const [regs, setRegs] = useState<EventRegistrations | null>(null)
  const [tournament, setTournament] = useState<TournamentDetail | null>(null)
  const [confirmReseed, setConfirmReseed] = useState(false)
  const [error, setError] = useToastError()

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/draw', {
      params: { path: { tournamentId, eventId: id } },
    })
    if (res.data) setView(res.data)
    else setError(errorMessage(res.error))
    const [list, t] = await Promise.all([
      api.GET('/tournaments/{tournamentId}/events/{eventId}/registrations', {
        params: { path: { tournamentId, eventId: id } },
      }),
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
    ])
    if (list.data) setRegs(list.data)
    if (t.data) setTournament(t.data)
  }, [tournamentId, id])
  useEffect(() => {
    load()
  }, [load])
  useLive(tournamentId, 'ja', load)

  async function act(action: Action) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/reveal', {
      params: { path },
      body: { action },
    })
    if (!res.data) return setError(errorMessage(res.error as never))
    setError(null)
    setView(res.data)
  }
  async function reseed() {
    setConfirmReseed(false)
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/reseed', {
      params: { path },
    })
    if (!res.data) return setError(errorMessage(res.error as never))
    setError(null)
    setView(res.data)
  }

  const r = view?.reveal ?? null
  const last = r?.teams[r.teams.length - 1]
  const pot = r ? r.pots.findIndex((n) => n > r.shown) + 1 : 0

  if (desktop) {
    const event = tournament?.events.find((e) => e.id === id)
    const name = event ? tr.label(`${event.category} ${GENDER[event.gender]}`) : ''
    const confirmed =
      regs?.registrations.filter((x) => x.status === 'CONFIRMED' || x.status === 'WILDCARD') ?? []
    const seeds = confirmed
      .filter((x) => x.seed !== null && x.seed <= (r?.pots[0] ?? 4))
      .sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0))
    const first = view ? Math.min(...view.matches.map((m) => m.round)) : 0
    const opening = (view?.matches ?? [])
      .filter((m) => m.round === first)
      .sort((a, b) => a.order - b.order)
    // Pendant le tirage en direct, seules les paires déjà sorties apparaissent dans le tableau
    const out = r ? new Set(r.teams.map((t) => t.teamId)) : null
    const cell = (teamId: string | null, label: string | null) => {
      const shown = teamId && (!out || out.has(teamId))
      const isLast = !!teamId && teamId === last?.teamId
      return (
        <Text
          style={[styles.cell, isLast && styles.cellLast, !shown && styles.cellEmpty]}
          numberOfLines={1}
        >
          {shown ? (label ?? '—') : '—'}
        </Text>
      )
    }
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${name} · ${tr.n('ja.paires', confirmed.length)}${view ? tr('tirage.tableau', { n: view.size }) : ''}`}
          title={tr('ja.tirage')}
        >
          {tournament ? (
            <EventSwitch
              events={tournament.events}
              current={id}
              href={(e) => ({ pathname: '/tirage/[id]', params: { id: e, tournamentId } })}
            />
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={styles.seedCol} contentContainerStyle={styles.colContent}>
            <Text style={desk.h2}>{tr('tirage.tetesSerie')}</Text>
            {seeds.map((x) => (
              <View key={x.id} style={styles.seedRow}>
                <Text style={styles.seedNum}>{x.seed}</Text>
                <Text style={[desk.pair, styles.grow]} numberOfLines={2}>
                  {x.players.map((p) => p.lastName).join(' / ')}
                </Text>
                <Text style={desk.small}>{x.weight === null ? '—' : `${x.weight} pts`}</Text>
              </View>
            ))}
            {!seeds.length ? (
              <Text style={desk.body}>{tr('tirage.tetesSerieSontFixees')}</Text>
            ) : null}
            {view ? (
              <View style={styles.seedBox}>
                <Text style={styles.boxLabel}>{tr('tirage.graineTirage')}</Text>
                <Text style={styles.seedValue}>{view.seed}</Text>
                <Text style={desk.body}>{tr('tirage.memeTirageSeRejoue')}</Text>
              </View>
            ) : null}
          </ScrollView>
          <ScrollView style={desk.main} contentContainerStyle={styles.colContent}>
            <Text style={desk.h2}>
              {tr('tirage.premierTour', {
                name,
                suffix2: r ? tr('tirage.placees', { shown: r.shown, total: r.total }) : '',
              })}
            </Text>
            {view ? (
              <View style={styles.grid}>
                {opening.map((m, i) => (
                  <View key={m.id} style={styles.box}>
                    <Text style={styles.boxHead}>{tr('tirage.match', { index: i + 1 })}</Text>
                    {cell(m.teamAId, m.teamA)}
                    {cell(m.teamBId, m.teamB)}
                  </View>
                ))}
              </View>
            ) : (
              <>
                <Text style={desk.body}>
                  {tr('tirage.generezDepuisPageTableaux', {
                    event: error ?? tr('tirage.pasEncoreTableauPour'),
                  })}
                </Text>
                <View style={styles.start}>
                  <DeskButton
                    label={tr('tirage.allerTableaux')}
                    tone="contour"
                    onPress={() =>
                      router.push({ pathname: '/tableau/[id]', params: { id, tournamentId } })
                    }
                  />
                </View>
              </>
            )}
          </ScrollView>
          <View style={desk.side}>
            {r ? (
              <>
                <View style={styles.ball}>
                  <Text style={styles.ballKicker}>
                    {last
                      ? tr('tirage.derniereBouleE', { shown: r.shown })
                      : tr('tirage.pretTirer')}
                  </Text>
                  <Text style={styles.ballTeam}>
                    {last ? last.label : tr.n('ja.paires', r.total)}
                  </Text>
                  {last ? (
                    <Text style={styles.ballPlace}>{tr('tirage.place', { slot: last.slot })}</Text>
                  ) : null}
                </View>
                <View style={styles.start}>
                  <Tag label={tr('tirage.directTvPage')} tone="live" />
                </View>
                <Text style={desk.body}>
                  {tr.n('tirage.paireResteDansChapeau', r.total - r.shown)}
                </Text>
              </>
            ) : (
              <>
                <Text style={desk.h2}>{tr('tirage.tirageDirect')}</Text>
                <Text style={desk.body}>{tr('tirage.tableauEstDejaTire')}</Text>
              </>
            )}
            <View style={styles.grow} />
            {!view ? null : !r ? (
              <DeskButton
                label={tr('tirage.lancerTirageDirect')}
                tone="piste"
                onPress={() => act('start')}
              />
            ) : r.shown < r.total ? (
              <>
                <DeskButton
                  label={tr('tirage.tirerBouleSuivante')}
                  tone="piste"
                  onPress={() => act('next')}
                />
                <DeskButton
                  label={tr('tirage.tirerChapeau', { pot })}
                  tone="contour"
                  onPress={() => act('pot')}
                />
                <DeskButton
                  label={tr('tirage.toutReveler')}
                  tone="contour"
                  onPress={() => act('all')}
                />
              </>
            ) : (
              <DeskButton
                label={tr('tirage.terminerTableauVisibleTous')}
                tone="piste"
                onPress={() => act('stop')}
              />
            )}
            {view && (!r || r.shown === 0) ? (
              confirmReseed ? (
                <>
                  <Text style={desk.body}>{tr('tirage.nouvelleGraineAncienneReste')}</Text>
                  <DeskButton label={tr('tirage.relancerTirage')} onPress={reseed} />
                  <DeskButton
                    label={tr('common.cancel')}
                    tone="contour"
                    onPress={() => setConfirmReseed(false)}
                  />
                </>
              ) : (
                <DeskButton
                  label={tr('tirage.relancerTirage')}
                  tone="contour"
                  onPress={() => setConfirmReseed(true)}
                />
              )
            ) : null}
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>{tr('tirage.tableauTirageDirect')}</Kicker>
          <Title style={desktop && deskScreen.title}>{tr('public.step.draw')}</Title>
          <Meta>{tr('tirage.graineTableauEstIdentique', { seed: view?.seed ?? '…' })}</Meta>
        </Header>
        <DeskBody desktop={desktop}>
          {!r ? (
            <>
              <Meta>{tr('tirage.spectateursPagePubliqueTv')}</Meta>
              <Button label={tr('tirage.lancerTirageDirect')} onPress={() => act('start')} />
            </>
          ) : (
            <>
              <View style={styles.stage}>
                <Text style={styles.count}>
                  {r.shown} / {r.total}
                </Text>
                <Text style={styles.big} numberOfLines={2}>
                  {last ? last.label : tr('ja.pret')}
                </Text>
                {last ? (
                  <Text style={styles.onDark}>
                    {tr('tirage.place2', {
                      slot: last.slot,
                      weight:
                        last.weight !== null ? tr('tirage.poids', { weight: last.weight }) : '',
                    })}
                  </Text>
                ) : null}
              </View>
              {r.shown < r.total ? (
                <View style={styles.row}>
                  <Button label={tr('tirage.revelerPaireSuivante')} onPress={() => act('next')} />
                  <Button
                    label={tr('tirage.revelerChapeau', { pot })}
                    variant="contour"
                    onPress={() => act('pot')}
                  />
                  <Button
                    label={tr('tirage.toutReveler')}
                    variant="discret"
                    onPress={() => act('all')}
                  />
                </View>
              ) : (
                <Button
                  label={tr('tirage.terminerTableauVisibleTous')}
                  onPress={() => act('stop')}
                />
              )}
              <Text style={styles.section}>{tr('tirage.pairesRevelees')}</Text>
              {r.teams.map((t, i) => (
                <Text key={t.teamId} style={styles.line}>
                  {tr('tirage.place3', {
                    number: String(i + 1).padStart(2, '0'),
                    label: t.label,
                    slot: t.slot,
                    weight: t.weight !== null ? tr('tirage.poids', { weight: t.weight }) : '',
                  })}
                </Text>
              ))}
            </>
          )}
          <Text style={styles.section}>{tr('tirage.relance')}</Text>
          {confirmReseed ? (
            <View style={styles.row}>
              <Meta>{tr('tirage.nouvelleGraineAncienneGraine')}</Meta>
              <Button label={tr('tirage.relancerTirage')} onPress={reseed} />
              <Button
                label={tr('common.cancel')}
                variant="discret"
                onPress={() => setConfirmReseed(false)}
              />
            </View>
          ) : (
            <Button
              label={tr('tirage.relancerTirageAvantPublication')}
              variant="contour"
              onPress={() => setConfirmReseed(true)}
            />
          )}
          <BackButton
            label={tr('ja.retourTableau')}
            onPress={() =>
              router.replace({ pathname: '/tableau/[id]', params: { id, tournamentId } })
            }
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 10, maxWidth: 720, width: '100%' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  stage: { backgroundColor: colors.encre, padding: 20, gap: 8 },
  count: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.papier },
  big: { fontFamily: fonts.display, fontSize: 34, color: colors.papier },
  onDark: { fontFamily: fonts.mono, fontSize: 14, color: colors.papier },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  line: { fontFamily: fonts.mono, fontSize: 14, color: colors.encre },
  grow: { flex: 1 },
  start: { alignItems: 'flex-start' },
  seedCol: { width: 380, flexGrow: 0, borderRightWidth: 1.5, borderColor: colors.encre },
  colContent: { padding: 32, gap: 16 },
  seedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 64,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  seedNum: { width: 28, fontFamily: fonts.display, fontSize: 30, color: colors.encre },
  seedBox: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 16,
    gap: 6,
  },
  boxLabel: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  seedValue: { fontFamily: fonts.display, fontSize: 34, color: colors.encre },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  box: { width: '47%', borderWidth: 1.5, borderColor: colors.encre, backgroundColor: colors.blanc },
  boxHead: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 3,
    borderColor: colors.encre,
  },
  cell: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
  cellLast: { backgroundColor: colors.piste, color: colors.blanc },
  cellEmpty: { color: colors.grisTexte, fontFamily: fonts.mono, fontSize: 14 },
  ball: { backgroundColor: colors.piste, padding: 20, gap: 8 },
  ballKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  ballTeam: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  ballPlace: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 60,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
})

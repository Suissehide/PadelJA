import { Button, Choices, colors, fonts, rules } from '@padelja/design-system'
import type { PoolsView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type Column, DeskButton, desk, TableHead, TableRow } from '@/components/Desk'
import { ScoreEntry } from '@/components/ScoreEntry'
import { ShareButton } from '@/components/ShareButton'
import {
  EventSwitch,
  eventShortLabel,
  PageHeader,
  useDesktop,
  useTournamentDetail,
} from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

type Pool = PoolsView['pools'][number]
const DONE = new Set(['FINISHED', 'WALKOVER'])

const score = (m: Pool['matches'][number]) => (m.score ?? []).map((s) => `${s.a}-${s.b}`).join(' ')

/** Poules d'une épreuve : génération en serpentin, ordre des matchs, classement FFT à jour. */
export default function PoolsScreen() {
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const [view, setView] = useState<PoolsView | null>(null)
  const [method, setMethod] = useState<'serpentine' | 'byRank' | 'draw'>('serpentine')
  const [picked, setPicked] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const path = { tournamentId, eventId: id }
  const desktop = useDesktop()
  const tournament = useTournamentDetail(desktop ? tournamentId : undefined)
  const [poolName, setPoolName] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/pools', {
      params: { path: { tournamentId, eventId: id } },
    })
    setView(res.data ?? null)
  }, [tournamentId, id])

  useEffect(() => {
    load()
  }, [load])
  // Scores saisis sur un autre appareil
  useLive(tournamentId, 'ja', load)

  /** Placement manuel : toucher une paire puis une autre pour les échanger. */
  async function pick(registrationId: string) {
    if (!view || !picked || picked === registrationId)
      return setPicked(picked ? null : registrationId)
    const pools = view.pools.map((p) =>
      p.teams.map((t) =>
        t.registrationId === picked
          ? registrationId
          : t.registrationId === registrationId
            ? picked
            : t.registrationId,
      ),
    )
    setPicked(null)
    await generate({ method: 'manual', pools })
  }

  async function generate(
    body: { method: 'serpentine' | 'byRank' | 'draw' | 'manual'; pools?: string[][] } = { method },
  ) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/pools', {
      params: { path },
      body,
    })
    if (res.data) {
      setView(res.data)
      setError(null)
    } else setError(errorMessage(res.error))
  }

  const controls = (
    <>
      <Text style={styles.section}>{view ? 'RÉGÉNÉRER' : 'GÉNÉRER'}</Text>
      <Choices
        options={[
          { value: 'serpentine', label: 'Serpentin' },
          { value: 'byRank', label: 'Tirage par rang' },
          { value: 'draw', label: 'Tirage au sort' },
        ]}
        value={method}
        onChange={setMethod}
      />
      <Text style={styles.meta}>
        Poules de 4 et de 3, une tête de série par poule. Placement manuel : touche une paire puis
        une autre pour les échanger. Impossible dès qu’un match de poule est joué.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={view ? 'Régénérer les poules' : 'Générer les poules'}
        arrow
        onPress={() => generate()}
      />
      {view ? (
        <ShareButton
          tournamentId={tournamentId}
          kind="pools"
          eventId={id}
          label="Partager les poules"
        />
      ) : null}
    </>
  )

  if (desktop) {
    const event = tournament?.events.find((e) => e.id === id)
    const pool = view?.pools.find((p) => p.name === poolName) ?? view?.pools[0]
    const name = new Map(pool?.teams.map((t) => [t.teamId, t.label]) ?? [])
    const reg = new Map(pool?.teams.map((t) => [t.teamId, t.registrationId]) ?? [])
    const played = pool?.matches.filter((m) => DONE.has(m.status)).length ?? 0
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={[
            event ? eventShortLabel(event) : 'Épreuve',
            view ? `${view.pools.length} poules` : 'poules à générer',
            view ? (METHODS[view.method] ?? view.method) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          title={pool ? `Poule ${pool.name}` : 'Poules'}
        >
          {tournament ? (
            <EventSwitch
              events={tournament.events}
              current={id}
              href={(e) => ({ pathname: '/poules/[id]', params: { id: e, tournamentId } })}
            />
          ) : null}
          {view && view.pools.length > 1 ? (
            <View style={styles.letters}>
              {view.pools.map((p) => {
                const on = p.name === pool?.name
                return (
                  <Pressable
                    key={p.name}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => setPoolName(p.name)}
                    style={({ hovered }) => [
                      styles.letter,
                      on ? styles.letterOn : hovered && styles.letterHover,
                    ]}
                  >
                    <Text style={[styles.letterText, on && styles.letterTextOn]}>{p.name}</Text>
                  </Pressable>
                )
              })}
            </View>
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            {pool ? (
              <>
                <TableHead columns={STANDINGS} />
                {pool.standings.map((st, i) => {
                  const live = i < 2 && st.played > 0
                  const t = reg.get(st.teamId) ?? ''
                  return (
                    <TableRow
                      key={st.teamId}
                      columns={STANDINGS}
                      live={live}
                      onPress={() => pick(t)}
                    >
                      <Text style={[desk.bigPiste, styles.rankBig, live && desk.onLive]}>
                        {st.rank}
                      </Text>
                      <Text
                        style={[
                          desk.pair,
                          styles.pairBig,
                          live && desk.onLive,
                          picked === t && styles.pickedText,
                        ]}
                      >
                        {name.get(st.teamId)}
                        {st.drawn ? ' · tiré au sort' : ''}
                      </Text>
                      <Text style={[desk.score, live && desk.onLive]}>{st.won}</Text>
                      <Text style={[desk.score, live && desk.onLive]}>{st.played - st.won}</Text>
                      <Text style={[desk.data, live && desk.onLive]}>
                        {st.setDiff > 0 ? `+${st.setDiff}` : st.setDiff}
                      </Text>
                      <Text style={[desk.data, live && desk.onLive]}>
                        {st.gameDiff > 0 ? `+${st.gameDiff}` : st.gameDiff}
                      </Text>
                    </TableRow>
                  )
                })}
                <Text style={[desk.body, styles.note]}>
                  Départage : victoires, puis différence de sets, puis différence de jeux. Le
                  classement se met à jour à chaque score validé. Touche une paire puis une autre
                  pour les échanger.
                </Text>
              </>
            ) : null}
            <View style={styles.deskControls}>{controls}</View>
          </ScrollView>
          <View style={styles.side}>
            <Text style={styles.sideBar}>
              RENCONTRES · {played}/{pool?.matches.length ?? 0}
            </Text>
            <ScrollView>
              {pool?.matches.map((m) => (
                <View key={m.id} style={styles.sideMatch}>
                  <Pressable
                    onPress={() => setOpen(open === m.id ? null : m.id)}
                    style={styles.sideRow}
                  >
                    <View style={styles.grow}>
                      <Text style={[desk.small, m.status === 'IN_PROGRESS' && styles.liveText]}>
                        {m.status === 'IN_PROGRESS' ? '● EN JEU · ' : ''}T{m.round}
                      </Text>
                      <Text style={[desk.pair, styles.sidePair]}>
                        {name.get(m.teamAId)} × {name.get(m.teamBId)}
                      </Text>
                    </View>
                    <Text style={desk.data}>
                      {DONE.has(m.status) ? score(m) : m.status === 'NOT_PLAYED' ? '—' : ''}
                    </Text>
                  </Pressable>
                  {open === m.id ? (
                    <ScoreEntry
                      tournamentId={tournamentId}
                      match={m}
                      format={view?.matchFormat}
                      teamA={name.get(m.teamAId) ?? ''}
                      teamB={name.get(m.teamBId) ?? ''}
                      onSaved={() => {
                        setOpen(null)
                        load()
                      }}
                    />
                  ) : null}
                </View>
              ))}
            </ScrollView>
            <View style={desk.footer}>
              <DeskButton
                label="Imprimer la feuille"
                tone="contour"
                onPress={() =>
                  router.push({ pathname: '/impression/[id]', params: { id, tournamentId } })
                }
              />
            </View>
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>ÉPREUVE · POULES</Text>
          <Text style={styles.title}>POULES</Text>
          <Text style={styles.meta}>
            {view
              ? `${view.pools.length} poules · ${METHODS[view.method] ?? view.method} · graine ${view.seed}`
              : 'Pas encore générées. Calcule d’abord l’ordre d’entrée dans l’épreuve.'}
          </Text>
        </View>

        {view?.pools.map((pool) => {
          const name = new Map(pool.teams.map((t) => [t.teamId, t.label]))
          const reg = new Map(pool.teams.map((t) => [t.teamId, t.registrationId]))
          return (
            <View key={pool.name} style={styles.pool}>
              <Text style={styles.section}>POULE {pool.name}</Text>
              <View style={styles.headRow}>
                <Text style={[styles.th, styles.rank]}>#</Text>
                <Text style={[styles.th, styles.grow]}>PAIRE</Text>
                <Text style={[styles.th, styles.num]}>PTS</Text>
                <Text style={[styles.th, styles.num]}>SETS</Text>
                <Text style={[styles.th, styles.num]}>JEUX</Text>
              </View>
              {pool.standings.map((s) => (
                <Pressable
                  key={s.teamId}
                  accessibilityRole="button"
                  accessibilityLabel={`Échanger ${name.get(s.teamId)}`}
                  onPress={() => pick(reg.get(s.teamId) ?? '')}
                  style={[styles.row, picked === reg.get(s.teamId) && styles.picked]}
                >
                  <Text style={[styles.big, styles.rank]}>{s.rank}</Text>
                  <Text style={[styles.name, styles.grow]}>
                    {name.get(s.teamId)}
                    {s.drawn ? ' · tirage au sort' : ''}
                  </Text>
                  <Text style={[styles.big, styles.num]}>{s.points}</Text>
                  <Text style={[styles.cell, styles.num]}>
                    {s.setDiff > 0 ? `+${s.setDiff}` : s.setDiff}
                  </Text>
                  <Text style={[styles.cell, styles.num]}>
                    {s.gameDiff > 0 ? `+${s.gameDiff}` : s.gameDiff}
                  </Text>
                </Pressable>
              ))}
              <Text style={styles.sub}>ORDRE DES MATCHS</Text>
              {pool.matches.map((m) => (
                <View key={m.id}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setOpen(open === m.id ? null : m.id)}
                    style={styles.match}
                  >
                    <Text style={styles.cell}>T{m.round}</Text>
                    <Text
                      style={[
                        styles.matchName,
                        styles.grow,
                        m.winnerId === m.teamAId && styles.winner,
                      ]}
                    >
                      {name.get(m.teamAId)}
                    </Text>
                    <Text
                      style={[
                        styles.matchName,
                        styles.grow,
                        m.winnerId === m.teamBId && styles.winner,
                      ]}
                    >
                      {name.get(m.teamBId)}
                    </Text>
                    <Text style={styles.cell}>
                      {m.status === 'WALKOVER'
                        ? `${score(m)} ${m.walkover ?? 'W.O.'}`.trim()
                        : DONE.has(m.status)
                          ? score(m)
                          : m.status === 'NOT_PLAYED'
                            ? 'non disputé'
                            : 'à jouer'}
                    </Text>
                  </Pressable>
                  {open === m.id ? (
                    <ScoreEntry
                      tournamentId={tournamentId}
                      match={m}
                      format={view?.matchFormat}
                      teamA={name.get(m.teamAId) ?? ''}
                      teamB={name.get(m.teamBId) ?? ''}
                      onSaved={() => {
                        setOpen(null)
                        load()
                      }}
                    />
                  ) : null}
                </View>
              ))}
            </View>
          )
        })}

        {controls}
        <Button
          label="Retour à l’épreuve"
          variant="discret"
          onPress={() =>
            router.replace({ pathname: '/epreuve/[id]', params: { id, tournamentId } })
          }
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const STANDINGS: Column[] = [
  { label: 'Rang', width: 72 },
  { label: 'Paire', flex: 1 },
  { label: 'V', width: 56 },
  { label: 'D', width: 56 },
  { label: 'Sets', width: 80 },
  { label: 'Jeux', width: 80 },
]

const METHODS: Record<string, string> = {
  serpentine: 'serpentin',
  byRank: 'tirage par rang',
  draw: 'tirage au sort',
  manual: 'placement manuel',
}

const styles = StyleSheet.create({
  letters: { flexDirection: 'row', gap: 4 },
  letter: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.encre,
  },
  letterOn: { backgroundColor: colors.encre },
  letterHover: { backgroundColor: colors.grisFond },
  letterText: { fontFamily: fonts.display, fontSize: 26, color: colors.encre },
  letterTextOn: { color: colors.blanc },
  rankBig: { fontSize: 80, lineHeight: 84 },
  pairBig: { fontSize: 36, lineHeight: 40 },
  pickedText: { textDecorationLine: 'underline' },
  note: { paddingHorizontal: 32, paddingVertical: 20 },
  deskControls: { padding: 32, gap: 12, borderTopWidth: 1.5, borderColor: colors.encre },
  side: { width: 420, borderLeftWidth: 1.5, borderColor: colors.encre },
  sideBar: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  sideMatch: { borderBottomWidth: 1, borderColor: colors.encre },
  sideRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  sidePair: { fontSize: 20, lineHeight: 24 },
  liveText: { color: colors.piste },
  picked: { backgroundColor: colors.grisFond },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  pool: { gap: 0 },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  sub: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 12,
  },
  headRow: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  th: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.grisTexte },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  rank: { width: 28 },
  num: { width: 48, textAlign: 'right' },
  grow: { flex: 1 },
  big: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  matchName: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  winner: { fontFamily: fonts.monoBold, color: colors.piste },
  cell: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

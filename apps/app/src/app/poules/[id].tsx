import {
  Button,
  Choices,
  colors,
  ErrorText,
  fonts,
  Header,
  Kicker,
  Meta,
  PoolGrid,
  rules,
  SectionTitle,
  StandingRow,
  Title,
} from '@padelja/design-system'
import type { PoolsView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type Column, DeskButton, desk, TableHead } from '@/components/Desk'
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
import { crossScore } from '@/lib/pools'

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
      <SectionTitle>{view ? 'RÉGÉNÉRER' : 'GÉNÉRER'}</SectionTitle>
      <Choices
        options={[
          { value: 'serpentine', label: 'Serpentin' },
          { value: 'byRank', label: 'Tirage par rang' },
          { value: 'draw', label: 'Tirage au sort' },
        ]}
        value={method}
        onChange={setMethod}
      />
      <Meta>
        Poules de 4 et de 3, une tête de série par poule. Placement manuel : touche une paire puis
        une autre pour les échanger. Impossible dès qu’un match de poule est joué.
      </Meta>
      {error ? <ErrorText>{error}</ErrorText> : null}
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
    // Sets et jeux gagnés-perdus par paire, à partir des scores (la différence seule est moins lisible)
    const tally = new Map<string, { sw: number; sl: number; gw: number; gl: number }>()
    for (const m of pool?.matches ?? [])
      for (const g of m.score ?? [])
        for (const [team, mine, other] of [
          [m.teamAId, g.a, g.b],
          [m.teamBId, g.b, g.a],
        ] as const) {
          const t = tally.get(team) ?? { sw: 0, sl: 0, gw: 0, gl: 0 }
          t.gw += mine
          t.gl += other
          if (mine > other) t.sw++
          else if (other > mine) t.sl++
          tally.set(team, t)
        }
    const size = Math.max(0, ...(view?.pools.map((p) => p.teams.length) ?? []))
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={[
            event ? eventShortLabel(event) : 'Épreuve',
            view ? `${view.pools.length} poules de ${size}` : 'poules à générer',
            view ? '2 qualifiés par poule' : '',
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
            <Choices
              options={view.pools.map((p) => ({ value: p.name, label: p.name }))}
              value={pool?.name ?? null}
              onChange={setPoolName}
            />
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            {pool ? (
              <>
                <TableHead columns={STANDINGS} />
                {pool.standings.map((st, i) => {
                  const t = reg.get(st.teamId) ?? ''
                  return (
                    <Pressable key={st.teamId} onPress={() => pick(t)} accessibilityRole="button">
                      <StandingRow
                        rank={st.rank}
                        team={`${picked === t ? '↔ ' : ''}${name.get(st.teamId) ?? ''}${st.drawn ? ' · tiré au sort' : ''}`}
                        won={st.won}
                        lost={st.played - st.won}
                        sets={`${tally.get(st.teamId)?.sw ?? 0}-${tally.get(st.teamId)?.sl ?? 0}`}
                        games={`${tally.get(st.teamId)?.gw ?? 0}-${tally.get(st.teamId)?.gl ?? 0}`}
                        qualified={i < 2 && st.played > 0}
                      />
                    </Pressable>
                  )
                })}
                <View style={styles.gridWrap}>
                  <PoolGrid
                    title={`Poule ${pool.name}`}
                    info="Résultats croisés"
                    teams={pool.standings.map((st) => ({
                      id: st.teamId,
                      label: name.get(st.teamId) ?? '',
                    }))}
                    result={(r, c) => crossScore(pool, r, c)}
                  />
                </View>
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
                        {[
                          m.status === 'IN_PROGRESS'
                            ? '● En jeu'
                            : m.scheduledAt
                              ? new Date(m.scheduledAt).toLocaleTimeString('fr-FR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : `Tour ${m.round}`,
                          m.court,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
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
        <Header>
          <Kicker>ÉPREUVE · POULES</Kicker>
          <Title>POULES</Title>
          <Meta>
            {view
              ? `${view.pools.length} poules · ${METHODS[view.method] ?? view.method} · graine ${view.seed}`
              : 'Pas encore générées. Calcule d’abord l’ordre d’entrée dans l’épreuve.'}
          </Meta>
        </Header>

        {view?.pools.map((pool) => {
          const name = new Map(pool.teams.map((t) => [t.teamId, t.label]))
          const reg = new Map(pool.teams.map((t) => [t.teamId, t.registrationId]))
          return (
            <View key={pool.name} style={styles.pool}>
              <SectionTitle>POULE {pool.name}</SectionTitle>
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
  { label: 'Rang', width: 80 },
  { label: 'Paire', flex: 1 },
  { label: 'V', width: 48 },
  { label: 'D', width: 48 },
  { label: 'Sets', width: 74 },
  { label: 'Jeux', width: 84 },
]

const METHODS: Record<string, string> = {
  serpentine: 'serpentin',
  byRank: 'tirage par rang',
  draw: 'tirage au sort',
  manual: 'placement manuel',
}

const styles = StyleSheet.create({
  gridWrap: { padding: 32 },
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
  pool: { gap: 0 },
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
})

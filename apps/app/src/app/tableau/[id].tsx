import { Button, Choices, colors, fonts, rules } from '@padelja/design-system'
import type { DrawMatch, DrawView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk } from '@/components/Desk'
import { formatScore, ScoreEntry } from '@/components/ScoreEntry'
import { ShareButton } from '@/components/ShareButton'
import {
  EventSwitch,
  eventShortLabel,
  PageHeader,
  useDesktop,
  useTournamentDetail,
} from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { confirm } from '@/lib/confirm'
import { useLive } from '@/lib/live'

type Format = 'TMC' | 'TDL' | 'TEE'
const FORMATS: { value: Format; label: string }[] = [
  { value: 'TMC', label: 'Multi-chances' },
  { value: 'TDL', label: 'Élimination' },
  { value: 'TEE', label: 'Entrées échelonnées' },
]

function resultLabel(m: DrawMatch) {
  if (m.status === 'FINISHED') return formatScore(m.score)
  if (m.status === 'WALKOVER') return `${formatScore(m.score)} ${m.walkover ?? 'W.O.'}`.trim()
  if (m.status === 'READY') return 'à jouer'
  return m.status === 'NOT_PLAYED' && m.teamAId && m.teamBId ? 'non disputé' : ''
}

/** Tableau d'une épreuve : génération, matchs par tour, saisie du score, rangs fixés. */
export default function DrawScreen() {
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const [view, setView] = useState<DrawView | null>(null)
  const [format, setFormat] = useState<Format>('TMC')
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const desktop = useDesktop()
  const tournament = useTournamentDetail(desktop ? tournamentId : undefined)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/draw', {
      params: { path: { tournamentId, eventId: id } },
    })
    setView(res.data ?? null)
  }, [tournamentId, id])

  useEffect(() => {
    load()
  }, [load])
  // Scores saisis sur un autre appareil
  useLive(tournamentId, 'ja', load)

  async function generate(confirmed = false) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw', {
      params: { path: { tournamentId, eventId: id } },
      body: { format, confirm: confirmed },
    })
    const err = res.error as { code?: string; message?: string } | undefined
    // Format qui ne garantit pas le minimum de matchs du règlement : le JAP confirme explicitement
    if (err?.code === 'FORMAT_NOT_COMPLIANT') {
      if (await confirm('Format non conforme', err.message ?? '')) return generate(true)
      return setError(err.message ?? null)
    }
    if (res.data) {
      setView(res.data)
      setError(null)
    } else setError(errorMessage(res.error))
  }

  // Tours affichés dans l'ordre, chaque bloc « tour · section »
  const groups = new Map<string, DrawMatch[]>()
  for (const m of view?.matches ?? []) {
    const key = `${m.round}|${m.label}`
    groups.set(key, [...(groups.get(key) ?? []), m])
  }

  const tools = (
    <>
      {view?.places.length ? (
        <>
          <Text style={styles.section}>RANGS FIXÉS</Text>
          {view.places.map((p) => (
            <View key={p.teamId} style={styles.row}>
              <Text style={styles.big}>{p.place}</Text>
              <Text style={[styles.name, styles.grow]}>{p.label}</Text>
            </View>
          ))}
        </>
      ) : null}

      <Text style={styles.section}>{view ? 'RÉGÉNÉRER' : 'GÉNÉRER'}</Text>
      <Choices options={FORMATS} value={format} onChange={setFormat} />
      <Text style={styles.meta}>
        Têtes de série et exempts placés selon l’ordre d’entrée. Impossible dès qu’un match est
        joué.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={view ? 'Régénérer le tableau' : 'Générer le tableau'}
        arrow
        onPress={generate}
      />
      {view ? (
        <Button
          label="Placement manuel des paires"
          variant="contour"
          onPress={() => router.push({ pathname: '/placement/[id]', params: { id, tournamentId } })}
        />
      ) : null}
      {view ? (
        <ShareButton
          tournamentId={tournamentId}
          kind="draw"
          eventId={id}
          label="Partager le tableau"
        />
      ) : null}
      {view ? (
        <Button
          label="Tirage au sort en direct"
          variant="contour"
          onPress={() => router.push({ pathname: '/tirage/[id]', params: { id, tournamentId } })}
        />
      ) : null}
    </>
  )

  if (desktop) {
    const event = tournament?.events.find((e) => e.id === id)
    return (
      <ScrollView style={styles.page}>
        <PageHeader
          kicker={[
            event ? eventShortLabel(event) : 'Épreuve',
            view ? `${view.format} de ${view.size}` : 'à générer',
          ].join(' · ')}
          title="Tableau"
        >
          {tournament ? (
            <EventSwitch
              events={tournament.events}
              current={id}
              href={(e) => ({ pathname: '/tableau/[id]', params: { id: e, tournamentId } })}
            />
          ) : null}
          {view ? (
            <DeskButton
              label="Imprimer"
              tone="contour"
              onPress={() =>
                router.push({ pathname: '/impression/[id]', params: { id, tournamentId } })
              }
            />
          ) : null}
        </PageHeader>
        <ScrollView horizontal>
          <View style={styles.bracket}>
            {[...groups].map(([key, matches]) => (
              <View key={key} style={styles.round}>
                <Text style={styles.roundTitle}>{key.split('|')[1]}</Text>
                <View style={styles.roundBody}>
                  {matches.map((m) => {
                    const playable = !!m.teamAId && !!m.teamBId
                    const team = (label: string | null, teamId: string | null) => (
                      <Text
                        style={[
                          styles.cardTeam,
                          !teamId && styles.cardTeamEmpty,
                          !!m.winnerId && m.winnerId === teamId && styles.cardWinner,
                        ]}
                        numberOfLines={1}
                      >
                        {label ?? (m.status === 'NOT_PLAYED' ? 'Exempt' : 'À venir')}
                      </Text>
                    )
                    return (
                      <View key={m.id}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={!playable}
                          onPress={() => setOpen(open === m.id ? null : m.id)}
                          style={({ hovered }) => [
                            styles.card,
                            hovered && playable && styles.cardHover,
                          ]}
                        >
                          <View style={styles.cardHead}>
                            <Text style={desk.label}>
                              {m.status === 'IN_PROGRESS' ? '● En jeu' : `Match ${m.order + 1}`}
                            </Text>
                            <Text style={desk.label}>{resultLabel(m)}</Text>
                          </View>
                          <View style={styles.cardRow}>{team(m.teamA, m.teamAId)}</View>
                          <View style={[styles.cardRow, styles.cardRowLast]}>
                            {team(m.teamB, m.teamBId)}
                          </View>
                        </Pressable>
                        {open === m.id && playable ? (
                          <ScoreEntry
                            tournamentId={tournamentId}
                            match={m}
                            format={view?.matchFormat}
                            teamA={m.teamA ?? ''}
                            teamB={m.teamB ?? ''}
                            onSaved={() => {
                              setOpen(null)
                              load()
                            }}
                          />
                        ) : null}
                      </View>
                    )
                  })}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={styles.deskTools}>{tools}</View>
      </ScrollView>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>ÉPREUVE · TABLEAU</Text>
          <Text style={styles.title}>TABLEAU</Text>
          <Text style={styles.meta}>
            {view
              ? `${view.format} de ${view.size} · graine ${view.seed}`
              : 'Pas encore généré. Calcule d’abord l’ordre d’entrée dans l’épreuve.'}
          </Text>
        </View>

        {[...groups].map(([key, matches]) => (
          <View key={key}>
            <Text style={styles.section}>
              TOUR {key.split('|')[0]} · {key.split('|')[1]?.toUpperCase()}
            </Text>
            {matches.map((m) => {
              const playable = !!m.teamAId && !!m.teamBId
              return (
                <View key={m.id}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!playable}
                    onPress={() => setOpen(open === m.id ? null : m.id)}
                    style={styles.row}
                  >
                    <View style={styles.grow}>
                      <Text
                        style={[
                          styles.name,
                          m.winnerId && m.winnerId === m.teamAId && styles.winner,
                        ]}
                      >
                        {m.teamA ?? (m.status === 'NOT_PLAYED' ? 'Exempt' : '…')}
                      </Text>
                      <Text
                        style={[
                          styles.name,
                          m.winnerId && m.winnerId === m.teamBId && styles.winner,
                        ]}
                      >
                        {m.teamB ?? (m.status === 'NOT_PLAYED' ? 'Exempt' : '…')}
                      </Text>
                    </View>
                    <Text style={styles.score}>{resultLabel(m)}</Text>
                  </Pressable>
                  {open === m.id && playable ? (
                    <ScoreEntry
                      tournamentId={tournamentId}
                      match={m}
                      format={view?.matchFormat}
                      teamA={m.teamA ?? ''}
                      teamB={m.teamB ?? ''}
                      onSaved={() => {
                        setOpen(null)
                        load()
                      }}
                    />
                  ) : null}
                </View>
              )
            })}
          </View>
        ))}

        {tools}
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

const styles = StyleSheet.create({
  bracket: { flexDirection: 'row', minHeight: 640 },
  round: { width: 400, borderRightWidth: 1.5, borderColor: colors.encre },
  roundTitle: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  roundBody: { flex: 1, justifyContent: 'space-around', padding: 28, gap: 28 },
  card: { borderWidth: 1.5, borderColor: colors.encre, backgroundColor: colors.blanc },
  cardHover: { borderColor: colors.piste },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.papier,
  },
  cardRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.grisFond,
  },
  cardRowLast: { borderBottomWidth: 0 },
  cardTeam: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  cardWinner: { color: colors.piste },
  cardTeamEmpty: {
    fontFamily: fonts.monoMedium,
    fontSize: 15,
    color: colors.grisTexte,
    textTransform: 'none',
  },
  deskTools: {
    padding: 32,
    gap: 12,
    maxWidth: 760,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
  grow: { flex: 1 },
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  winner: { fontFamily: fonts.monoBold, color: colors.piste },
  score: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
  big: { fontFamily: fonts.display, fontSize: 22, color: colors.encre, width: 36 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

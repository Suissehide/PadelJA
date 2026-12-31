import {
  Button,
  Choices,
  colors,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
  rules,
  SectionTitle,
  Title,
  useToastError,
} from '@padelja/design-system'
import type { DrawMatch, DrawView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskButton } from '@/components/Desk'
import { DrawBracket } from '@/components/DrawBracket'
import { RoundFormats } from '@/components/RoundFormats'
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
import { tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'

type Format = 'TMC' | 'TDL' | 'TEE'
const FORMATS: { value: Format; label: string }[] = [
  {
    value: 'TMC',
    get label() {
      return tr('tableau.multiChances')
    },
  },
  {
    value: 'TDL',
    get label() {
      return tr('tableau.elimination')
    },
  },
  {
    value: 'TEE',
    get label() {
      return tr('tableau.entreesEchelonnees')
    },
  },
]

function resultLabel(m: DrawMatch) {
  if (m.status === 'FINISHED') return formatScore(m.score)
  if (m.status === 'WALKOVER')
    return `${formatScore(m.score)} ${tr.label(m.walkover) || 'W.O.'}`.trim()
  if (m.status === 'READY') return tr('public.toPlay')
  return m.status === 'NOT_PLAYED' && m.teamAId && m.teamBId ? tr('ja.nonDispute') : ''
}

/** Tableau d'une épreuve : génération, matchs par tour, saisie du score, rangs fixés. */
export default function DrawScreen() {
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const [view, setView] = useState<DrawView | null>(null)
  const [format, setFormat] = useState<Format>('TMC')
  const [open, setOpen] = useState<string | null>(null)
  const [, setError] = useToastError()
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
      if (await confirm(tr('tableau.formatNonConforme'), tr.label(err.message)))
        return generate(true)
      return setError(errorMessage(err))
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
          <SectionTitle>{tr('tableau.rangsFixes')}</SectionTitle>
          {view.places.map((p) => (
            <ListRow key={p.teamId}>
              <Text style={styles.big}>{p.place}</Text>
              <Text style={[styles.name, styles.grow]}>{tr.label(p.label)}</Text>
            </ListRow>
          ))}
        </>
      ) : null}

      {view?.rounds.length ? (
        <>
          <SectionTitle>{tr('tableau.formatParTour')}</SectionTitle>
          <RoundFormats
            tournamentId={tournamentId}
            eventId={id}
            rounds={view.rounds}
            onSaved={setView}
          />
        </>
      ) : null}

      <SectionTitle>{view ? tr('ja.regenerer') : tr('ja.generer')}</SectionTitle>
      <Choices options={FORMATS} value={format} onChange={setFormat} />
      <Meta>{tr('tableau.tetesSerieExemptsPlaces')}</Meta>
      <Button
        label={view ? tr('tableau.regenererTableau') : tr('tableau.genererTableau')}
        arrow
        onPress={() => generate()}
      />
      {view ? (
        <Button
          label={tr('tableau.placementManuelPaires')}
          variant="contour"
          onPress={() => router.push({ pathname: '/placement/[id]', params: { id, tournamentId } })}
        />
      ) : null}
      {view ? (
        <ShareButton
          tournamentId={tournamentId}
          kind="draw"
          eventId={id}
          label={tr('tableau.partagerTableau')}
        />
      ) : null}
      {view ? (
        <Button
          label={tr('tableau.tirageSortDirect')}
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
            event ? eventShortLabel(event) : tr('ja.epreuve'),
            view
              ? tr('tableau.texte', { format: view.format, n: view.size })
              : tr('tableau.generer'),
          ].join(' · ')}
          title={tr('ja.tableau')}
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
              label={tr('ja.imprimer')}
              tone="contour"
              onPress={() =>
                router.push({ pathname: '/impression/[id]', params: { id, tournamentId } })
              }
            />
          ) : null}
        </PageHeader>
        <DrawBracket
          matches={view?.matches ?? []}
          onPress={(m) => setOpen(open === m.id ? null : m.id)}
          below={(m) =>
            open === m.id ? (
              <ScoreEntry
                tournamentId={tournamentId}
                match={m}
                format={m.matchFormat}
                teamA={m.teamA ?? ''}
                teamB={m.teamB ?? ''}
                onSaved={() => {
                  setOpen(null)
                  load()
                }}
              />
            ) : null
          }
        />
        <View style={styles.deskTools}>{tools}</View>
      </ScrollView>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('tableau.epreuveTableau')}</Kicker>
          <Title>{tr('tableau.tableau')}</Title>
          <Meta>
            {view
              ? tr('tableau.graine', { format: view.format, n: view.size, seed: view.seed })
              : tr('tableau.pasEncoreGenereCalcule')}
          </Meta>
        </Header>

        {[...groups].map(([key, matches]) => (
          <View key={key}>
            <SectionTitle>
              {tr('tableau.tour', {
                round: key.split('|')[0],
                name: key.split('|')[1]?.toUpperCase(),
              })}
            </SectionTitle>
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
                        {m.teamA ?? (m.status === 'NOT_PLAYED' ? tr('public.bye') : '…')}
                      </Text>
                      <Text
                        style={[
                          styles.name,
                          m.winnerId && m.winnerId === m.teamBId && styles.winner,
                        ]}
                      >
                        {m.teamB ?? (m.status === 'NOT_PLAYED' ? tr('public.bye') : '…')}
                      </Text>
                    </View>
                    <Text style={styles.score}>{resultLabel(m)}</Text>
                  </Pressable>
                  {open === m.id && playable ? (
                    <ScoreEntry
                      tournamentId={tournamentId}
                      match={m}
                      format={m.matchFormat}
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
        <BackButton
          label={tr('ja.retourEpreuve')}
          onPress={() =>
            router.replace({ pathname: '/epreuve/[id]', params: { id, tournamentId } })
          }
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  deskTools: {
    padding: 32,
    gap: 12,
    maxWidth: 760,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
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
})

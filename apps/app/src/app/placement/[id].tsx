import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  useToastError,
} from '@padelja/design-system'
import type { DrawMoveResult } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'
import { isQueued } from '@/lib/offline'

type Pick = { slot: number } | { teamId: string } | null
type Move = { slot: number; with?: number; teamId?: string }
type Log = {
  id: string
  kind: 'move' | 'undo'
  summary: string
  userName: string | null
  createdAt: string
}
const uuid = () => globalThis.crypto.randomUUID()

/**
 * Placement manuel (PJA-88) : toucher une place puis une autre pour échanger, ou une paire non placée
 * puis une place. Avertissements (tête de série hors zone, exempt supprimé), confirmation si un match est lancé.
 */
export default function PlacementScreen() {
  const desktop = useDesktop()
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const path = { tournamentId, eventId: id }
  const [data, setData] = useState<DrawMoveResult | null>(null)
  const [log, setLog] = useState<Log[]>([])
  const [pick, setPick] = useState<Pick>(null)
  const [pending, setPending] = useState<Move | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [, setError] = useToastError()

  const load = useCallback(async () => {
    const p = { params: { path: { tournamentId, eventId: id } } }
    const [res, moves] = await Promise.all([
      api.GET('/tournaments/{tournamentId}/events/{eventId}/draw/placement', p),
      api.GET('/tournaments/{tournamentId}/events/{eventId}/draw/moves', p),
    ])
    if (res.data) setData(res.data)
    else setError(errorMessage(res.error))
    if (moves.data) setLog(moves.data)
  }, [tournamentId, id])
  useEffect(() => {
    load()
  }, [load])
  useLive(tournamentId, 'ja', load)

  function after(res: { data?: DrawMoveResult; error?: unknown }, move?: Move) {
    setPick(null)
    if (isQueued(res.data)) {
      setError(null)
      setWarnings([tr('placement.horsLigneDeplacementEnregistre')])
      return
    }
    if (res.data) {
      setData(res.data)
      setWarnings(res.data.warnings)
      setError(null)
      setPending(null)
      load()
      return
    }
    const code = (res.error as { code?: string } | undefined)?.code
    if (code === 'MATCH_STARTED' && move) setPending(move)
    setError(errorMessage(res.error as never))
  }
  async function send(move: Move, confirm = false) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/move', {
      params: { path },
      body: { operationId: uuid(), ...move, ...(confirm && { confirm: true }) },
    })
    after(res, move)
  }
  async function undo() {
    after(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/undo', {
        params: { path },
        body: { operationId: uuid() },
      }),
    )
  }
  function tapSlot(slot: number) {
    if (!pick) return setPick({ slot })
    if ('teamId' in pick) return send({ slot, teamId: pick.teamId })
    if (pick.slot === slot) return setPick(null)
    send({ slot: pick.slot, with: slot })
  }
  const selected = (slot: number) => !!pick && 'slot' in pick && pick.slot === slot

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {tr('placement.tableauPlacementManuel')}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('placement.placerPaires')}</Title>
          <Meta>{tr('placement.touchePlacePuisAutre')}</Meta>
        </Header>
        <DeskBody desktop={desktop}>
          {pending ? (
            <Button
              label={tr('placement.confirmerDeplacementMalgreMatch')}
              onPress={() => send(pending, true)}
            />
          ) : null}
          {warnings.map((w) => (
            <Text key={w} style={styles.warning}>
              {w}
            </Text>
          ))}

          {data?.unplaced.length ? (
            <>
              <Text style={styles.section}>{tr('placement.placer')}</Text>
              {data.unplaced.map((u) => (
                <Pressable
                  key={u.teamId}
                  accessibilityRole="button"
                  onPress={() => setPick({ teamId: u.teamId })}
                  style={[
                    styles.slot,
                    pick && 'teamId' in pick && pick.teamId === u.teamId ? styles.selected : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.name,
                      pick && 'teamId' in pick && pick.teamId === u.teamId ? styles.onDark : null,
                    ]}
                  >
                    {tr.label(u.label)}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}

          <Text style={styles.section}>
            {tr('placement.tableauPlaces', { n: data?.slots.length ?? '…' })}
          </Text>
          {data?.slots.map((s) => (
            <Pressable
              key={s.slot}
              accessibilityRole="button"
              accessibilityLabel={tr('placement.place', {
                slot: s.slot + 1,
                content: tr.label(s.label) || tr('ja.exempt'),
              })}
              onPress={() => tapSlot(s.slot)}
              style={[
                styles.slot,
                s.slot % 2 ? styles.pairEnd : null,
                selected(s.slot) ? styles.selected : null,
              ]}
            >
              <Text style={[styles.num, selected(s.slot) ? styles.onDark : null]}>
                {String(s.slot + 1).padStart(2, '0')}
              </Text>
              <Text
                style={[
                  styles.name,
                  s.teamId ? null : styles.bye,
                  selected(s.slot) ? styles.onDark : null,
                ]}
              >
                {tr.label(s.label) || tr('ja.exempt')}
              </Text>
            </Pressable>
          ))}

          <View style={styles.inline}>
            <Button
              label={tr('placement.annulerDernierDeplacement')}
              variant="contour"
              onPress={undo}
              disabled={!log.length}
            />
            <BackButton
              label={tr('ja.retourTableau')}
              onPress={() =>
                router.replace({ pathname: '/tableau/[id]', params: { id, tournamentId } })
              }
            />
          </View>

          <Text style={styles.section}>{tr('placement.journalDeplacements')}</Text>
          {log.length ? null : <Meta>{tr('placement.aucunDeplacement')}</Meta>}
          {log.map((l) => (
            <Meta key={l.id}>
              {new Date(l.createdAt).toLocaleString(localeTag(), {
                dateStyle: 'short',
                timeStyle: 'short',
              })}{' '}
              · {l.userName ?? '—'} · {l.summary}
            </Meta>
          ))}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 8, maxWidth: 720, width: '100%' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  slot: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
  },
  pairEnd: { marginBottom: 8 },
  selected: { backgroundColor: colors.encre },
  onDark: { color: colors.papier },
  num: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte },
  name: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre, flexShrink: 1 },
  bye: { color: colors.grisTexte, fontStyle: 'italic' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  warning: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    color: colors.encre,
    backgroundColor: colors.papier,
    borderLeftWidth: 4,
    borderColor: colors.alerte,
    paddingLeft: 8,
  },
})

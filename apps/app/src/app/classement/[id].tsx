import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
  TextLink,
  Title,
  useToast,
  useToastError,
} from '@padelja/design-system'
import type { ScheduleView, TournamentDetail, TournamentRanking } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk } from '@/components/Desk'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

const PLAYED = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED'])
const rank = (from: number, to: number) => (from === to ? `${from}` : `${from}-${to}`)

/** Classement final par épreuve, contrôles bloquants, export MOJA (id = tournoi). */
export default function RankingScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<TournamentRanking | null>(null)
  const [, setError] = useToastError()
  const toast = useToast()
  const [tournament, setTournament] = useState<TournamentDetail | null>(null)
  const [matches, setMatches] = useState<ScheduleView['matches']>([])
  const code = tournament?.code ?? null
  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}', { params: { path: { tournamentId: id } } })
      .then((res) => setTournament(res.data ?? null))
    api
      .GET('/tournaments/{tournamentId}/schedule', { params: { path: { tournamentId: id } } })
      .then((res) => setMatches(res.data?.matches ?? []))
  }, [id])

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/ranking', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setData(res.data)
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  async function exportFile() {
    const res = await api.POST('/tournaments/{tournamentId}/ranking/export', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    const { fileName, content } = res.data
    if (Platform.OS === 'web') {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
      a.download = fileName
      a.click()
    } else {
      // ponytail: partage du texte CSV ; fichier joint via expo-sharing si MOJA l'exige depuis le téléphone
      await Share.share({ title: fileName, message: content })
    }
    toast.success(
      Platform.OS === 'web'
        ? `Fichier ${fileName} téléchargé.`
        : `Fichier ${fileName} prêt à importer dans MOJA.`,
    )
    load()
  }

  const blocked = data?.events.some((e) => e.problems.length) ?? true

  if (desktop) {
    const players = data?.events.flatMap((e) => e.rows.flatMap((r) => r.players)) ?? []
    const unlicensed = players.filter((p) => !/^\d+$/.test(p.licence)).length
    const played = matches.filter((m) => PLAYED.has(m.status)).length
    const problems = data?.events.flatMap((e) => e.problems.map((p) => `${e.label} : ${p}`)) ?? []
    const checks = [
      {
        title: 'Licences vérifiées',
        ok: players.length > 0 && !unlicensed,
        detail: unlicensed
          ? `${unlicensed} joueur${unlicensed > 1 ? 's' : ''} sans licence FFT`
          : `${players.length} joueurs, tous licenciés`,
      },
      {
        title: 'Scores saisis',
        ok: matches.length > 0 && played === matches.length,
        detail: `${played} match${played > 1 ? 's' : ''} sur ${matches.length}, ${matches.length - played} restant${matches.length - played > 1 ? 's' : ''}`,
      },
      {
        title: 'Tournoi terminé',
        ok: tournament?.status === 'FINISHED',
        detail:
          tournament?.status === 'FINISHED'
            ? 'Clôturé, les résultats ne bougent plus'
            : 'À passer « Terminé » après la dernière finale',
      },
      {
        title: 'Classement final par épreuve',
        ok: !!data && !problems.length,
        detail: problems[0] ?? 'Rangs et points calculés pour chaque paire',
      },
      {
        title: 'Juge-arbitre et homologation',
        ok: !!tournament?.homologationNumber,
        detail: tournament?.homologationNumber
          ? `Tournoi n° ${tournament.homologationNumber}`
          : 'N° d’homologation à saisir dans les paramètres du tournoi',
      },
    ]
    const ok = checks.filter((c) => c.ok).length
    return (
      <View style={styles.page}>
        <PageHeader kicker="Transmission des résultats à la FFT" title="Export MOJA">
          <Text style={styles.count}>
            {ok}/{checks.length}
          </Text>
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            {checks.map((c) => (
              <View key={c.title} style={styles.check}>
                <Text style={[styles.mark, !c.ok && styles.markTodo]}>{c.ok ? 'OK' : '—'}</Text>
                <View style={styles.checkText}>
                  <Text style={desk.h2}>{c.title}</Text>
                  <Text style={desk.body}>{c.detail}</Text>
                </View>
              </View>
            ))}
            {data?.events.map((e) => (
              <View key={e.eventId} style={styles.deskEvent}>
                <View style={styles.eventHead}>
                  <Text style={[desk.label, styles.grow]}>
                    Classement {e.label} · {e.pairs} paires
                  </Text>
                  {code && !e.problems.length && e.rows.length ? (
                    <DeskButton
                      label="Visuel podium"
                      tone="contour"
                      onPress={() =>
                        router.push({
                          pathname: '/podium/[code]',
                          params: { code, event: e.eventId },
                        })
                      }
                    />
                  ) : null}
                </View>
                {e.rows.map((r) => (
                  <ListRow key={r.teamId}>
                    <Text style={styles.rank}>{rank(r.from, r.to)}</Text>
                    <Text style={styles.name}>{r.players.map((p) => p.lastName).join(' / ')}</Text>
                    <Text style={styles.points}>{r.points} pts</Text>
                  </ListRow>
                ))}
              </View>
            ))}
          </ScrollView>
          <View style={desk.side}>
            <Text style={desk.h2}>Fichier</Text>
            <View style={styles.file}>
              {[
                ['Format', 'MOJA .csv'],
                ['Épreuves', data?.events.map((e) => e.label).join(' · ') ?? '—'],
                ['Matchs', String(matches.length)],
              ].map(([k, v]) => (
                <View key={k} style={styles.fileRow}>
                  <Text style={styles.fileKey}>{k}</Text>
                  <Text style={styles.fileValue}>{v}</Text>
                </View>
              ))}
              <View style={styles.fileRow}>
                <Text style={styles.fileKey}>État</Text>
                <Text style={[styles.fileValue, ok < checks.length && styles.problem]}>
                  {ok === checks.length
                    ? data?.exportedAt
                      ? `Exporté le ${new Date(data.exportedAt).toLocaleDateString('fr-FR')}`
                      : 'Prêt'
                    : `${checks.length - ok} point${checks.length - ok > 1 ? 's' : ''} à régler`}
                </Text>
              </View>
            </View>
            <Text style={desk.body}>
              Le fichier se génère quand tous les points sont réglés. Il s’importe tel quel dans
              MOJA : points par joueur, rang partagé au rang le moins favorable.
            </Text>
            <TextLink
              label="Importer et clôturer dans MOJA : le tuto"
              onPress={() => router.push({ pathname: '/aide/moja', params: { tournamentId: id } })}
            />
            <View style={styles.grow} />
            <DeskButton
              label={data?.exportedAt ? 'Générer à nouveau' : 'Générer le fichier'}
              tone={blocked ? 'contour' : 'piste'}
              onPress={exportFile}
              disabled={blocked}
            />
            {matches.length > played ? (
              <Text
                style={[desk.label, styles.link]}
                onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
              >
                Voir les {matches.length - played} matchs restants
              </Text>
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
          <Kicker style={desktop && deskScreen.kicker}>
            {data?.exportedAt
              ? `EXPORTÉ LE ${new Date(data.exportedAt).toLocaleString('fr-FR')}`
              : 'À RENVOYER À MOJA'}
          </Kicker>
          <Title style={desktop && deskScreen.title}>Classement</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {data?.events.map((e) => (
            <View key={e.eventId} style={styles.section}>
              <Kicker>
                {e.label.toUpperCase()} · {e.pairs} PAIRES
              </Kicker>
              {e.problems.map((p) => (
                <Text key={p} style={styles.problem}>
                  {p}
                </Text>
              ))}
              {code && !e.problems.length && e.rows.length ? (
                <Button
                  label="Visuel podium à partager"
                  variant="contour"
                  onPress={() =>
                    router.push({ pathname: '/podium/[code]', params: { code, event: e.eventId } })
                  }
                />
              ) : null}
              {e.rows.map((r) => (
                <ListRow key={r.teamId}>
                  <Text style={styles.rank}>{rank(r.from, r.to)}</Text>
                  <Text style={styles.name}>{r.players.map((p) => p.lastName).join(' / ')}</Text>
                  <Text style={styles.points}>{r.points} pts</Text>
                </ListRow>
              ))}
            </View>
          ))}
          <Button
            label={data?.exportedAt ? 'Réexporter pour MOJA' : 'Exporter pour MOJA'}
            onPress={exportFile}
            disabled={blocked}
          />
          <Meta>
            Tournoi à passer « Terminé » avant l’export. Points par joueur ; rang partagé = rang le
            moins favorable.
          </Meta>
          <TextLink
            label="Importer et clôturer dans MOJA : le tuto"
            onPress={() => router.push({ pathname: '/aide/moja', params: { tournamentId: id } })}
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  section: { gap: 4, paddingTop: 8 },
  rank: { fontFamily: fonts.display, fontSize: 24, color: colors.encre, width: 56 },
  name: {
    flex: 1,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  points: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  problem: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  grow: { flex: 1 },
  checkText: { flex: 1, gap: 8 },
  count: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76, color: colors.piste },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    minHeight: 110,
    paddingHorizontal: 32,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  mark: { width: 84, fontFamily: fonts.display, fontSize: 48, color: colors.piste },
  markTodo: { color: colors.grisTexte },
  deskEvent: { paddingHorizontal: 32, paddingTop: 24, gap: 4 },
  eventHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  file: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 16,
    gap: 8,
  },
  fileRow: { flexDirection: 'row', gap: 16 },
  fileKey: {
    width: 90,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.grisTexte,
    textTransform: 'uppercase',
  },
  fileValue: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  link: { textAlign: 'center', textDecorationLine: 'underline' },
})

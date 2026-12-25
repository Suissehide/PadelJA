import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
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
import { MojaHelpButton } from '@/components/MojaGuide'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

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
        ? tr('classement.fichierTelecharge', { fileName })
        : tr('classement.fichierPretImporterDans', { fileName }),
    )
    load()
  }

  const blocked = data?.events.some((e) => e.problems.length) ?? true

  if (desktop) {
    const players = data?.events.flatMap((e) => e.rows.flatMap((r) => r.players)) ?? []
    const unlicensed = players.filter((p) => !/^\d+$/.test(p.licence)).length
    const played = matches.filter((m) => PLAYED.has(m.status)).length
    const problems =
      data?.events.flatMap((e) => e.problems.map((p) => `${tr.label(e.label)} : ${tr.label(p)}`)) ??
      []
    const checks = [
      {
        title: tr('classement.licencesVerifiees'),
        ok: players.length > 0 && !unlicensed,
        detail: unlicensed
          ? tr.n('classement.joueurSansLicenceFft', unlicensed)
          : tr('classement.joueursTousLicencies', { n: players.length }),
      },
      {
        title: tr('classement.scoresSaisis'),
        ok: matches.length > 0 && played === matches.length,
        detail: `${tr.n('classement.matchSur', played, { total: matches.length })}, ${tr.n('classement.restant', matches.length - played)}`,
      },
      {
        title: tr('classement.tournoiTermine'),
        ok: tournament?.status === 'FINISHED',
        detail:
          tournament?.status === 'FINISHED'
            ? tr('classement.clotureResultatsNeBougent')
            : tr('classement.passerTermineApresDerniere'),
      },
      {
        title: tr('classement.classementFinalParEpreuve'),
        ok: !!data && !problems.length,
        detail: problems[0] ?? tr('classement.rangsPointsCalculesPour'),
      },
      {
        title: tr('classement.jugeArbitreHomologation'),
        ok: !!tournament?.homologationNumber,
        detail: tournament?.homologationNumber
          ? tr('classement.tournoi', { value: tournament.homologationNumber })
          : tr('classement.homologationSaisirDansParametres'),
      },
    ]
    const ok = checks.filter((c) => c.ok).length
    return (
      <View style={styles.page}>
        <PageHeader kicker={tr('classement.transmissionResultatsFft')} title={tr('ja.exportMoja')}>
          <MojaHelpButton tournamentId={id} header />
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
                    {tr('classement.classementPaires', {
                      label: tr.label(e.label),
                      pairs: e.pairs,
                    })}
                  </Text>
                  {code && !e.problems.length && e.rows.length ? (
                    <DeskButton
                      label={tr('classement.visuelPodium')}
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
                    <Text style={styles.points}>{tr('classement.pts', { points: r.points })}</Text>
                  </ListRow>
                ))}
              </View>
            ))}
          </ScrollView>
          <View style={desk.side}>
            <Text style={desk.h2}>{tr('classement.fichier')}</Text>
            <View style={styles.file}>
              {[
                [tr('ja.format'), 'MOJA .csv'],
                [
                  tr('public.before.events'),
                  data?.events.map((e) => tr.label(e.label)).join(' · ') ?? '—',
                ],
                [tr('ja.matchs'), String(matches.length)],
              ].map(([k, v]) => (
                <View key={k} style={styles.fileRow}>
                  <Text style={styles.fileKey}>{k}</Text>
                  <Text style={styles.fileValue}>{v}</Text>
                </View>
              ))}
              <View style={styles.fileRow}>
                <Text style={styles.fileKey}>{tr('ja.etat')}</Text>
                <Text style={[styles.fileValue, ok < checks.length && styles.problem]}>
                  {ok === checks.length
                    ? data?.exportedAt
                      ? tr('classement.exporte', {
                          value: new Date(data.exportedAt).toLocaleDateString(localeTag()),
                        })
                      : tr('ja.pret')
                    : tr.n('classement.pointRegler', checks.length - ok)}
                </Text>
              </View>
            </View>
            <Text style={desk.body}>{tr('classement.fichierSeGenereQuand')}</Text>
            <View style={styles.grow} />
            <DeskButton
              label={data?.exportedAt ? tr('classement.genererNouveau') : tr('ja.genererFichier')}
              tone={blocked ? 'contour' : 'piste'}
              onPress={exportFile}
              disabled={blocked}
            />
            {matches.length > played ? (
              <Text
                style={[desk.label, styles.link]}
                onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
              >
                {tr('classement.voirMatchsRestants', { played: matches.length - played })}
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
              ? tr('classement.exporte2', {
                  value: new Date(data.exportedAt).toLocaleString(localeTag()),
                })
              : tr('classement.renvoyerMoja')}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('player.ranking')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          <MojaHelpButton tournamentId={id} />
          {data?.events.map((e) => (
            <View key={e.eventId} style={styles.section}>
              <Kicker>
                {tr('classement.paires', { name: tr.label(e.label).toUpperCase(), pairs: e.pairs })}
              </Kicker>
              {e.problems.map((p) => (
                <Text key={p} style={styles.problem}>
                  {p}
                </Text>
              ))}
              {code && !e.problems.length && e.rows.length ? (
                <Button
                  label={tr('classement.visuelPodiumPartager')}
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
                  <Text style={styles.points}>{tr('classement.pts', { points: r.points })}</Text>
                </ListRow>
              ))}
            </View>
          ))}
          <Button
            label={
              data?.exportedAt
                ? tr('classement.reexporterPourMoja')
                : tr('classement.exporterPourMoja')
            }
            onPress={exportFile}
            disabled={blocked}
          />
          <Meta>{tr('classement.tournoiPasserTermineAvant')}</Meta>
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

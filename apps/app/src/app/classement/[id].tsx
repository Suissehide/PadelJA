import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { TournamentRanking } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

const rank = (from: number, to: number) => (from === to ? `${from}` : `${from}-${to}`)

/** Classement final par épreuve, contrôles bloquants, export MOJA (id = tournoi). */
export default function RankingScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<TournamentRanking | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}', { params: { path: { tournamentId: id } } })
      .then((res) => setCode(res.data?.code ?? null))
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
    setDone(fileName)
    load()
  }

  const blocked = data?.events.some((e) => e.problems.length) ?? true
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {data?.exportedAt
              ? `EXPORTÉ LE ${new Date(data.exportedAt).toLocaleString('fr-FR')}`
              : 'À RENVOYER À MOJA'}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Classement</Text>
        </View>
        <DeskBody desktop={desktop}>
          {data?.events.map((e) => (
            <View key={e.eventId} style={styles.section}>
              <Text style={styles.kicker}>
                {e.label.toUpperCase()} · {e.pairs} PAIRES
              </Text>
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
                <View key={r.teamId} style={styles.row}>
                  <Text style={styles.rank}>{rank(r.from, r.to)}</Text>
                  <Text style={styles.name}>{r.players.map((p) => p.lastName).join(' / ')}</Text>
                  <Text style={styles.points}>{r.points} pts</Text>
                </View>
              ))}
            </View>
          ))}
          {error ? <Text style={styles.problem}>{error}</Text> : null}
          {done ? <Text style={styles.meta}>Fichier {done} prêt à importer dans MOJA.</Text> : null}
          <Button
            label={data?.exportedAt ? 'Réexporter pour MOJA' : 'Exporter pour MOJA'}
            onPress={exportFile}
            disabled={blocked}
          />
          <Text style={styles.meta}>
            Tournoi à passer « Terminé » avant l’export. Points par joueur ; rang partagé = rang le
            moins favorable.
          </Text>
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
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
  section: { gap: 4, paddingTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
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
  meta: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
})

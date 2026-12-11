import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { DrawView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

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
  const [confirmReseed, setConfirmReseed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/draw', {
      params: { path: { tournamentId, eventId: id } },
    })
    if (res.data) setView(res.data)
    else setError(errorMessage(res.error))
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

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            TABLEAU · TIRAGE EN DIRECT
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Tirage au sort</Text>
          <Text style={styles.meta}>
            Graine {view?.seed ?? '…'} · le tableau est identique à un tirage non animé avec cette
            graine.
          </Text>
        </View>
        <DeskBody desktop={desktop}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!r ? (
            <>
              <Text style={styles.meta}>
                Les spectateurs (page publique et TV) ne voient plus le tableau, puis chaque paire
                apparaît à ton geste.
              </Text>
              <Button label="Lancer le tirage en direct" onPress={() => act('start')} />
            </>
          ) : (
            <>
              <View style={styles.stage}>
                <Text style={styles.count}>
                  {r.shown} / {r.total}
                </Text>
                <Text style={styles.big} numberOfLines={2}>
                  {last ? last.label : 'Prêt'}
                </Text>
                {last ? (
                  <Text style={styles.onDark}>
                    Place {last.slot}
                    {last.weight !== null ? ` · poids ${last.weight}` : ''}
                  </Text>
                ) : null}
              </View>
              {r.shown < r.total ? (
                <View style={styles.row}>
                  <Button label="Révéler la paire suivante" onPress={() => act('next')} />
                  <Button
                    label={`Révéler le chapeau ${pot}`}
                    variant="contour"
                    onPress={() => act('pot')}
                  />
                  <Button label="Tout révéler" variant="discret" onPress={() => act('all')} />
                </View>
              ) : (
                <Button label="Terminer : tableau visible de tous" onPress={() => act('stop')} />
              )}
              <Text style={styles.section}>PAIRES RÉVÉLÉES</Text>
              {r.teams.map((t, i) => (
                <Text key={t.teamId} style={styles.line}>
                  {String(i + 1).padStart(2, '0')} · {t.label} · place {t.slot}
                  {t.weight !== null ? ` · poids ${t.weight}` : ''}
                </Text>
              ))}
            </>
          )}
          <Text style={styles.section}>RELANCE</Text>
          {confirmReseed ? (
            <View style={styles.row}>
              <Text style={styles.meta}>
                Nouvelle graine, ancienne graine gardée au journal. Sûr ?
              </Text>
              <Button label="Relancer le tirage" onPress={reseed} />
              <Button label="Annuler" variant="discret" onPress={() => setConfirmReseed(false)} />
            </View>
          ) : (
            <Button
              label="Relancer le tirage (avant publication)"
              variant="contour"
              onPress={() => setConfirmReseed(true)}
            />
          )}
          <Button
            label="Retour au tableau"
            variant="discret"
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
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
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
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

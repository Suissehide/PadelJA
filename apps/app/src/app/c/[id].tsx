import {
  BottomNav,
  Button,
  colors,
  ErrorText,
  fonts,
  Kicker,
  Label,
  Meta,
  NextMatchCard,
  ResultRow,
  Title,
  useToastError,
} from '@padelja/design-system'
import type { PublicConvocation } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { desk } from '@/components/Desk'
import { PublicBand, usePublicLive } from '@/components/PublicBand'
import { useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { hourMinute, useT } from '@/lib/i18n'
import { useLive } from '@/lib/live'
import { pairSubscription, subscribePush, unsubscribePush } from '@/lib/push'

/**
 * Page « ma paire » (lien de la convocation, sans compte) : prochain match, piste, heure et adversaires
 * mis à jour en direct, puis les matchs déjà joués. L'ouverture vaut accusé de lecture.
 */
export default function MaPairePage() {
  const t = useT()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [c, setC] = useState<PublicConvocation | null>(null)
  const [, setError] = useToastError()
  /** ACCOUNT : l'appareil suit déjà tous les tournois du compte, réglé dans le profil joueur. */
  const [push, setPush] = useState<'OFF' | 'PAIR' | 'ACCOUNT'>('OFF')
  /** Réponse à la convocation (PJA-120), vue du JA en direct. */
  const respond = async (response: 'CONFIRMED' | 'DECLINED') => {
    const res = await api.POST('/public/convocations/{id}/response', {
      params: { path: { id } },
      // Horaire affiché : s'il vient de changer, la réponse est refusée et la page se met à jour
      body: { response, at: c?.next?.scheduledAt },
    })
    if (res.data) return setC(res.data)
    setError(errorMessage(res.error))
    load()
  }
  const [pushInfo, setPushInfo] = useState<string | null>(null)
  const load = useCallback(async () => {
    const res = await api.GET('/public/convocations/{id}', { params: { path: { id } } })
    if (res.data) setC(res.data)
    else setError(errorMessage(res.error))
  }, [id])
  useEffect(() => {
    load()
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(c?.tournamentId, 'public', load)
  useEffect(() => {
    pairSubscription(id).then(setPush)
  }, [id])

  async function togglePush() {
    if (push === 'PAIR') {
      await unsubscribePush(id)
      setPush('OFF')
      return setPushInfo(t('pair.pushOff'))
    }
    const problem = await subscribePush(id)
    setPush(problem ? 'OFF' : 'PAIR')
    setPushInfo(problem ?? t('pair.pushOn'))
  }
  const n = c?.next
  const desktop = useDesktop()
  const { view } = usePublicLive(desktop ? c?.code : undefined)
  const nextTime =
    n?.status === 'IN_PROGRESS'
      ? t('pair.playing')
      : n?.scheduledAt
        ? hourMinute(t, n.scheduledAt)
        : t('pair.tbd')

  if (desktop && c)
    return (
      <ScrollView contentContainerStyle={styles.deskPage}>
        {view ? <PublicBand view={view} tab={null} /> : null}
        <View style={desk.columns}>
          <View style={[desk.main, styles.deskMain]}>
            <Kicker>
              {t('pair.kicker')} · {t.label(c.eventLabel)} · {c.tournament.toUpperCase()}
            </Kicker>
            <Title style={styles.deskTeam}>{c.team}</Title>
            {n ? (
              <NextMatchCard
                kicker={`${n.status === 'IN_PROGRESS' ? `● ${t('pair.playing')}` : t('pair.nextMatch')} · ${t.label(n.label)}`}
                time={nextTime}
                court={n.court?.replace(/^piste\s*/i, 'P')}
                opponent={t('pair.versus', { name: n.opponent ?? t('mine.opponentTbd') })}
                note={n.changed ? t('pair.changed') : t('pair.meet')}
              />
            ) : (
              <Label>{t('pair.noMore')}</Label>
            )}
            {n ? (
              <View style={styles.deskActions}>
                <View style={styles.grow}>
                  <Button
                    label={t(c.response === 'CONFIRMED' ? 'pair.confirmed' : 'pair.confirm')}
                    onPress={() => respond('CONFIRMED')}
                  />
                </View>
                <View style={styles.grow}>
                  <Button
                    label={t(c.response === 'DECLINED' ? 'pair.declined' : 'pair.decline')}
                    variant="contour"
                    onPress={() => respond('DECLINED')}
                  />
                </View>
                {push === 'ACCOUNT' ? null : (
                  <View style={styles.grow}>
                    <Button
                      label={t(push === 'PAIR' ? 'pair.notifyStop' : 'pair.notify')}
                      variant="contour"
                      onPress={togglePush}
                    />
                  </View>
                )}
              </View>
            ) : null}
            {pushInfo ? <Meta>{pushInfo}</Meta> : null}
          </View>
          <View style={desk.side}>
            <Text style={desk.h2}>{t('pair.path')}</Text>
            {c.played.length ? null : <Meta>{t('pair.noPlayed')}</Meta>}
            {c.played.map((p, i) => (
              <ResultRow
                // biome-ignore lint/suspicious/noArrayIndexKey: liste dans l'ordre du jour
                key={i}
                mark={t(p.won ? 'stats.winLetter' : 'stats.lossLetter')}
                win={p.won}
                title={p.opponent ?? ''}
                meta={t.label(p.label)}
                value={p.score}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {c ? (
          <>
            <View style={styles.head}>
              <Text style={styles.kickerPlain}>
                {c.tournament.toUpperCase()} · {t.label(c.eventLabel)}
              </Text>
              <Text style={styles.teamTitle}>{c.team}</Text>
            </View>
            {n ? (
              <View style={styles.hero}>
                <Text style={styles.heroKicker}>
                  {n.status === 'IN_PROGRESS'
                    ? `● ${t('pair.playing').toUpperCase()}`
                    : t('pair.next')}{' '}
                  · {t.label(n.label).toUpperCase()}
                </Text>
                <View style={styles.heroRow}>
                  <Text style={styles.heroTime}>{nextTime}</Text>
                  {n.court ? (
                    <Text style={styles.heroCourt}>{n.court.replace(/^piste\s*/i, 'P')}</Text>
                  ) : null}
                </View>
                <Text style={styles.heroOpp}>× {n.opponent ?? t('mine.opponentTbd')}</Text>
              </View>
            ) : (
              <Text style={[styles.big, styles.pad]}>{t('pair.noMore')}</Text>
            )}
            {n?.scheduledAt ? (
              <Text style={styles.band}>
                {t.date(n.scheduledAt, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                {` · ${t('pair.meetShort')}`}
              </Text>
            ) : null}
            <View style={styles.body}>
              {n?.changed ? <ErrorText>{t('pair.changed')}</ErrorText> : null}
              {n ? (
                <>
                  {c.response ? (
                    <Text style={styles.big}>
                      {t(c.response === 'CONFIRMED' ? 'pair.confirmed' : 'pair.declinedLong')}
                    </Text>
                  ) : null}
                  <View style={styles.answers}>
                    <Button
                      label={t('pair.confirm')}
                      variant={c.response === 'CONFIRMED' ? 'noir' : 'contour'}
                      onPress={() => respond('CONFIRMED')}
                    />
                    <Button
                      label={t('pair.decline')}
                      variant={c.response === 'DECLINED' ? 'noir' : 'discret'}
                      onPress={() => respond('DECLINED')}
                    />
                  </View>
                </>
              ) : null}
              {c.played.length ? <Text style={styles.section}>{t('pair.path')}</Text> : null}
              {c.played.map((p, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: liste dans l'ordre du jour
                <View key={i} style={styles.row}>
                  <Text style={[styles.result, !p.won && styles.resultLost]}>
                    {t(p.won ? 'stats.winLetter' : 'stats.lossLetter')}
                  </Text>
                  <View style={styles.grow}>
                    <Meta>{t.label(p.label)}</Meta>
                    <Text style={styles.opp}>{p.opponent}</Text>
                  </View>
                  <Text style={styles.score}>{p.score}</Text>
                </View>
              ))}
              {n && push !== 'ACCOUNT' ? (
                <Button
                  label={t(push === 'PAIR' ? 'pair.notifyStop' : 'pair.notifyLong')}
                  variant={push === 'PAIR' ? 'discret' : 'contour'}
                  onPress={togglePush}
                />
              ) : null}
              {pushInfo ? <Meta>{pushInfo}</Meta> : null}
            </View>
            <BottomNav
              items={[t('pair.tab'), t('public.tab.schedule'), t('public.tab.draws')]}
              active={t('pair.tab')}
              onSelect={(label) =>
                label !== t('pair.tab') &&
                router.push({ pathname: '/t/[code]', params: { code: c.code } })
              }
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  deskPage: { flexGrow: 1 },
  deskMain: { padding: 32, gap: 16 },
  deskTeam: { fontSize: 72, lineHeight: 76 },
  deskActions: { flexDirection: 'row', gap: 12 },
  answers: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { paddingBottom: 0, maxWidth: 520, width: '100%', alignSelf: 'center' },
  head: { padding: 20, paddingBottom: 12, gap: 4, borderBottomWidth: 4, borderColor: colors.encre },
  kickerPlain: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  teamTitle: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 48,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  hero: { backgroundColor: colors.piste, padding: 20, gap: 4 },
  heroKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  heroTime: {
    fontFamily: fonts.display,
    fontSize: 104,
    lineHeight: 108,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  heroCourt: { fontFamily: fonts.display, fontSize: 72, lineHeight: 92, color: colors.blanc },
  heroOpp: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  band: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.encre,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    textTransform: 'uppercase',
  },
  body: { padding: 20, gap: 12 },
  pad: { padding: 20 },
  section: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
    marginTop: 8,
  },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, color: colors.encre },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  grow: { flex: 1 },
  result: { fontFamily: fonts.display, fontSize: 36, color: colors.piste, width: 28 },
  resultLost: { color: colors.grisTexte },
  opp: { fontFamily: fonts.display, fontSize: 20, color: colors.encre, textTransform: 'uppercase' },
  score: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
})

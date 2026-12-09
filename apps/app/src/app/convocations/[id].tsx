import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { Convocations, ConvocationTeam } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'
import { openWhatsApp } from '@/lib/whatsapp'

const STATUS = {
  NONE: 'Pas de match programmé',
  TODO: 'À convoquer',
  SENT: 'Envoyée',
  READ: 'Lue',
  STALE: 'Horaire changé : à re-convoquer',
} as const
const time = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** Convocations des paires à leur prochain match : e-mail groupé, WhatsApp par paire, accusé de lecture (id = tournoi). */
export default function ConvocationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [teams, setTeams] = useState<ConvocationTeam[]>([])
  const [sms, setSms] = useState<Convocations['sms'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setTeams(res.data.teams)
    setSms(res.data.sms)
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useLive(id, 'ja', load)

  async function send(teamIds: string[], channel: 'EMAIL' | 'SMS' | 'WHATSAPP') {
    const res = await api.POST('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
      body: { teamIds, channel },
    })
    if (!res.data) return setError(errorMessage(res.error))
    const first = res.data.sent[0]
    if (channel === 'WHATSAPP' && first) await openWhatsApp(first.phone, first.text)
    else if (channel === 'SMS')
      setInfo(
        `${res.data.sent.reduce((n, s) => n + s.sms, 0)} SMS envoyé(s)${res.data.smsIssue === 'NO_CREDITS' ? ' · crédits SMS épuisés, le reste n’est pas parti' : ''}`,
      )
    else setInfo(`${res.data.sent.reduce((n, s) => n + s.emails, 0)} e-mail(s) envoyé(s)`)
    load()
  }

  const pending = teams.filter((t) => t.status === 'TODO' || t.status === 'STALE')
  const todo = pending.filter((t) => t.emails.length)
  const todoSms = pending.filter((t) => t.phone)

  async function toggleCalls() {
    const res = await api.PUT('/tournaments/{tournamentId}/convocations/sms', {
      params: { path: { tournamentId: id } },
      body: { matchCalls: !sms?.matchCalls },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setSms(res.data.sms)
  }
  const sorted = [...teams].sort((a, b) =>
    (a.match?.scheduledAt ?? 'z').localeCompare(b.match?.scheduledAt ?? 'z'),
  )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>
            {teams.filter((t) => t.status === 'READ').length} LUES ·{' '}
            {teams.filter((t) => t.status === 'SENT').length} ENVOYÉES ·{' '}
            {teams.filter((t) => t.status === 'TODO' || t.status === 'STALE').length} À FAIRE
          </Text>
          <Text style={styles.title}>Convocations</Text>
        </View>
        <Button
          label={`Convoquer par e-mail (${todo.length} paire${todo.length > 1 ? 's' : ''})`}
          onPress={() =>
            send(
              todo.map((t) => t.teamId),
              'EMAIL',
            )
          }
          disabled={!todo.length}
        />
        <Button
          label={`Convoquer par SMS (${todoSms.length} paire${todoSms.length > 1 ? 's' : ''})`}
          variant="contour"
          onPress={() =>
            send(
              todoSms.map((t) => t.teamId),
              'SMS',
            )
          }
          disabled={!todoSms.length || !sms?.credits}
        />
        {sms ? (
          <View style={styles.smsRow}>
            <Text style={[styles.meta, styles.grow]}>
              SMS : {sms.credits} crédit{sms.credits > 1 ? 's' : ''} restant
              {sms.credits > 1 ? 's' : ''} · {sms.sent} envoyé{sms.sent > 1 ? 's' : ''} pour ce
              tournoi ({sms.delivered} reçu{sms.delivered > 1 ? 's' : ''}
              {sms.failed ? `, ${sms.failed} en échec` : ''})
            </Text>
            <Button
              label={
                sms.matchCalls ? 'Appel SMS au lancement : oui' : 'Appel SMS au lancement : non'
              }
              variant="discret"
              onPress={toggleCalls}
            />
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {info ? <Text style={styles.meta}>{info}</Text> : null}
        {sorted.map((t) => (
          <View key={t.teamId} style={styles.row}>
            <View style={styles.grow}>
              <Text style={styles.label}>
                {t.eventLabel} · {t.team}
              </Text>
              {t.match ? (
                <Text style={styles.meta}>
                  {time(t.match.scheduledAt)} · {t.match.court ?? 'piste à définir'} ·{' '}
                  {t.match.label}
                  {t.match.opponent ? ` contre ${t.match.opponent}` : ''}
                </Text>
              ) : null}
              <Text
                style={t.status === 'STALE' || t.status === 'TODO' ? styles.error : styles.meta}
              >
                {STATUS[t.status]}
                {t.status === 'TODO' && !t.emails.length ? ' · pas d’e-mail' : ''}
              </Text>
            </View>
            {t.match ? (
              <Button
                label="WhatsApp"
                variant="contour"
                onPress={() => send([t.teamId], 'WHATSAPP')}
              />
            ) : null}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 48, color: colors.encre },
  grow: { flex: 1, gap: 2 },
  smsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.grisFond,
    paddingVertical: 8,
  },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

import {
  Button,
  Card,
  colors,
  Field,
  fonts,
  H2,
  Header,
  Kicker,
  Label,
  Meta,
  Title,
  useToast,
} from '@padelja/design-system'
import type { PublicLeague } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { formatSets, parseSets } from '@/lib/league'

/** Page publique d'une ligue (PJA-75) ; avec ?equipe=jeton, l'équipe saisit et confirme ses résultats. */
export default function PublicLeaguePage() {
  const t = useT()
  const { code, equipe } = useLocalSearchParams<{ code: string; equipe?: string }>()
  const [l, setL] = useState<PublicLeague | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const toast = useToast()

  const load = useCallback(() => {
    api
      .GET('/public/leagues/{code}', { params: { path: { code }, query: { equipe } } })
      .then((res) => (res.data ? setL(res.data) : setMessage(errorMessage(res.error))))
  }, [code, equipe])
  useEffect(load, [load])

  const name = (id: string) => l?.teams.find((x) => x.id === id)?.name ?? id
  async function send(matchId: string, text: string) {
    const sets = parseSets(text)
    if (!sets || !equipe) return toast.error(t('league.badScore'))
    const res = await api.POST('/public/leagues/{code}/results', {
      params: { path: { code } },
      body: { token: equipe, matchId, sets },
    })
    if (!res.data) toast.error(errorMessage(res.error))
    else toast.success(res.data.status === 'CONFIRMED' ? t('league.confirmed') : t('league.sent'))
    load()
  }

  const mine = l?.me ? l.matches.filter((m) => m.a === l.me || m.b === l.me) : []
  const weeks = [...new Set(l?.matches.map((m) => m.week))]
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      {l ? (
        <Head>
          <title>{`${l.name} · ${l.club}`}</title>
        </Head>
      ) : null}
      {l ? (
        <>
          <Header>
            <Kicker>
              {l.club.toUpperCase()}
              {l.level ? ` · ${l.level.toUpperCase()}` : ''} ·{' '}
              {t.n('league.weeks', l.weeks).toUpperCase()}
            </Kicker>
            <Title>{l.name}</Title>
          </Header>
          {l.me ? (
            <>
              <H2>
                {t('league.myMatches')} · {name(l.me).toUpperCase()}
              </H2>
              {mine.map((m) => {
                const pending = m.proposal && m.proposal.by !== l.me
                const value = draft[m.id] ?? (m.proposal ? formatSets(m.proposal.sets) : '')
                return (
                  <Card key={m.id}>
                    <Meta>
                      {t('league.week', { n: m.week })} · {m.date}
                    </Meta>
                    <Label>
                      {name(m.a)} {t('common.versus', { name: name(m.b) })}
                    </Label>
                    {m.sets || m.forfeit ? (
                      <Label>
                        {m.forfeit
                          ? t('league.forfeit', { name: name(m.forfeit) })
                          : formatSets(m.sets)}{' '}
                        · {t('league.validated')}
                      </Label>
                    ) : (
                      <>
                        {m.proposal ? (
                          <Meta>
                            {pending
                              ? t('league.proposed', {
                                  name: name(m.proposal.by),
                                  score: formatSets(m.proposal.sets),
                                })
                              : t('league.youProposed', { score: formatSets(m.proposal.sets) })}
                          </Meta>
                        ) : null}
                        <View style={styles.inline}>
                          <View style={styles.score}>
                            <Field
                              label={t('league.scoreLabel', { name: name(m.a) })}
                              value={value}
                              placeholder="6-4 3-6 7-5"
                              onChangeText={(v) => setDraft({ ...draft, [m.id]: v })}
                            />
                          </View>
                          <Button
                            label={t(pending ? 'common.confirm' : 'league.send')}
                            onPress={() => send(m.id, value)}
                          />
                        </View>
                      </>
                    )}
                  </Card>
                )
              })}
            </>
          ) : null}
          <H2>{t('league.standings')}</H2>
          {l.standings.map((s, i) => (
            <Label key={s.id} style={s.id === l.me && styles.me}>
              {i + 1}. {s.name} · {t('player.points', { n: s.points })} ·{' '}
              {t('mine.record', { won: s.wins, lost: s.losses })} ·{' '}
              {t('league.gamesDiff', { n: `${s.gameDiff >= 0 ? '+' : ''}${s.gameDiff}` })}
              {l.teams.find((x) => x.id === s.id)?.withdrawn ? ` · ${t('league.withdrawn')}` : ''}
            </Label>
          ))}
          <Meta>
            {t(`league.scoring.${l.scoring}`)} · {t('league.tieBreak')}
            {l.closed ? ` ${t('league.closed')}` : ''}
          </Meta>
          <H2>{t('league.calendar')}</H2>
          {weeks.map((w) => (
            <View key={w} style={styles.week}>
              <Meta>
                {t('league.week', { n: w })} · {l.matches.find((m) => m.week === w)?.date}
              </Meta>
              {l.matches
                .filter((m) => m.week === w)
                .map((m) => (
                  <Label key={m.id}>
                    {m.sets
                      ? `${name(m.a)} ${formatSets(m.sets)} ${name(m.b)}`
                      : `${name(m.a)} ${t('common.versus', { name: name(m.b) })}${m.forfeit ? ` · ${t('league.forfeit', { name: name(m.forfeit) })}` : ''}`}
                  </Label>
                ))}
            </View>
          ))}
        </>
      ) : message ? (
        <Text style={styles.message}>{message}</Text>
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  week: { gap: 4 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  score: { width: 220 },
  me: { textDecorationLine: 'underline' },
  message: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
})

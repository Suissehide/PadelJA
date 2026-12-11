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
} from '@padelja/design-system'
import { LEAGUE_SCORING_LABELS, type PublicLeague } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { formatSets, parseSets } from '@/lib/league'

/** Page publique d'une ligue (PJA-75) ; avec ?equipe=jeton, l'équipe saisit et confirme ses résultats. */
export default function PublicLeaguePage() {
  const { code, equipe } = useLocalSearchParams<{ code: string; equipe?: string }>()
  const [l, setL] = useState<PublicLeague | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .GET('/public/leagues/{code}', { params: { path: { code }, query: { equipe } } })
      .then((res) => (res.data ? setL(res.data) : setMessage(errorMessage(res.error))))
  }, [code, equipe])
  useEffect(load, [load])

  const name = (t: string) => l?.teams.find((x) => x.id === t)?.name ?? t
  async function send(matchId: string, text: string) {
    const sets = parseSets(text)
    if (!sets || !equipe) return setMessage('Score illisible : écris par exemple 6-4 3-6 7-5')
    const res = await api.POST('/public/leagues/{code}/results', {
      params: { path: { code } },
      body: { token: equipe, matchId, sets },
    })
    setMessage(
      res.data
        ? res.data.status === 'CONFIRMED'
          ? 'Résultat confirmé, le classement est à jour.'
          : 'Résultat envoyé : l’équipe adverse doit le confirmer.'
        : errorMessage(res.error),
    )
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
              {l.level ? ` · ${l.level.toUpperCase()}` : ''} · {l.weeks} SEMAINES
            </Kicker>
            <Title>{l.name}</Title>
          </Header>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {l.me ? (
            <>
              <H2>MES MATCHS · {name(l.me).toUpperCase()}</H2>
              {mine.map((m) => {
                const pending = m.proposal && m.proposal.by !== l.me
                const value = draft[m.id] ?? (m.proposal ? formatSets(m.proposal.sets) : '')
                return (
                  <Card key={m.id}>
                    <Meta>
                      JOURNÉE {m.week} · {m.date}
                    </Meta>
                    <Label>
                      {name(m.a)} contre {name(m.b)}
                    </Label>
                    {m.sets || m.forfeit ? (
                      <Label>
                        {m.forfeit ? `Forfait ${name(m.forfeit)}` : formatSets(m.sets)} · validé
                      </Label>
                    ) : (
                      <>
                        {m.proposal ? (
                          <Meta>
                            {pending
                              ? `${name(m.proposal.by)} propose ${formatSets(m.proposal.sets)} : confirme ou corrige.`
                              : `Tu as proposé ${formatSets(m.proposal.sets)}, en attente de l’adversaire.`}
                          </Meta>
                        ) : null}
                        <View style={styles.inline}>
                          <View style={styles.score}>
                            <Field
                              label={`Score (${name(m.a)} d’abord)`}
                              value={value}
                              placeholder="6-4 3-6 7-5"
                              onChangeText={(v) => setDraft({ ...draft, [m.id]: v })}
                            />
                          </View>
                          <Button
                            label={pending ? 'Confirmer' : 'Envoyer'}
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
          <H2>CLASSEMENT</H2>
          {l.standings.map((s, i) => (
            <Label key={s.id} style={s.id === l.me && styles.me}>
              {i + 1}. {s.name} · {s.points} pts · {s.wins} V {s.losses} D · jeux{' '}
              {s.gameDiff >= 0 ? '+' : ''}
              {s.gameDiff}
              {l.teams.find((t) => t.id === s.id)?.withdrawn ? ' · retirée' : ''}
            </Label>
          ))}
          <Meta>
            {LEAGUE_SCORING_LABELS[l.scoring]} ; départage : confrontation directe, sets, jeux, jeux
            gagnés.{l.closed ? ' Saison terminée.' : ''}
          </Meta>
          <H2>CALENDRIER ET RÉSULTATS</H2>
          {weeks.map((w) => (
            <View key={w} style={styles.week}>
              <Meta>
                JOURNÉE {w} · {l.matches.find((m) => m.week === w)?.date}
              </Meta>
              {l.matches
                .filter((m) => m.week === w)
                .map((m) => (
                  <Label key={m.id}>
                    {name(m.a)}{' '}
                    {m.sets
                      ? formatSets(m.sets)
                      : m.forfeit
                        ? `forfait ${name(m.forfeit)}`
                        : 'contre'}{' '}
                    {name(m.b)}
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

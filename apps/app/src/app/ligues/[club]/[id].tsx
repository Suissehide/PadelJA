import {
  Button,
  Card,
  colors,
  ErrorText,
  Field,
  fonts,
  H2,
  Header,
  Kicker,
  Label,
  Meta,
  Title,
} from '@padelja/design-system'
import { LEAGUE_SCORING_LABELS, type League } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { formatSets, parseSets } from '@/lib/league'

/** Gestion d'une ligue (PJA-75) : liens personnels à envoyer, corrections et forfaits, classement. */
export default function LeagueAdmin() {
  const { club, id } = useLocalSearchParams<{ club: string; id: string }>()
  const [l, setL] = useState<League | null>(null)
  const [edit, setEdit] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/leagues/{id}', { params: { path: { clubId: club, id } } })
      .then((res) => (res.data ? setL(res.data) : setError(errorMessage(res.error))))
  }, [club, id])
  useEffect(load, [load])

  const name = (t: string) => l?.teams.find((x) => x.id === t)?.name ?? t
  async function save(
    matchId: string,
    body: { sets: { a: number; b: number }[] | null; forfeit: string | null },
  ) {
    const res = await api.PUT('/clubs/{clubId}/leagues/{id}/matches/{matchId}', {
      params: { path: { clubId: club, id, matchId } },
      body,
    })
    if (res.data) setL(res.data)
    else setError(errorMessage(res.error))
  }
  const done = (res: { data?: League; error?: unknown }) =>
    res.data ? setL(res.data) : setError(errorMessage(res.error))
  const setClosed = async (closed: boolean) =>
    done(
      await api.PUT('/clubs/{clubId}/leagues/{id}/status', {
        params: { path: { clubId: club, id } },
        body: { closed },
      }),
    )
  const withdraw = async (teamId: string) =>
    done(
      await api.POST('/clubs/{clubId}/leagues/{id}/teams/{teamId}/withdraw', {
        params: { path: { clubId: club, id, teamId } },
      }),
    )
  const postpone = async (matchId: string, date: string) =>
    done(
      await api.PUT('/clubs/{clubId}/leagues/{id}/matches/{matchId}/date', {
        params: { path: { clubId: club, id, matchId } },
        body: { date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null },
      }),
    )

  if (!l)
    return (
      <SafeAreaView style={styles.page}>
        {error ? <ErrorText>{error}</ErrorText> : null}
      </SafeAreaView>
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>
            {l.level ? `${l.level.toUpperCase()} · ` : ''}
            {l.teams.length} ÉQUIPES · {l.weeks} SEMAINES · CODE {l.code}
          </Kicker>
          <Title>{l.name}</Title>
        </Header>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button
          label="Page publique de la ligue"
          variant="contour"
          onPress={() => router.push({ pathname: '/ligue/[code]', params: { code: l.code } })}
        />
        <Meta>
          {LEAGUE_SCORING_LABELS[l.scoring]} ·{' '}
          {l.endRule.kind === 'MANUAL'
            ? 'fin de saison manuelle'
            : l.endRule.kind === 'POINTS'
              ? `fin au premier à ${l.endRule.value} points`
              : `fin à ${l.endRule.value} matchs joués`}
          {l.breaks.length ? ` · trêves ${l.breaks.join(', ')}` : ''} · non homologuée (pas d'export
          MOJA)
        </Meta>
        <Button
          label={l.closed ? 'Rouvrir la saison' : 'Clore la saison'}
          variant="discret"
          onPress={() => setClosed(!l.closed)}
        />
        {l.closed ? <Label>SAISON TERMINÉE</Label> : null}
        <H2>CLASSEMENT</H2>
        {l.standings.map((s, i) => (
          <Label key={s.id}>
            {i + 1}. {s.name} · {s.points} pts · {s.wins} V {s.losses} D · sets{' '}
            {s.setDiff >= 0 ? '+' : ''}
            {s.setDiff} · jeux {s.gameDiff >= 0 ? '+' : ''}
            {s.gameDiff}
            {l.teams.find((t) => t.id === s.id)?.withdrawn ? ' · RETIRÉE' : ''}
          </Label>
        ))}
        <H2>RETRAIT D'UNE ÉQUIPE</H2>
        <Meta>
          Avant la moitié de ses matchs, ses résultats sont annulés ; ensuite, ses matchs restants
          sont perdus par forfait.
        </Meta>
        <View style={styles.inline}>
          {l.teams
            .filter((t) => !t.withdrawn)
            .map((t) => (
              <Button
                key={t.id}
                label={`Retirer ${t.name}`}
                variant="discret"
                onPress={() => withdraw(t.id)}
              />
            ))}
        </View>
        <H2>LIENS DE SAISIE DES RÉSULTATS (UN PAR ÉQUIPE)</H2>
        <Meta>
          Chaque équipe saisit ses résultats avec son lien ; l’adversaire confirme en saisissant le
          même score. Les équipes avec e-mail reçoivent un rappel la veille de chaque journée.
        </Meta>
        {l.links.map((k) => (
          <Text key={k.id} selectable style={styles.code}>
            {name(k.id)} : {k.url}
          </Text>
        ))}
        <H2>CALENDRIER</H2>
        {l.matches.map((m) => (
          <Card key={m.id}>
            <Meta>
              JOURNÉE {m.week} · {m.date}
            </Meta>
            <Label>
              {name(m.a)} contre {name(m.b)}
              {m.sets ? ` · ${formatSets(m.sets)}` : ''}
              {m.forfeit ? ` · forfait ${name(m.forfeit)}` : ''}
              {m.proposal
                ? ` · proposé par ${name(m.proposal.by)} : ${formatSets(m.proposal.sets)}`
                : ''}
            </Label>
            <View style={styles.inline}>
              <View style={styles.score}>
                <Field
                  label="Score (6-4 3-6 7-5)"
                  value={edit[m.id] ?? formatSets(m.sets ?? m.proposal?.sets)}
                  onChangeText={(v) => setEdit({ ...edit, [m.id]: v })}
                />
              </View>
              <Button
                label="Valider"
                variant="contour"
                onPress={() => {
                  const sets = parseSets(edit[m.id] ?? formatSets(m.sets ?? m.proposal?.sets))
                  if (sets) save(m.id, { sets, forfeit: null })
                  else setError('Score illisible : écris par exemple 6-4 3-6 7-5')
                }}
              />
              <Button
                label={`Forfait ${name(m.a)}`}
                variant="discret"
                onPress={() => save(m.id, { sets: null, forfeit: m.a })}
              />
              <Button
                label={`Forfait ${name(m.b)}`}
                variant="discret"
                onPress={() => save(m.id, { sets: null, forfeit: m.b })}
              />
              <View style={styles.score}>
                <Field
                  label="Reporter au (AAAA-MM-JJ)"
                  value={edit[`d-${m.id}`] ?? m.postponedTo ?? ''}
                  onChangeText={(v) => setEdit({ ...edit, [`d-${m.id}`]: v })}
                />
              </View>
              <Button
                label="Reporter"
                variant="discret"
                onPress={() => postpone(m.id, edit[`d-${m.id}`] ?? '')}
              />
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  score: { width: 200 },
  code: { fontFamily: fonts.mono, fontSize: 12, color: colors.encre },
})

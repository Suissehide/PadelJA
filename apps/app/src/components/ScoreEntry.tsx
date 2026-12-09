import { Button, Choices, colors, Field, fonts } from '@padelja/design-system'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

// ponytail: identifiant d'opération pseudo-aléatoire, suffisant contre le rejeu ; expo-crypto si la synchro hors ligne arrive
export const operationId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`

/** « 6-4 4-6 10-8 » → sets ; null si illisible. */
export function parseScore(text: string) {
  const sets = text
    .trim()
    .split(/[\s,;/]+/)
    .filter(Boolean)
    .map((s) => s.match(/^(\d{1,2})[-–:](\d{1,2})$/))
  if (!sets.length || sets.some((m) => !m)) return null
  return sets.map((m) => ({ a: Number(m?.[1]), b: Number(m?.[2]) }))
}

export const formatScore = (score: { a: number; b: number }[] | null) =>
  (score ?? []).map((s) => `${s.a}-${s.b}`).join(' ')

type Props = {
  tournamentId: string
  match: { id: string; version: number; status: string; score: { a: number; b: number }[] | null }
  teamA: string
  teamB: string
  onSaved: () => void
}

/** Saisie du score final d'un match : une ligne, contrôle FFT côté serveur, correction possible. */
export function ScoreEntry({ tournamentId, match, teamA, teamB, onSaved }: Props) {
  const [text, setText] = useState(formatScore(match.score))
  const [error, setError] = useState<string | null>(null)
  const [wo, setWo] = useState<{
    kind: 'WALKOVER' | 'RETIREMENT' | 'DISQUALIFIED'
    winner: 'a' | 'b'
    justified: 'oui' | 'non'
    reason: string
  } | null>(null)
  const path = { tournamentId, matchId: match.id }
  const done = (res: { data?: unknown; error?: unknown }) => {
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    onSaved()
  }

  async function walkover() {
    if (!wo) return
    const score = wo.kind === 'RETIREMENT' ? parseScore(text) : null
    done(
      await api.POST('/tournaments/{tournamentId}/matches/{matchId}/walkover', {
        params: { path },
        body: {
          version: match.version,
          operationId: operationId(),
          kind: wo.kind,
          winner: wo.winner,
          justified: wo.justified === 'oui',
          reason: wo.reason || undefined,
          partialScore: score ?? undefined,
        },
      }),
    )
  }

  const simple = async (action: 'not-played' | 'reset') =>
    done(
      await api.POST(`/tournaments/{tournamentId}/matches/{matchId}/${action}`, {
        params: { path },
        body: { version: match.version, operationId: operationId() },
      }),
    )

  async function save() {
    const score = parseScore(text)
    if (!score) return setError('Écris les sets ainsi : 6-4 4-6 10-8')
    const res = await api.PUT('/tournaments/{tournamentId}/matches/{matchId}/score', {
      params: { path: { tournamentId, matchId: match.id } },
      body: { score, version: match.version, operationId: operationId() },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    onSaved()
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.meta}>
        {teamA} (gauche) contre {teamB} (droite)
      </Text>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Score par set"
            value={text}
            onChangeText={setText}
            placeholder="6-4 4-6 10-8"
            autoFocus
          />
        </View>
        <Button label={match.score ? 'Corriger' : 'Valider'} onPress={save} />
      </View>
      {wo ? (
        <View style={styles.wo}>
          <Choices
            options={[
              { value: 'WALKOVER', label: 'W.O.' },
              { value: 'RETIREMENT', label: 'Abandon' },
              { value: 'DISQUALIFIED', label: 'Disqualif.' },
            ]}
            value={wo.kind}
            onChange={(kind) => setWo({ ...wo, kind })}
          />
          <Choices
            options={[
              { value: 'a', label: `Gagnant : ${teamA}` },
              { value: 'b', label: `Gagnant : ${teamB}` },
            ]}
            value={wo.winner}
            onChange={(winner) => setWo({ ...wo, winner })}
          />
          <Choices
            options={[
              { value: 'oui', label: 'Justifié' },
              { value: 'non', label: 'Non justifié' },
            ]}
            value={wo.justified}
            onChange={(justified) => setWo({ ...wo, justified })}
          />
          <Field
            label="Motif (rapport du JA)"
            value={wo.reason}
            onChangeText={(reason) => setWo({ ...wo, reason })}
          />
          <Text style={styles.meta}>Abandon : le score partiel saisi au-dessus est conservé.</Text>
          <Button label="Enregistrer" onPress={walkover} />
        </View>
      ) : null}
      <View style={styles.inline}>
        <Button
          label={wo ? 'Fermer' : 'W.O. / abandon'}
          variant="discret"
          onPress={() =>
            setWo(wo ? null : { kind: 'WALKOVER', winner: 'a', justified: 'oui', reason: '' })
          }
        />
        <Button label="Non disputé" variant="discret" onPress={() => simple('not-played')} />
        {match.status !== 'READY' && match.status !== 'PENDING' ? (
          <Button label="Annuler le résultat" variant="discret" onPress={() => simple('reset')} />
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    gap: 8,
    padding: 12,
    backgroundColor: colors.blanc,
    borderWidth: 1,
    borderColor: colors.encre,
  },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  wo: { gap: 8 },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

import { Button, colors, Field, fonts } from '@padelja/design-system'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

// ponytail: identifiant d'opération pseudo-aléatoire, suffisant contre le rejeu ; expo-crypto si la synchro hors ligne arrive
const operationId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`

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
  match: { id: string; version: number; score: { a: number; b: number }[] | null }
  teamA: string
  teamB: string
  onSaved: () => void
}

/** Saisie du score final d'un match : une ligne, contrôle FFT côté serveur, correction possible. */
export function ScoreEntry({ tournamentId, match, teamA, teamB, onSaved }: Props) {
  const [text, setText] = useState(formatScore(match.score))
  const [error, setError] = useState<string | null>(null)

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
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

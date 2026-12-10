import { Button, Field } from '@padelja/design-system'
import type { Circuit } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CircuitStandings } from '@/components/CircuitStandings'
import { api, errorMessage } from '@/lib/api'
import { SITE_URL } from '@/lib/site'
import { styles } from './index'

/** Un circuit (PJA-98) : étapes ajoutées par code de tournoi, classement cumulé, page publique. */
export default function CircuitScreen() {
  const { club, id } = useLocalSearchParams<{ club: string; id: string }>()
  const [c, setC] = useState<Circuit | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const path = { clubId: club, id }
  const done = useCallback((res: { data?: Circuit; error?: unknown }) => {
    if (res.data) {
      setC(res.data)
      setError(null)
    } else setError(errorMessage(res.error))
  }, [])

  const load = useCallback(() => {
    api.GET('/clubs/{clubId}/circuits/{id}', { params: { path: { clubId: club, id } } }).then(done)
  }, [club, id, done])
  useEffect(load, [load])

  async function add() {
    done(
      await api.POST('/clubs/{clubId}/circuits/{id}/stages', { params: { path }, body: { code } }),
    )
    setCode('')
  }

  if (!c)
    return (
      <SafeAreaView style={styles.page}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </SafeAreaView>
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>
            CIRCUIT · {c.scale.join(' / ')} PTS · {c.qualifiers} QUALIFIÉS
          </Text>
          <Text style={styles.title}>{c.name}</Text>
        </View>
        <Button
          label="Voir la page publique"
          variant="discret"
          onPress={() => Linking.openURL(`${SITE_URL}/circuit/${c.code}`)}
        />
        <Text style={styles.h2}>AJOUTER UNE ÉTAPE</Text>
        <Text style={styles.row}>
          Code du tournoi, de votre club ou d'un club partenaire (il figure sur sa page publique).
        </Text>
        <View style={styles.inline}>
          <View style={styles.grow}>
            <Field
              label="Code du tournoi"
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
            />
          </View>
        </View>
        <Button label="Ajouter l'étape" onPress={add} disabled={code.trim().length < 4} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <CircuitStandings c={c} />
        {c.stages.map((s) => (
          <Button
            key={s.tournamentId}
            label={`Retirer « ${s.name} »`}
            variant="discret"
            onPress={async () =>
              done(
                await api.DELETE('/clubs/{clubId}/circuits/{id}/stages/{tournamentId}', {
                  params: { path: { ...path, tournamentId: s.tournamentId } },
                }),
              )
            }
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

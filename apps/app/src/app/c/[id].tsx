import { colors, fonts, rules } from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

type Convocation = {
  tournament: string
  eventLabel: string
  label: string
  scheduledAt: string
  court: string | null
  team: string
  opponent: string | null
  changed: boolean
}

/** Lien de convocation ouvert par un joueur, sans compte : l'ouverture vaut accusé de lecture. */
export default function ConvocationPage() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [c, setC] = useState<Convocation | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api.GET('/public/convocations/{id}', { params: { path: { id } } }).then((res) => {
      if (res.data) setC(res.data)
      else setError(errorMessage(res.error))
    })
  }, [id])

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {c ? (
          <>
            <Text style={styles.kicker}>
              {c.tournament.toUpperCase()} · {c.eventLabel}
            </Text>
            <Text style={styles.title}>
              {new Date(c.scheduledAt).toLocaleTimeString('fr-FR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
            {c.changed ? (
              <Text style={styles.error}>Horaire modifié depuis ta convocation</Text>
            ) : null}
            <Text style={styles.big}>
              {new Date(c.scheduledAt).toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </Text>
            <Text style={styles.big}>{c.court ?? 'Piste annoncée au club'}</Text>
            <Text style={styles.meta}>
              {c.label} · {c.team}
              {c.opponent ? ` contre ${c.opponent}` : ''}
            </Text>
            <Text style={styles.meta}>Présente-toi au JA 15 min avant. Bonne partie !</Text>
          </>
        ) : null}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 10, maxWidth: 520, width: '100%', alignSelf: 'center' },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  title: { fontFamily: fonts.display, fontSize: 96, color: colors.encre },
  big: {
    fontFamily: fonts.monoMedium,
    fontSize: 20,
    color: colors.encre,
    textTransform: 'capitalize',
  },
  meta: { fontFamily: fonts.mono, fontSize: 14, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
})

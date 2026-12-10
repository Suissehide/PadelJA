'use client'

import { colors, fonts } from '@padelja/design-system'
import type { Circuit } from '@padelja/shared'
import { StyleSheet, Text, View } from 'react-native'

/** Étapes et classement d'un circuit (PJA-98), partagés par l'écran du JAP et la page publique. */
export function CircuitStandings({ c }: { c: Circuit }) {
  return (
    <View style={styles.box}>
      <Text style={styles.h2}>ÉTAPES</Text>
      {c.stages.length ? (
        c.stages.map((s, i) => (
          <Text key={s.tournamentId} style={styles.row}>
            {i + 1}. {s.startsOn} · {s.name} · {s.clubName}
            {s.city ? ` (${s.city})` : ''} {s.done ? '· comptée' : '· à venir'}
          </Text>
        ))
      ) : (
        <Text style={styles.muted}>Aucune étape pour l'instant.</Text>
      )}
      {c.standings.length ? null : (
        <Text style={styles.muted}>Le classement apparaît après la première étape terminée.</Text>
      )}
      {c.standings.map((g) => (
        <View key={g.label} style={styles.box}>
          <Text style={styles.h2}>CLASSEMENT {g.label.toUpperCase()}</Text>
          {g.rows.map((r) => (
            <Text key={`${r.rank}-${r.name}`} style={[styles.row, r.qualified && styles.qualified]}>
              {r.rank}. {r.name} · {r.points} pts · {r.stages} étape(s)
              {r.qualified ? ' · qualifié(e) pour le master' : ''}
            </Text>
          ))}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  row: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  qualified: { fontFamily: fonts.monoBold, color: colors.piste },
  muted: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
})

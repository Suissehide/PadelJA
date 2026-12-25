'use client'

import { colors, fonts } from '@padelja/design-system'
import type { Circuit } from '@padelja/shared'
import { StyleSheet, View } from 'react-native'
import { RawText, Text, useT } from '@/i18n'
import { useLabel } from '@/i18n/label'

/** Étapes et classement d'un circuit (PJA-98), partagés par l'écran du JAP et la page publique. */
export function CircuitStandings({ c }: { c: Circuit }) {
  const t = useT()
  const label = useLabel()
  return (
    <View style={styles.box}>
      <Text style={styles.h2}>ÉTAPES</Text>
      {c.stages.length ? (
        c.stages.map((s, i) => (
          <RawText key={s.tournamentId} style={styles.row}>
            {i + 1}. {s.startsOn} · {s.name} · {s.clubName}
            {s.city ? ` (${s.city})` : ''} {s.done ? t('· comptée') : t('· à venir')}
          </RawText>
        ))
      ) : (
        <Text style={styles.muted}>Aucune étape pour l'instant.</Text>
      )}
      {c.standings.length ? null : (
        <Text style={styles.muted}>Le classement apparaît après la première étape terminée.</Text>
      )}
      {c.standings.map((g) => (
        <View key={g.label} style={styles.box}>
          <Text style={styles.h2}>
            {t('CLASSEMENT {label}', { label: label(g.label).toUpperCase() })}
          </Text>
          {g.rows.map((r) => (
            <RawText
              key={`${r.rank}-${r.name}`}
              style={[styles.row, r.qualified && styles.qualified]}
            >
              {t('{rank}. {name} · {points} pts · {stages} étape(s)', {
                rank: r.rank,
                name: r.name,
                points: r.points,
                stages: r.stages,
              })}
              {r.qualified ? t(' · qualifié(e) pour le master') : ''}
            </RawText>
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

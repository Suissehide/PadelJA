import { colors, fonts, H2 } from '@padelja/design-system'
import type { Circuit } from '@padelja/shared'
import { StyleSheet, Text, View } from 'react-native'
import { tr } from '@/lib/i18n'

/** Étapes et classement d'un circuit (PJA-98), partagés par l'écran du JAP et la page publique. */
export function CircuitStandings({ c }: { c: Circuit }) {
  return (
    <View style={styles.box}>
      <H2>{tr('circuitStandings.etapes')}</H2>
      {c.stages.length ? (
        c.stages.map((s, i) => (
          <Text key={s.tournamentId} style={styles.row}>
            {i + 1}. {s.startsOn} · {s.name} · {s.clubName}
            {s.city ? ` (${s.city})` : ''}{' '}
            {s.done ? tr('circuitStandings.comptee') : tr('circuitStandings.venir')}
          </Text>
        ))
      ) : (
        <Text style={styles.muted}>{tr('ja.aucuneEtapePourInstant')}</Text>
      )}
      {c.standings.length ? null : (
        <Text style={styles.muted}>{tr('ja.classementApparaitApresPremiere')}</Text>
      )}
      {c.standings.map((g) => (
        <View key={g.label} style={styles.box}>
          <H2>{tr('circuitStandings.classement', { name: tr.label(g.label).toUpperCase() })}</H2>
          {g.rows.map((r) => (
            <Text key={`${r.rank}-${r.name}`} style={[styles.row, r.qualified && styles.qualified]}>
              {tr('circuitStandings.ptsEtape', {
                rank: r.rank,
                name: r.name,
                points: r.points,
                stages: r.stages,
                master: r.qualified ? tr('circuitStandings.qualifieEPourMaster') : '',
              })}
            </Text>
          ))}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  qualified: { fontFamily: fonts.monoBold, color: colors.piste },
  muted: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
})

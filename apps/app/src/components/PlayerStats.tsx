import { Choices, colors, fonts, rules } from '@padelja/design-system'
import type { MyStats } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'

const pct = (won: number, played: number) =>
  played ? `${Math.round((won / played) * 100)} %` : '–'

/** Statistiques de jeu (PJA-109) : privées, calculées sur les matchs joués dans Padel JA. */
export function PlayerStats() {
  const [s, setS] = useState<MyStats | null>(null)
  const [versus, setVersus] = useState<string>('')
  useEffect(() => {
    api.GET('/me/stats').then((r) => setS(r.data ?? null))
  }, [])
  if (!s) return null
  const played = s.matches.won + s.matches.lost
  const h2h = s.opponents.find((o) => o.licence === versus)
  const placed = s.palmares.filter((p) => p.place)
  return (
    <View style={styles.box}>
      <Text style={styles.h2}>MES STATISTIQUES</Text>
      {played ? (
        <>
          <View style={styles.tiles}>
            {[
              ['MATCHS', `${s.matches.won}-${s.matches.lost}`, pct(s.matches.won, played)],
              ['SETS', `${s.sets.won}-${s.sets.lost}`, pct(s.sets.won, s.sets.won + s.sets.lost)],
              [
                'JEUX',
                `${s.games.won}-${s.games.lost}`,
                pct(s.games.won, s.games.won + s.games.lost),
              ],
              [
                'SÉRIE',
                s.streak > 0 ? `${s.streak} V` : `${-s.streak} D`,
                `record ${s.bestStreak} V`,
              ],
            ].map(([label, big, small]) => (
              <View key={label} style={styles.tile}>
                <Text style={styles.meta}>{label}</Text>
                <Text style={styles.big}>{big}</Text>
                <Text style={styles.meta}>{small}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.line}>Forme : {s.form.join(' ') || '–'}</Text>
          {s.bestPartner ? (
            <Text style={styles.line}>Meilleur partenaire : {s.bestPartner}</Text>
          ) : null}
          {s.toughest ? (
            <Text style={styles.line}>
              Adversaires les plus coriaces : {s.toughest.name} ({s.toughest.lost} défaite
              {s.toughest.lost > 1 ? 's' : ''} en {s.toughest.played})
            </Text>
          ) : null}
          <Text style={styles.h3}>PARTENAIRES</Text>
          {s.partners.map((p) => (
            <Text key={p.licence} style={styles.line}>
              {p.name} : {p.won} victoire{p.won > 1 ? 's' : ''} sur {p.played}
            </Text>
          ))}
          <Text style={styles.h3}>FACE-À-FACE</Text>
          <Choices
            options={s.opponents.map((o) => ({ value: o.licence, label: o.name }))}
            value={versus}
            onChange={setVersus}
          />
          {h2h ? (
            <Text style={styles.line}>
              Contre {h2h.name} : {h2h.won} victoire{h2h.won > 1 ? 's' : ''}, {h2h.played - h2h.won}{' '}
              défaite{h2h.played - h2h.won > 1 ? 's' : ''}
            </Text>
          ) : null}
        </>
      ) : (
        <Text style={styles.meta}>
          Vos statistiques apparaîtront après votre premier match terminé.
        </Text>
      )}
      {placed.length ? (
        <>
          <Text style={styles.h3}>PALMARÈS</Text>
          {placed.map((p) => (
            <Text key={`${p.code}-${p.event}`} style={styles.line}>
              {p.place === 1 ? 'Vainqueur' : `${p.place}e sur ${p.teams}`} · {p.tournament} ·{' '}
              {p.event}
            </Text>
          ))}
        </>
      ) : null}
      <Text style={styles.meta}>
        Visibles de vous seul, calculées sur les matchs joués dans Padel JA.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 16 },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  h3: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 8,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 10, minWidth: 120, gap: 2 },
  big: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
  line: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
})

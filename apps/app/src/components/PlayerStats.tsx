import { Choices, colors, fonts, Meta, rules } from '@padelja/design-system'
import type { MyStats } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'
import { useT } from '@/lib/i18n'

const pct = (won: number, played: number) =>
  played ? `${Math.round((won / played) * 100)} %` : '–'

/** Statistiques de jeu (PJA-109) : privées, calculées sur les matchs joués dans Padel JA. */
export function PlayerStats() {
  const t = useT()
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
      <Text style={styles.h2}>{t('stats.title')}</Text>
      {played ? (
        <>
          <View style={styles.tiles}>
            {[
              [
                t('stats.matches'),
                `${s.matches.won}-${s.matches.lost}`,
                pct(s.matches.won, played),
              ],
              [
                t('stats.sets'),
                `${s.sets.won}-${s.sets.lost}`,
                pct(s.sets.won, s.sets.won + s.sets.lost),
              ],
              [
                t('stats.games'),
                `${s.games.won}-${s.games.lost}`,
                pct(s.games.won, s.games.won + s.games.lost),
              ],
              [
                t('stats.streak'),
                s.streak > 0
                  ? `${s.streak} ${t('stats.winLetter')}`
                  : `${-s.streak} ${t('stats.lossLetter')}`,
                t('stats.best', { n: s.bestStreak }),
              ],
            ].map(([label, big, small]) => (
              <View key={label} style={styles.tile}>
                <Meta>{label}</Meta>
                <Text style={styles.big}>{big}</Text>
                <Meta>{small}</Meta>
              </View>
            ))}
          </View>
          <Text style={styles.line}>
            {t('stats.form', {
              form:
                s.form
                  .map((x) => t(x === 'V' ? 'stats.winLetter' : 'stats.lossLetter'))
                  .join(' ') || '–',
            })}
          </Text>
          {s.bestPartner ? (
            <Text style={styles.line}>{t('stats.bestPartner', { name: s.bestPartner })}</Text>
          ) : null}
          {s.toughest ? (
            <Text style={styles.line}>
              {t('stats.toughest', {
                name: s.toughest.name,
                losses: t.n('mine.losses', s.toughest.lost),
                played: s.toughest.played,
              })}
            </Text>
          ) : null}
          <Text style={styles.h3}>{t('stats.partners')}</Text>
          {s.partners.map((p) => (
            <Text key={p.licence} style={styles.line}>
              {t('stats.partnerLine', {
                name: p.name,
                wins: t.n('mine.wins', p.won),
                played: p.played,
              })}
            </Text>
          ))}
          <Text style={styles.h3}>{t('stats.headToHead')}</Text>
          <Choices
            options={s.opponents.map((o) => ({ value: o.licence, label: o.name }))}
            value={versus}
            onChange={setVersus}
          />
          {h2h ? (
            <Text style={styles.line}>
              {t('stats.versus', {
                name: h2h.name,
                wins: t.n('mine.wins', h2h.won),
                losses: t.n('mine.losses', h2h.played - h2h.won),
              })}
            </Text>
          ) : null}
        </>
      ) : (
        <Meta>{t('stats.empty')}</Meta>
      )}
      {placed.length ? (
        <>
          <Text style={styles.h3}>{t('stats.honours')}</Text>
          {placed.map((p) => (
            <Text key={`${p.code}-${p.event}`} style={styles.line}>
              {p.place === 1
                ? t('stats.winner')
                : t('stats.placeOf', { place: t.ord(p.place ?? 0), n: p.teams })}{' '}
              · {p.tournament} · {t.label(p.event)}
            </Text>
          ))}
        </>
      ) : null}
      <Meta>{t('stats.private')}</Meta>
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
})

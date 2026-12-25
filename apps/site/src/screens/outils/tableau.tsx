'use client'

import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import {
  getMatchFormat,
  MATCH_FORMATS,
  type MatchFormatCode,
  suggestFormats,
} from '@padelja/fft-rules'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { cta, SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { useLabel } from '@/i18n/label'

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`

/** Calculateur de tableau (PJA-66) : mêmes fonctions fft-rules que la suggestion de formule de l'app (PJA-25). */
export default function DrawCalculator() {
  const t = useT()
  const label = useLabel()
  const [teams, setTeams] = useState('12')
  const [courts, setCourts] = useState('3')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('19:00')
  const [format, setFormat] = useState<MatchFormatCode>('D2')

  const valid = /^\d{1,2}:\d{2}$/.test(start) && /^\d{1,2}:\d{2}$/.test(end)
  const list = useMemo(() => {
    const n = Number(teams)
    const c = Number(courts)
    if (!valid || !(n >= 3 && n <= 48) || !(c >= 1 && c <= 20)) return []
    return suggestFormats({
      teams: n,
      courts: c,
      windowMin: minutes(end) - minutes(start),
      matchFormat: format,
    })
      .filter((s) => s.meetsMinimum)
      .sort((a, b) => Number(b.fits) - Number(a.fits) || a.durationMin - b.durationMin)
  }, [teams, courts, start, end, format, valid])
  const [best, ...others] = list

  return (
    <SitePage
      page="outil-tableau"
      title="Calculateur de tableau de padel"
      description="Outil gratuit : indique le nombre de paires, de pistes et tes horaires, il propose le format FFT (tableau, poules, TMC) qui tient dans la journée avec l'heure de fin estimée."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Calculateur de tableau</Text>
      <Text style={site.p}>
        Indique tes contraintes, on propose le format FFT qui tient dans la journée.
      </Text>
      <View style={site.row}>
        <View style={styles.field}>
          <Field
            label={t('Paires')}
            value={teams}
            onChangeText={setTeams}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.field}>
          <Field
            label={t('Pistes')}
            value={courts}
            onChangeText={setCourts}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.field}>
          <Field label={t('Début')} value={start} onChangeText={setStart} />
        </View>
        <View style={styles.field}>
          <Field label={t('Fin au plus tard')} value={end} onChangeText={setEnd} />
        </View>
      </View>
      <Text style={site.p}>Format de match</Text>
      <Choices<MatchFormatCode>
        options={MATCH_FORMATS.map((code) => ({ value: code, label: code }))}
        value={format}
        onChange={setFormat}
      />
      <Text style={styles.meta}>{label(getMatchFormat(format).label)}</Text>
      {best ? (
        <View style={[styles.best, !best.fits && styles.late]}>
          <Text style={site.kicker}>FORMAT CONSEILLÉ</Text>
          <Text style={site.h1}>{label(best.label)}</Text>
          <Text style={site.p}>
            {t('{matches} matchs · {min} matchs garantis par paire · fin estimée {end}', {
              matches: best.matches,
              min: best.minMatches,
              end: clock(minutes(start) + best.durationMin),
            })}
            {best.fits
              ? t(' · marge {n} min', { n: minutes(end) - minutes(start) - best.durationMin })
              : t(" · dépasse l'heure de fin : ajoute une piste ou choisis un format plus court")}
          </Text>
        </View>
      ) : (
        <Text style={styles.meta}>
          Entre 3 et 48 paires, 1 à 20 pistes, horaires au format HH:MM.
        </Text>
      )}
      {others.length ? (
        <View>
          <Text style={site.kicker}>ALTERNATIVES</Text>
          {others.map((s) => (
            <View key={s.id} style={styles.line}>
              <Text style={[styles.cell, styles.grow]}>{label(s.label)}</Text>
              <Text style={styles.cell}>{t('{n} matchs', { n: s.matches })}</Text>
              <Text style={[styles.cell, !s.fits && styles.alert]}>
                {t('fin {end}', { end: clock(minutes(start) + s.durationMin) })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={site.actions}>
        <Button
          label={t('Créer ce tournoi avec ce format')}
          arrow
          onPress={() => cta('outil-tableau', '/connexion')}
        />
      </View>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  field: { minWidth: 140, flex: 1 },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  best: { borderWidth: rules.section, borderColor: colors.encre, padding: 20, gap: 8 },
  late: { borderColor: colors.alerte },
  line: {
    flexDirection: 'row',
    gap: 16,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
  cell: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  grow: { flex: 1 },
  alert: { color: colors.alerte },
})

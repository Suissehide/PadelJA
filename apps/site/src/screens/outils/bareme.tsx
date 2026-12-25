'use client'

import { Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import { getRules, pointsTable } from '@padelja/fft-rules'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { ordinal } from '@/i18n/locales'

/** Barème de points FFT (PJA-66) : mêmes fonctions fft-rules que le classement final de l'app. */
export default function PointsTable() {
  const t = useT()
  const categories = getRules().categories
  const [category, setCategory] = useState(
    categories.find((c) => c === 'P100') ?? categories[0] ?? '',
  )
  const [pairs, setPairs] = useState('16')
  const [gender, setGender] = useState<'MEN' | 'WOMEN'>('MEN')

  const table = useMemo(() => {
    const n = Number(pairs)
    if (!(n >= 1 && n <= 128)) return []
    return pointsTable(category, { pairs: n, gender })
  }, [category, pairs, gender])

  return (
    <SitePage
      page="outil-bareme"
      title="Barème de points FFT padel"
      description="Barème officiel des points FFT padel de la saison : points de chaque place selon la catégorie (P25 à P2000) et le nombre de paires."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Barème de points FFT</Text>
      <Text style={site.p}>
        Points gagnés par chaque joueur de la paire, selon la place finale.
      </Text>
      <Choices<string>
        options={categories.map((c) => ({ value: c, label: c }))}
        value={category}
        onChange={setCategory}
      />
      <View style={site.row}>
        <View style={styles.field}>
          <Field
            label={t('Paires classées')}
            value={pairs}
            onChangeText={setPairs}
            keyboardType="number-pad"
          />
        </View>
        <Choices<'MEN' | 'WOMEN'>
          options={[
            { value: 'MEN', label: t('Messieurs / mixte') },
            { value: 'WOMEN', label: t('Dames') },
          ]}
          value={gender}
          onChange={setGender}
        />
      </View>
      {Number(pairs) > 0 && Number(pairs) < 4 ? (
        <Text style={styles.alert}>Moins de 4 paires : épreuve non homologuée, aucun point.</Text>
      ) : null}
      <View style={styles.grid}>
        {table.map((pts, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: places dans l'ordre
          <View key={i} style={styles.line}>
            <Text style={styles.cell}>{ordinal(t.locale, i + 1)}</Text>
            <Text style={[styles.cell, styles.pts]}>{pts} pts</Text>
          </View>
        ))}
      </View>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  field: { minWidth: 160 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 32 },
  line: {
    flexDirection: 'row',
    width: 200,
    justifyContent: 'space-between',
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 6,
  },
  cell: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  pts: { fontFamily: fonts.monoBold },
  alert: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
})

'use client'

import { Button, Choices, colors, Field, fonts } from '@padelja/design-system'
import {
  type CustomFormatSpec,
  customFormat,
  getRules,
  liveScore,
  MATCH_FORMATS,
  type MatchFormatCode,
  type Side,
} from '@padelja/fft-rules'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { useLabel } from '@/i18n/label'
import { local } from '@/lib/local'
import { useRemoteButton } from '@/lib/remote'

type Preset = { name: string; spec: CustomFormatSpec }
const DEFAULT_SPEC: CustomFormatSpec = {
  bestOf: 3,
  games: 6,
  tieBreak: true,
  superTieBreak: true,
  decidingPoint: true,
}

/** Compteur de score (PJA-95) : même moteur que la saisie point par point de l'app (point décisif, super jeu décisif). */
export default function ScoreCounter() {
  const t = useT()
  const label = useLabel()
  const [code, setCode] = useState<MatchFormatCode | 'LIBRE'>('B2')
  const [spec, setSpecState] = useState<CustomFormatSpec>(DEFAULT_SPEC)
  const [presets, setPresets] = useState<Preset[]>(() => local.get('score-presets', []))
  const [presetName, setPresetName] = useState('')
  const [points, setPoints] = useState<Side[]>([])
  const format = code === 'LIBRE' ? customFormat(spec) : code
  const s = liveScore(format, points)
  const setSpec = (patch: Partial<CustomFormatSpec>) => {
    setSpecState({ ...spec, ...patch })
    setPoints([])
  }
  const savePreset = () => {
    const name = presetName.trim() || customFormat(spec).label
    const next = [...presets.filter((p) => p.name !== name), { name, spec }]
    setPresets(next)
    local.set('score-presets', next)
    setPresetName('')
  }
  const yesNo = [
    { value: 'oui', label: t('Oui') },
    { value: 'non', label: t('Non') },
  ]
  const add = (side: Side) => !s.winner && setPoints([...points, side])
  useRemoteButton(!s.winner, (a) => setPoints((p) => (a === 'undo' ? p.slice(0, -1) : [...p, a])))
  const sets = (side: Side) => s.sets.map((x) => x[side]).join('  ')

  return (
    <SitePage
      page="outil-score"
      title="Compteur de score de padel"
      description="Compteur de score de padel en ligne, sur téléphone : formats FFT, point décisif, jeu décisif et super jeu décisif."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Compteur de score</Text>
      <Choices<MatchFormatCode | 'LIBRE'>
        options={[
          ...MATCH_FORMATS.map((c) => ({ value: c, label: c })),
          { value: 'LIBRE' as const, label: t('Libre') },
        ]}
        value={code}
        onChange={(c) => {
          setCode(c)
          setPoints([])
        }}
      />
      {code === 'LIBRE' ? (
        <View style={styles.editor}>
          <Text style={styles.label}>SETS</Text>
          <Choices
            options={[
              { value: '1', label: '1 set' },
              { value: '3', label: t('Meilleur des 3') },
              { value: '5', label: t('Meilleur des 5') },
            ]}
            value={String(spec.bestOf)}
            onChange={(v) => setSpec({ bestOf: Number(v) as 1 | 3 | 5 })}
          />
          <Text style={styles.label}>JEUX PAR SET</Text>
          <Choices
            options={[4, 5, 6, 7, 8, 9].map((n) => ({ value: String(n), label: String(n) }))}
            value={String(spec.games)}
            onChange={(v) => setSpec({ games: Number(v) })}
          />
          <Text style={styles.label}>JEU DÉCISIF À ÉGALITÉ (SINON SET À L'AVANTAGE)</Text>
          <Choices
            options={yesNo}
            value={spec.tieBreak ? 'oui' : 'non'}
            onChange={(v) => setSpec({ tieBreak: v === 'oui' })}
          />
          {spec.bestOf > 1 ? (
            <>
              <Text style={styles.label}>SUPER JEU DÉCISIF AU DERNIER SET</Text>
              <Choices
                options={yesNo}
                value={spec.superTieBreak ? 'oui' : 'non'}
                onChange={(v) => setSpec({ superTieBreak: v === 'oui' })}
              />
            </>
          ) : null}
          <Text style={styles.label}>POINT DÉCISIF À 40-40 (SINON AVANTAGE)</Text>
          <Choices
            options={yesNo}
            value={spec.decidingPoint ? 'oui' : 'non'}
            onChange={(v) => setSpec({ decidingPoint: v === 'oui' })}
          />
          <View style={site.row}>
            <View style={styles.grow}>
              <Field
                label={t('Nom du préréglage')}
                value={presetName}
                onChangeText={setPresetName}
              />
            </View>
            <Button label={t('Enregistrer')} variant="contour" onPress={savePreset} />
          </View>
          {presets.length ? (
            <Choices
              options={presets.map((p) => ({ value: p.name, label: p.name }))}
              value=""
              onChange={(name) => {
                const p = presets.find((x) => x.name === name)
                if (p) setSpec(p.spec)
              }}
            />
          ) : null}
        </View>
      ) : null}
      <Text style={site.p}>
        {label(code === 'LIBRE' ? customFormat(spec).label : getRules().formats[code].label)}
        {code === 'LIBRE' ? t(' · hors FFT, non homologable') : ''}
      </Text>
      <View style={site.row}>
        {(['a', 'b'] as const).map((side) => (
          <Pressable
            key={side}
            accessibilityRole="button"
            accessibilityLabel={t('Point équipe {n}', { n: side === 'a' ? 1 : 2 })}
            onPress={() => add(side)}
            style={[styles.side, s.winner === side && styles.won]}
          >
            <Text style={styles.team}>{t('ÉQUIPE {n}', { n: side === 'a' ? 1 : 2 })}</Text>
            <Text style={styles.sets}>{sets(side) || '0'}</Text>
            <Text style={styles.game}>
              {s.winner ? (s.winner === side ? 'Gagné' : '') : s.game[side]}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={site.p}>
        {s.mode === 'superTieBreak'
          ? 'Super jeu décisif à 10 points'
          : s.mode === 'tieBreak'
            ? 'Jeu décisif'
            : 'Touchez une équipe pour lui donner le point.'}
      </Text>
      <View style={site.actions}>
        <Button
          label={t('Annuler le point')}
          variant="discret"
          onPress={() => setPoints(points.slice(0, -1))}
          disabled={!points.length}
        />
        <Button label={t('Nouveau match')} variant="discret" onPress={() => setPoints([])} />
      </View>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  editor: { gap: 6 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  grow: { flex: 1, minWidth: 200 },
  side: { flex: 1, minWidth: 150, borderWidth: 2, borderColor: colors.encre, padding: 16, gap: 6 },
  won: { borderColor: colors.piste, borderWidth: 4 },
  team: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte },
  sets: { fontFamily: fonts.monoBold, fontSize: 22, color: colors.encre },
  game: { fontFamily: fonts.display, fontSize: 64, color: colors.encre },
})

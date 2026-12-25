'use client'

import { Button, Choices, Field } from '@padelja/design-system'
import { type AnimationFormat, type AnimationRound, nextRound, standings } from '@padelja/scheduler'
import { useEffect, useState } from 'react'
import { TextInput, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { track } from '@/lib/analytics'
import { local } from '@/lib/local'

/** Générateur americano / mexicano / montante-descendante sans compte (PJA-95), moteur de PJA-74. */
export default function AmericanoTool() {
  const t = useT()
  const [s, setS] = useState(() =>
    local.get('americano', {
      format: 'AMERICANO' as AnimationFormat,
      names: '',
      courts: '2',
      rounds: [] as AnimationRound[],
    }),
  )
  useEffect(() => local.set('americano', s), [s])
  const [error, setError] = useState<string | null>(null)
  const units = s.names
    .split('\n')
    .map((n) => n.trim())
    .filter(Boolean)
  const setup = { format: s.format, units, teams: false, courts: Number(s.courts) || 1 }

  function next() {
    try {
      const round = nextRound(setup, s.rounds)
      if (!s.rounds.length) track(`outil-animation-${s.format.toLowerCase()}`)
      setS({ ...s, rounds: [...s.rounds, round] })
      setError(null)
    } catch {
      setError('Il faut au moins 4 joueurs et des scores pour chaque match du round en cours.')
    }
  }
  const setScore = (r: number, m: number, key: 'scoreA' | 'scoreB', v: string) =>
    setS({
      ...s,
      rounds: s.rounds.map((round, i) =>
        i !== r
          ? round
          : {
              ...round,
              matches: round.matches.map((x, k) =>
                k === m ? { ...x, [key]: v === '' ? null : Number(v) || 0 } : x,
              ),
            },
      ),
    })
  const table = s.rounds.length ? standings(units, s.rounds) : []

  return (
    <SitePage
      page="outil-americano"
      title="Générateur americano et mexicano de padel"
      description="Générateur gratuit d'americano, mexicano et montante-descendante de padel : rotations, scores et classement, sans compte."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Americano, mexicano</Text>
      <Choices<AnimationFormat>
        options={[
          { value: 'AMERICANO', label: 'Americano' },
          { value: 'MEXICANO', label: 'Mexicano' },
          { value: 'MONTANTE', label: t('Montante-descendante') },
        ]}
        value={s.format}
        onChange={(format) => setS({ ...s, format, rounds: [] })}
      />
      {s.rounds.length ? null : (
        <View style={site.row}>
          <Field
            label={t('Joueurs (un par ligne)')}
            value={s.names}
            onChangeText={(names) => setS({ ...s, names })}
            multiline
            numberOfLines={8}
          />
          <Field
            label={t('Pistes')}
            value={s.courts}
            onChangeText={(courts) => setS({ ...s, courts })}
            keyboardType="number-pad"
          />
        </View>
      )}
      {error ? <Text style={site.p}>{error}</Text> : null}
      {s.rounds.map((round, r) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lignes positionnelles, sans identifiant propre
        <View key={`round-${r + 1}`} style={site.card}>
          <Text style={site.h2}>{t('Round {n}', { n: r + 1 })}</Text>
          {round.matches.map((m, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lignes positionnelles, sans identifiant propre
            <View key={`${r}-${m.court}`} style={site.row}>
              <Text style={site.p}>
                {t('Piste {court} · {a} contre {b}', {
                  court: m.court,
                  a: m.a.join(' + '),
                  b: m.b.join(' + '),
                })}
              </Text>
              <TextInput
                accessibilityLabel={t('Score équipe 1')}
                value={m.scoreA === null ? '' : String(m.scoreA)}
                onChangeText={(v) => setScore(r, k, 'scoreA', v)}
                keyboardType="number-pad"
                style={site.p}
                placeholder="—"
              />
              <TextInput
                accessibilityLabel={t('Score équipe 2')}
                value={m.scoreB === null ? '' : String(m.scoreB)}
                onChangeText={(v) => setScore(r, k, 'scoreB', v)}
                keyboardType="number-pad"
                style={site.p}
                placeholder="—"
              />
            </View>
          ))}
          {round.bye.length ? (
            <Text style={site.p}>{t('Au repos : {names}', { names: round.bye.join(', ') })}</Text>
          ) : null}
        </View>
      ))}
      <View style={site.actions}>
        <Button
          label={s.rounds.length ? t('Round suivant') : t('Lancer le premier round')}
          onPress={next}
        />
        {s.rounds.length ? (
          <Button
            label={t('Recommencer')}
            variant="discret"
            onPress={() => setS({ ...s, rounds: [] })}
          />
        ) : null}
      </View>
      {table.length ? (
        <View style={site.card}>
          <Text style={site.h2}>Classement</Text>
          {table.map((row, i) => (
            <Text key={row.id} style={site.p}>
              {t('{rank}. {name} · {points} pts · {wins} victoire(s)', {
                rank: i + 1,
                name: row.id,
                points: row.points,
                wins: row.wins,
              })}
            </Text>
          ))}
        </View>
      ) : null}
      <Text style={site.p}>
        Avec un compte club, l'animation s'affiche en direct sur la TV et les téléphones.
      </Text>
    </SitePage>
  )
}

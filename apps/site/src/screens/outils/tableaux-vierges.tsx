'use client'

import { Button, Choices, Field } from '@padelja/design-system'
import { type DrawFormat, drawTemplate, MAX_TEAMS, MIN_TEAMS, roundLabel } from '@padelja/fft-rules'
import { type DrawView, drawHtml } from '@padelja/shared'
import { useState } from 'react'
import { View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { track } from '@/lib/analytics'
import { printHtml } from '@/lib/print'

/** Tableaux vierges à imprimer (PJA-95), dessinés par le même moteur que les tableaux de l'app. */
export default function BlankDraws() {
  const t = useT()
  const [format, setFormat] = useState<DrawFormat>('TMC')
  const [size, setSize] = useState('8')
  const n = Number(size)
  const ok = Number.isInteger(n) && n >= MIN_TEAMS && n <= MAX_TEAMS

  function print() {
    const template = drawTemplate(format, n)
    const draw = {
      format,
      size: n,
      matches: template.matches.map((m) => ({
        id: m.id,
        round: m.round,
        section: m.section,
        label: roundLabel(template, m),
        teamAId: null,
        teamBId: null,
        teamA: null,
        teamB: null,
        status: 'SCHEDULED',
        winnerId: null,
        score: null,
      })),
    } as unknown as DrawView
    track('outil-tableau-vierge')
    const title = t('Tableau {format} de {n}', { format, n })
    printHtml(drawHtml(title, draw, new Map(), { blank: true } as never, t.locale))
  }

  return (
    <SitePage
      page="outil-tableaux-vierges"
      title="Tableaux vierges de padel à imprimer"
      description="Tableaux vierges FFT à imprimer en PDF A4 : TDL, TMC (avec matchs de classement), de 4 à 48 paires."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Tableaux vierges</Text>
      <Text style={site.p}>
        TMC : chaque paire joue jusqu'au bout, avec les matchs de classement. TDL : élimination
        directe.
      </Text>
      <Choices<DrawFormat>
        options={[
          { value: 'TMC', label: 'TMC' },
          { value: 'TDL', label: 'TDL' },
        ]}
        value={format}
        onChange={setFormat}
      />
      <View style={site.row}>
        <Field label={t('Paires')} value={size} onChangeText={setSize} keyboardType="number-pad" />
      </View>
      {ok ? null : (
        <Text style={site.p}>
          {t('Entre {min} et {max} paires.', { min: MIN_TEAMS, max: MAX_TEAMS })}
        </Text>
      )}
      <View style={site.actions}>
        <Button label={t('Imprimer (PDF A4)')} onPress={print} disabled={!ok} />
      </View>
      <Text style={site.p}>
        Pour tout un tournoi, Padel JA remplit le tableau, le planning et les convocations.
      </Text>
    </SitePage>
  )
}

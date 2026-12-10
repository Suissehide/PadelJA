'use client'

import { Button, Choices, Field } from '@padelja/design-system'
import { type DrawFormat, drawTemplate, MAX_TEAMS, MIN_TEAMS, roundLabel } from '@padelja/fft-rules'
import { type DrawView, drawHtml } from '@padelja/shared'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { track } from '@/lib/analytics'
import { printHtml } from '@/lib/print'

/** Tableaux vierges à imprimer (PJA-95), dessinés par le même moteur que les tableaux de l'app. */
export default function BlankDraws() {
  const [format, setFormat] = useState<DrawFormat>('TMC')
  const [size, setSize] = useState('8')
  const n = Number(size)
  const ok = Number.isInteger(n) && n >= MIN_TEAMS && n <= MAX_TEAMS

  function print() {
    const t = drawTemplate(format, n)
    const draw = {
      format,
      size: n,
      matches: t.matches.map((m) => ({
        id: m.id,
        round: m.round,
        section: m.section,
        label: roundLabel(t, m),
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
    printHtml(drawHtml(`Tableau ${format} de ${n}`, draw, new Map(), { blank: true } as never))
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
        <Field label="Paires" value={size} onChangeText={setSize} keyboardType="number-pad" />
      </View>
      {ok ? null : (
        <Text style={site.p}>
          Entre {MIN_TEAMS} et {MAX_TEAMS} paires.
        </Text>
      )}
      <View style={site.actions}>
        <Button label="Imprimer (PDF A4)" onPress={print} disabled={!ok} />
      </View>
      <Text style={site.p}>
        Pour tout un tournoi, Padel JA remplit le tableau, le planning et les convocations.
      </Text>
    </SitePage>
  )
}

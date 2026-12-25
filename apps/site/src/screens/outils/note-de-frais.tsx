'use client'

import { Button, Field } from '@padelja/design-system'
import { DEFAULT_JA_EXPENSES, type JaReport, jaExpensesHtml } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { track } from '@/lib/analytics'
import { local } from '@/lib/local'
import { printHtml } from '@/lib/print'

type Line = { label: string; quantity: string; unit: string }
const num = (v: string) => Number(v.replace(',', '.')) || 0
const start = {
  tournament: '',
  club: '',
  dates: '',
  referee: '',
  lines: DEFAULT_JA_EXPENSES.lines.map((l) => ({
    label: l.label,
    quantity: '',
    unit: '',
  })) as Line[],
}

/** Note de frais du JA sans compte (PJA-95) : même PDF que dans l'app, données gardées dans le navigateur. */
export default function ExpensesTool() {
  const t = useT()
  const [f, setF] = useState(() => local.get('note-de-frais', start))
  useEffect(() => local.set('note-de-frais', f), [f])
  const setLine = (i: number, patch: Partial<Line>) =>
    setF({ ...f, lines: f.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) })

  function print() {
    track('outil-note-de-frais')
    printHtml(
      jaExpensesHtml({
        tournament: f.tournament,
        club: f.club,
        dates: f.dates,
        referee: f.referee,
        expenses: {
          lines: f.lines.map((l) => ({
            label: l.label,
            quantity: num(l.quantity),
            unitCents: Math.round(num(l.unit) * 100),
          })),
        },
      } as JaReport),
    )
  }

  return (
    <SitePage
      page="outil-note-de-frais"
      title="Note de frais de juge-arbitre padel"
      description="Note de frais du juge-arbitre en PDF, sans compte : indemnités, kilomètres, repas. Les données restent dans votre navigateur."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Note de frais du JA</Text>
      <Text style={site.p}>Les données restent dans ce navigateur, rien n'est envoyé.</Text>
      <View style={site.row}>
        <Field
          label={t('Tournoi')}
          value={f.tournament}
          onChangeText={(tournament) => setF({ ...f, tournament })}
        />
        <Field label={t('Club')} value={f.club} onChangeText={(club) => setF({ ...f, club })} />
        <Field label={t('Dates')} value={f.dates} onChangeText={(dates) => setF({ ...f, dates })} />
        <Field
          label={t('Juge-arbitre')}
          value={f.referee}
          onChangeText={(referee) => setF({ ...f, referee })}
        />
      </View>
      {f.lines.map((l, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lignes positionnelles, sans identifiant propre
        <View key={`${i}-${l.label}`} style={site.row}>
          <Field
            label={t('Poste')}
            value={l.label}
            onChangeText={(label) => setLine(i, { label })}
          />
          <Field
            label={t('Quantité')}
            value={l.quantity}
            onChangeText={(quantity) => setLine(i, { quantity })}
            keyboardType="decimal-pad"
          />
          <Field
            label={t('Prix unitaire (€)')}
            value={l.unit}
            onChangeText={(unit) => setLine(i, { unit })}
            keyboardType="decimal-pad"
          />
        </View>
      ))}
      <View style={site.actions}>
        <Button
          label={t('Ajouter un poste')}
          variant="discret"
          onPress={() => setF({ ...f, lines: [...f.lines, { label: '', quantity: '', unit: '' }] })}
        />
        <Button label={t('Imprimer (PDF)')} onPress={print} />
      </View>
      <Text style={site.p}>
        Dans Padel JA, la note se remplit avec le rapport du JA de chaque tournoi.
      </Text>
    </SitePage>
  )
}

import { Button, colors, fonts, rules } from '@padelja/design-system'
import { type CashSummary, PAYMENT_METHOD_LABELS } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

const euros = (c: number) =>
  (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
const MODES = ['ONLINE', 'CASH', 'CARD_ON_SITE', 'CHECK', 'TRANSFER']

/** CSV pour le trésorier : une ligne par encaissement, puis les totaux (séparateur ; pour Excel FR). */
function toCsv(s: CashSummary) {
  const num = (c: number) => (c / 100).toFixed(2).replace('.', ',')
  const rows = [['Paire', 'Épreuve', 'Mode', 'Montant', 'Date', 'Reste dû']]
  for (const p of s.pairs) {
    if (!p.payments.length) rows.push([p.team, p.event, '', '', '', num(p.remainingCents)])
    for (const [i, x] of p.payments.entries())
      rows.push([
        p.team,
        p.event,
        PAYMENT_METHOD_LABELS[x.method] ?? x.method,
        num(x.amountCents),
        new Date(x.at).toLocaleString('fr-FR'),
        i === p.payments.length - 1 ? num(p.remainingCents) : '',
      ])
  }
  rows.push([])
  for (const m of MODES)
    rows.push([`Total ${PAYMENT_METHOD_LABELS[m]}`, '', '', num(s.totals[m] ?? 0)])
  rows.push(['Total sur place', '', '', num(s.totals.onSite ?? 0)])
  rows.push(['Reste dû', '', '', num(s.totals.remaining ?? 0)])
  return rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\n')
}

/** Récapitulatif financier du tournoi (PJA-58) : solde par paire, total par mode, export trésorier. */
export default function CashScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<CashSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/payments/summary', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setData(res.data)
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useLive(id, 'ja', load)

  async function cancel(paymentId: string) {
    const { error: failure } = await api.DELETE(
      '/tournaments/{tournamentId}/payments/{paymentId}',
      {
        params: { path: { tournamentId: id, paymentId } },
      },
    )
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function exportCsv() {
    if (!data) return
    const content = `﻿${toCsv(data)}`
    const fileName = 'padelja-caisse.csv'
    if (Platform.OS === 'web') {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
      a.download = fileName
      a.click()
    } else await Share.share({ title: fileName, message: content })
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>
            RESTE DÛ {euros(data?.totals.remaining ?? 0)} · SUR PLACE{' '}
            {euros(data?.totals.onSite ?? 0)}
          </Text>
          <Text style={styles.title}>Caisse</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.totals}>
          {MODES.map((m) => (
            <View key={m} style={styles.total}>
              <Text style={styles.meta}>{PAYMENT_METHOD_LABELS[m]?.toUpperCase()}</Text>
              <Text style={styles.amount}>{euros(data?.totals[m] ?? 0)}</Text>
            </View>
          ))}
        </View>
        {data?.pairs.map((p) => (
          <View key={p.registrationId} style={styles.row}>
            <View style={styles.inline}>
              <View style={styles.grow}>
                <Text style={styles.label}>{p.team}</Text>
                <Text style={styles.meta}>
                  {p.event} · dû {euros(p.dueCents)} · en ligne {euros(p.onlineCents)} · sur place{' '}
                  {euros(p.onSiteCents)}
                </Text>
              </View>
              <Text style={[styles.amount, p.remainingCents > 0 && styles.error]}>
                {p.remainingCents > 0 ? `RESTE ${euros(p.remainingCents)}` : 'RÉGLÉ'}
              </Text>
            </View>
            {p.payments
              .filter((x) => x.method !== 'ONLINE')
              .map((x) => (
                <View key={x.id} style={styles.inline}>
                  <Text style={[styles.meta, styles.grow]}>
                    {PAYMENT_METHOD_LABELS[x.method]} {euros(x.amountCents)} ·{' '}
                    {new Date(x.at).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                  <Button label="Corriger" variant="discret" onPress={() => cancel(x.id)} />
                </View>
              ))}
          </View>
        ))}
        {data && !data.pairs.length ? (
          <Text style={styles.meta}>Aucune épreuve payante dans ce tournoi.</Text>
        ) : null}
        <Button label="Exporter en CSV" variant="contour" onPress={exportCsv} />
        {Platform.OS === 'web' ? (
          <Button label="Imprimer (PDF)" variant="contour" onPress={() => window.print()} />
        ) : null}
        <Button
          label="Retour au tournoi"
          variant="discret"
          onPress={() => router.replace({ pathname: '/tournoi/[id]', params: { id } })}
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 48, color: colors.encre },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  total: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    padding: 10,
    minWidth: 130,
    gap: 4,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, gap: 2 },
  row: { borderBottomWidth: rules.ligne, borderColor: colors.grisFond, paddingVertical: 8, gap: 4 },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 15,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  amount: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

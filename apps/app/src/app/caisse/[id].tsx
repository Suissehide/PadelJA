import {
  Button,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  PaymentRow,
  rules,
  Title,
} from '@padelja/design-system'
import { type CashSummary, PAYMENT_METHOD_LABELS } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type Column, DeskButton, desk, TableHead } from '@/components/Desk'
import { Stat } from '@/components/LiveBoard'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'
import { saveCsv } from '@/lib/print'

const euros = (c: number) =>
  (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
/** Chiffres de l'en-tête : à l'euro près. */
const whole = (c: number) => `${Math.round(c / 100).toLocaleString('fr-FR')} €`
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
  const [open, setOpen] = useState<string | null>(null)
  const [refund, setRefund] = useState({ partial: false, amount: '' })
  const desktop = useDesktop()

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

  /** Remboursement d'un paiement en ligne : total, ou le montant saisi (PJA-57). */
  async function refundOnline(paymentId: string) {
    const cents = Math.round(Number(refund.amount.replace(',', '.')) * 100)
    const { error: failure } = await api.POST(
      '/tournaments/{tournamentId}/payments/{paymentId}/refund',
      {
        params: { path: { tournamentId: id, paymentId } },
        body: {
          amountCents: refund.partial && cents > 0 ? cents : undefined,
          reason: 'Remboursement par le juge-arbitre',
        },
      },
    )
    setError(failure ? errorMessage(failure) : null)
    setRefund({ partial: false, amount: '' })
    load()
  }

  async function exportCsv() {
    if (data) await saveCsv('padelja-caisse.csv', toCsv(data))
  }

  if (desktop) {
    const t = data?.totals ?? {}
    const pair = data?.pairs.find((p) => p.registrationId === open)
    const online = pair?.payments.find((x) => x.method === 'ONLINE')
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${data?.pairs.length ?? 0} paires · ${euros(t.remaining ?? 0)} restant dû`}
          title="Paiements"
        >
          <View style={styles.stats}>
            <Stat label="En ligne" value={whole(t.ONLINE ?? 0)} />
            <Stat label="Sur place" value={whole(t.onSite ?? 0)} />
            <Stat label="À régler" value={whole(t.remaining ?? 0)} alert={(t.remaining ?? 0) > 0} />
            <Stat label="Remboursé" value={whole(t.refunded ?? 0)} />
          </View>
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            <TableHead columns={CASH_COLUMNS} />
            {data?.pairs.map((p) => {
              const modes = [
                ...new Set(p.payments.map((x) => PAYMENT_METHOD_LABELS[x.method] ?? x.method)),
              ]
              const refunded = p.refundedCents > 0 && p.onlineCents + p.onSiteCents === 0
              return (
                <View key={p.registrationId}>
                  <Pressable
                    onPress={() => {
                      setOpen(open === p.registrationId ? null : p.registrationId)
                      setRefund({ partial: false, amount: '' })
                    }}
                    style={open === p.registrationId && styles.selected}
                  >
                    <PaymentRow
                      team={p.team}
                      event={p.event}
                      amount={euros(p.dueCents || p.refundedCents)}
                      mode={modes.join(' · ') || '—'}
                      state={refunded ? 'rembourse' : p.remainingCents > 0 ? 'du' : 'paye'}
                      action={
                        p.remainingCents > 0 ? (
                          <Text style={desk.small}>Reste {euros(p.remainingCents)}</Text>
                        ) : null
                      }
                    />
                  </Pressable>
                  {open === p.registrationId
                    ? p.payments
                        .filter((x) => x.method !== 'ONLINE')
                        .map((x) => (
                          <View key={x.id} style={styles.deskPayment}>
                            <Meta style={styles.grow}>
                              {PAYMENT_METHOD_LABELS[x.method]} {euros(x.amountCents)} ·{' '}
                              {new Date(x.at).toLocaleTimeString('fr-FR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </Meta>
                            <DeskButton
                              label="Corriger"
                              tone="contour"
                              onPress={() => cancel(x.id)}
                            />
                          </View>
                        ))
                    : null}
                </View>
              )
            })}
            {data && !data.pairs.length ? (
              <Meta style={styles.deskPayment}>Aucune épreuve payante dans ce tournoi.</Meta>
            ) : null}
          </ScrollView>
          <View style={desk.side}>
            {pair && online ? (
              <>
                <Text style={desk.h2}>Rembourser</Text>
                <View style={styles.card}>
                  <Text style={desk.pair}>{pair.team}</Text>
                  <Text style={desk.body}>
                    {pair.event} · payé en ligne {euros(online.amountCents)}
                  </Text>
                </View>
                <Choices
                  options={[
                    { value: 'total', label: 'Total' },
                    { value: 'partial', label: 'Partiel' },
                  ]}
                  value={refund.partial ? 'partial' : 'total'}
                  onChange={(v) => setRefund({ partial: v === 'partial', amount: '' })}
                />
                {refund.partial ? (
                  <Field
                    label="Montant"
                    value={refund.amount}
                    onChangeText={(amount) => setRefund({ ...refund, amount })}
                    keyboardType="decimal-pad"
                    placeholder={(online.amountCents / 100).toFixed(2).replace('.', ',')}
                  />
                ) : null}
                <Text style={desk.body}>Remboursé sur la carte d’origine sous 5 à 10 jours.</Text>
                <DeskButton
                  label={`Rembourser ${refund.partial ? `${refund.amount || '…'} €` : euros(online.amountCents)}`}
                  onPress={() => refundOnline(online.id)}
                />
              </>
            ) : (
              <>
                <Text style={desk.h2}>Par mode</Text>
                {MODES.map((m) => (
                  <View key={m} style={styles.modeRow}>
                    <Text style={[desk.label, styles.grow]}>{PAYMENT_METHOD_LABELS[m]}</Text>
                    <Text style={desk.data}>{euros(t[m] ?? 0)}</Text>
                  </View>
                ))}
                <Text style={desk.body}>
                  Choisissez une paire payée en ligne pour la rembourser.
                </Text>
              </>
            )}
            {error ? <ErrorText>{error}</ErrorText> : null}
            <View style={styles.grow} />
            <View style={[styles.modeRow, styles.disputes]}>
              <Text style={[desk.label, styles.grow]}>Litiges Stripe</Text>
              <Text style={[desk.h2, (t.disputes ?? 0) > 0 && styles.alert]}>
                {t.disputes ?? 0} en cours
              </Text>
            </View>
            <DeskButton label="Exporter en CSV" tone="encre" onPress={exportCsv} />
            {Platform.OS === 'web' ? (
              <DeskButton label="Imprimer (PDF)" tone="contour" onPress={() => window.print()} />
            ) : null}
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>
            RESTE DÛ {euros(data?.totals.remaining ?? 0)} · SUR PLACE{' '}
            {euros(data?.totals.onSite ?? 0)}
          </Kicker>
          <Title>Caisse</Title>
        </Header>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <View style={styles.totals}>
          {MODES.map((m) => (
            <View key={m} style={styles.total}>
              <Meta>{PAYMENT_METHOD_LABELS[m]?.toUpperCase()}</Meta>
              <Text style={styles.amount}>{euros(data?.totals[m] ?? 0)}</Text>
            </View>
          ))}
        </View>
        {data?.pairs.map((p) => (
          <View key={p.registrationId} style={styles.row}>
            <View style={styles.inline}>
              <View style={styles.grow}>
                <Text style={styles.label}>{p.team}</Text>
                <Meta>
                  {p.event} · dû {euros(p.dueCents)} · en ligne {euros(p.onlineCents)} · sur place{' '}
                  {euros(p.onSiteCents)}
                </Meta>
              </View>
              <Text style={[styles.amount, p.remainingCents > 0 && styles.error]}>
                {p.remainingCents > 0 ? `RESTE ${euros(p.remainingCents)}` : 'RÉGLÉ'}
              </Text>
            </View>
            {p.payments
              .filter((x) => x.method !== 'ONLINE')
              .map((x) => (
                <View key={x.id} style={styles.inline}>
                  <Meta style={styles.grow}>
                    {PAYMENT_METHOD_LABELS[x.method]} {euros(x.amountCents)} ·{' '}
                    {new Date(x.at).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Meta>
                  <Button label="Corriger" variant="discret" onPress={() => cancel(x.id)} />
                </View>
              ))}
          </View>
        ))}
        {data && !data.pairs.length ? <Meta>Aucune épreuve payante dans ce tournoi.</Meta> : null}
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

const CASH_COLUMNS: Column[] = [
  { label: 'Paire', flex: 1 },
  { label: 'Montant', width: 120 },
  { label: 'Mode', width: 140 },
  { label: 'Statut', width: 220 },
]

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', borderWidth: 1.5, borderColor: colors.encre },
  deskPayment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: colors.grisFond,
  },
  selected: { backgroundColor: colors.blanc },
  card: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 14,
    gap: 4,
  },
  disputes: { borderTopWidth: 1.5, borderBottomWidth: 0 },
  alert: { color: colors.alerte },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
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
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  PaymentRow,
  PaymentTag,
  rules,
  Title,
  useToastError,
} from '@padelja/design-system'
import { type CashSummary, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { CashPanel } from '@/components/CashPanel'
import { type Column, DeskButton, desk, TableHead } from '@/components/Desk'
import { Stat } from '@/components/LiveBoard'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'
import { saveCsv } from '@/lib/print'

const euros = (c: number) =>
  (c / 100).toLocaleString(localeTag(), { style: 'currency', currency: 'EUR' })
/** Chiffres de l'en-tête : à l'euro près. */
const whole = (c: number) => tr.money(Math.round(c / 100) * 100)
const MODES = ['ONLINE', 'CASH', 'CARD_ON_SITE', 'CHECK', 'TRANSFER', 'WAIVED']

/** CSV pour le trésorier : une ligne par encaissement, puis les totaux (séparateur ; pour Excel FR). */
function toCsv(s: CashSummary) {
  const num = (c: number) => (c / 100).toFixed(2).replace('.', ',')
  const rows = [
    [
      tr('ja.paire'),
      tr('ja.epreuve'),
      tr('caisse.mode'),
      tr('ja.etat'),
      tr('caisse.montant'),
      tr('caisse.rendu'),
      tr('ja.date'),
      tr('ja.note'),
      tr('caisse.reste'),
    ],
  ]
  for (const p of s.pairs) {
    if (!p.payments.length)
      rows.push([p.team, tr.label(p.event), '', '', '', '', '', '', num(p.remainingCents)])
    for (const [i, x] of p.payments.entries())
      rows.push([
        p.team,
        tr.label(p.event),
        tr.label(PAYMENT_METHOD_LABELS[x.method] ?? x.method),
        tr.label(PAYMENT_STATUS_LABELS[x.status] ?? x.status),
        num(x.grossCents),
        x.refundedCents ? num(x.refundedCents) : '',
        new Date(x.at).toLocaleString(localeTag()),
        x.note ?? '',
        i === p.payments.length - 1 ? num(p.remainingCents) : '',
      ])
  }
  rows.push([])
  for (const m of MODES)
    rows.push([
      tr('caisse.total', { label: tr.label(PAYMENT_METHOD_LABELS[m]) }),
      '',
      '',
      num(s.totals[m] ?? 0),
    ])
  rows.push([tr('caisse.totalSurPlace'), '', '', num(s.totals.onSite ?? 0)])
  rows.push([tr('caisse.rembourse'), '', '', num(s.totals.refunded ?? 0)])
  rows.push([tr('caisse.reste'), '', '', num(s.totals.remaining ?? 0)])
  return rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(';')).join('\n')
}

/** Modes des paiements qui comptent encore (annulés, échecs et litiges perdus exclus). */
const modesOf = (p: CashSummary['pairs'][number]) =>
  [
    ...new Set(
      p.payments
        .filter((x) => x.amountCents > 0)
        .map((x) => tr.label(PAYMENT_METHOD_LABELS[x.method] ?? x.method)),
    ),
  ].join(' · ')

/** Récapitulatif financier du tournoi (PJA-58) : solde par paire, total par mode, export trésorier. */
export default function CashScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [data, setData] = useState<CashSummary | null>(null)
  const [, setError] = useToastError()
  const [open, setOpen] = useState<string | null>(null)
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

  async function exportCsv() {
    if (data) await saveCsv('padelja-caisse.csv', toCsv(data))
  }

  if (desktop) {
    const t = data?.totals ?? {}
    const pair = data?.pairs.find((p) => p.registrationId === open)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('caisse.pairesRestant', {
            n: data?.pairs.length ?? 0,
            remaining: euros(t.remaining ?? 0),
          })}
          title={tr('ja.paiements')}
        >
          <View style={styles.stats}>
            <Stat label={tr('mine.method.ONLINE')} value={whole(t.ONLINE ?? 0)} />
            <Stat label={tr('ja.surPlace')} value={whole(t.onSite ?? 0)} />
            <Stat
              label={tr('caisse.regler')}
              value={whole(t.remaining ?? 0)}
              alert={(t.remaining ?? 0) > 0}
            />
            <Stat label={tr('caisse.rembourse')} value={whole(t.refunded ?? 0)} />
          </View>
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            <TableHead columns={CASH_COLUMNS} />
            {data?.pairs.map((p) => (
              <Pressable
                key={p.registrationId}
                onPress={() => setOpen(open === p.registrationId ? null : p.registrationId)}
                style={open === p.registrationId && styles.selected}
              >
                <PaymentRow
                  team={p.team}
                  event={tr.label(p.event)}
                  amount={euros(p.dueCents || p.refundedCents)}
                  mode={modesOf(p) || '—'}
                  state={p.state}
                  action={
                    p.remainingCents > 0 && p.state !== 'du' ? (
                      <Text style={desk.small}>
                        {tr('caisse.reste2', { remainingCents: euros(p.remainingCents) })}
                      </Text>
                    ) : null
                  }
                />
              </Pressable>
            ))}
            {data && !data.pairs.length ? (
              <Meta style={styles.deskPayment}>{tr('caisse.aucuneEpreuvePayanteDans')}</Meta>
            ) : null}
          </ScrollView>
          <View style={desk.side}>
            {pair ? (
              <ScrollView style={styles.grow} contentContainerStyle={styles.sideScroll}>
                <CashPanel tournamentId={id} pair={pair} onChange={load} />
              </ScrollView>
            ) : (
              <>
                <Text style={desk.h2}>{tr('caisse.parMode')}</Text>
                {MODES.map((m) => (
                  <View key={m} style={styles.modeRow}>
                    <Text style={[desk.label, styles.grow]}>
                      {tr.label(PAYMENT_METHOD_LABELS[m])}
                    </Text>
                    <Text style={desk.data}>{euros(t[m] ?? 0)}</Text>
                  </View>
                ))}
                {(t.overpaid ?? 0) > 0 ? (
                  <View style={styles.modeRow}>
                    <Text style={[desk.label, styles.grow, styles.alert]}>
                      {tr('caisse.tropPercuRendre')}
                    </Text>
                    <Text style={[desk.data, styles.alert]}>{euros(t.overpaid ?? 0)}</Text>
                  </View>
                ) : null}
                <Text style={desk.body}>{tr('caisse.choisissezPairePourEncaisser')}</Text>
                <View style={styles.grow} />
              </>
            )}
            <View style={[styles.modeRow, styles.disputes]}>
              <Text style={[desk.label, styles.grow]}>{tr('caisse.litigesStripe')}</Text>
              <Text style={[desk.h2, (t.disputes ?? 0) > 0 && styles.alert]}>
                {tr('caisse.cours', { disputes: t.disputes ?? 0 })}
              </Text>
            </View>
            <DeskButton label={tr('ja.exporterCsv')} tone="encre" onPress={exportCsv} />
            {Platform.OS === 'web' ? (
              <DeskButton
                label={tr('caisse.imprimerPdf')}
                tone="contour"
                onPress={() => window.print()}
              />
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
            {tr('caisse.resteSurPlace', {
              remaining: euros(data?.totals.remaining ?? 0),
              onSite: euros(data?.totals.onSite ?? 0),
            })}
          </Kicker>
          <Title>{tr('caisse.caisse')}</Title>
        </Header>
        <View style={styles.totals}>
          {MODES.map((m) => (
            <View key={m} style={styles.total}>
              <Meta>{tr.label(PAYMENT_METHOD_LABELS[m])?.toUpperCase()}</Meta>
              <Text style={styles.amount}>{euros(data?.totals[m] ?? 0)}</Text>
            </View>
          ))}
        </View>
        {data?.pairs.map((p) => (
          <View key={p.registrationId} style={styles.row}>
            <Pressable
              style={styles.inline}
              onPress={() => setOpen(open === p.registrationId ? null : p.registrationId)}
            >
              <View style={styles.grow}>
                <Text style={styles.label}>{p.team}</Text>
                <Meta>
                  {tr('caisse.texte', {
                    event: tr.label(p.event),
                    dueCents: euros(p.dueCents),
                    detail: modesOf(p) ? ` · ${modesOf(p)}` : '',
                  })}
                </Meta>
              </View>
              <PaymentTag state={p.state} />
            </Pressable>
            {open === p.registrationId ? (
              <CashPanel tournamentId={id} pair={p} onChange={load} />
            ) : null}
          </View>
        ))}
        {data && !data.pairs.length ? <Meta>{tr('caisse.aucuneEpreuvePayanteDans')}</Meta> : null}
        <Button label={tr('ja.exporterCsv')} variant="contour" onPress={exportCsv} />
        {Platform.OS === 'web' ? (
          <Button
            label={tr('caisse.imprimerPdf')}
            variant="contour"
            onPress={() => window.print()}
          />
        ) : null}
        <BackButton
          label={tr('ja.retourTournoi')}
          onPress={() => router.replace({ pathname: '/tournoi/[id]', params: { id } })}
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const CASH_COLUMNS: Column[] = [
  {
    get label() {
      return tr('ja.paire')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('caisse.montant')
    },
    width: 120,
  },
  {
    get label() {
      return tr('caisse.mode')
    },
    width: 140,
  },
  {
    get label() {
      return tr('ja.statut')
    },
    width: 220,
  },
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
  sideScroll: { paddingBottom: 16 },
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
})

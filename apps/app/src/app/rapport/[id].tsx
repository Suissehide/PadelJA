import {
  Button,
  Choices,
  colors,
  Field,
  fonts,
  H2,
  Header,
  Kicker,
  Meta,
  Title,
  useToastError,
} from '@padelja/design-system'
import {
  expenseLabel,
  type JaReport,
  jaExpensesHtml,
  jaReportHtml,
  LOCALE_NAMES,
  type Locale,
  translateDates,
} from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskButton, desk } from '@/components/Desk'
import { Stat } from '@/components/LiveBoard'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { getLocale, localeTag, tr } from '@/lib/i18n'
import { printHtml } from '@/lib/print'

type Line = { label: string; quantity: string; unit: string }
const toLines = (r: JaReport): Line[] =>
  r.expenses.lines.map((l) => ({
    label: l.label,
    quantity: String(l.quantity),
    unit: (l.unitCents / 100).toFixed(2).replace('.', ','),
  }))
const num = (v: string) => Number(v.replace(',', '.')) || 0

/** Rapport du JA et note de frais (PJA-64) : incidents notés pendant le tournoi, PDF en un clic. */
export default function ReportScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [r, setR] = useState<JaReport | null>(null)
  const [kind, setKind] = useState<'INCIDENT' | 'DISPUTE'>('INCIDENT')
  const [text, setText] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const locale = getLocale()
  // Le français reste proposé, pour un document destiné à la FFT.
  const [docLocale, setDocLocale] = useState<Locale>(locale)
  const [, setError] = useToastError()
  const path = { tournamentId: id }

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/ja-report', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setR(res.data)
    setLines(toLines(res.data))
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  async function add() {
    const res = await api.POST('/tournaments/{tournamentId}/incidents', {
      params: { path },
      body: { kind, text },
    })
    if (!res.response.ok) return setError(errorMessage(res.error))
    setText('')
    load()
  }

  async function remove(incidentId: string) {
    await api.DELETE('/tournaments/{tournamentId}/incidents/{id}', {
      params: { path: { ...path, id: incidentId } },
    })
    load()
  }

  /** Enregistre le barème puis renvoie le rapport à jour. */
  async function saveExpenses() {
    const body = {
      lines: lines
        .filter((l) => l.label.trim())
        .map((l) => ({
          label: l.label.trim(),
          quantity: num(l.quantity),
          unitCents: Math.round(num(l.unit) * 100),
        })),
    }
    const res = await api.PUT('/tournaments/{tournamentId}/ja-expenses', { params: { path }, body })
    if (!res.response.ok) {
      setError(errorMessage(res.error))
      return null
    }
    setError(null)
    return r && { ...r, expenses: body }
  }

  const set = (i: number, patch: Partial<Line>) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const total = lines.reduce((s, l) => s + num(l.quantity) * num(l.unit), 0)

  const docLanguage =
    locale === 'fr' ? null : (
      <View style={styles.docLanguage}>
        <Text style={desk.label}>{tr('docLangue.label')}</Text>
        <Choices<Locale>
          options={[locale, 'fr' as const].map((value) => ({ value, label: LOCALE_NAMES[value] }))}
          value={docLocale}
          onChange={setDocLocale}
        />
      </View>
    )

  if (desktop) {
    const euros = (n: number) => tr.money(Math.round(n * 100), { cents: true })
    const unjustified = r?.forfeits.filter((f) => !f.justified).length ?? 0
    const hhmm = (iso: string) =>
      new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={r ? `${r.referee} · ${r.tournament} · ${translateDates(locale, r.dates)}` : ''}
          title={tr('ja.rapport')}
        />
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            <Text style={desk.h2}>{tr('rapport.incidents')}</Text>
            {r?.incidents.map((i) => (
              <View key={i.id} style={styles.incident}>
                <Text style={styles.time}>{hhmm(i.at)}</Text>
                <View style={styles.flex}>
                  <Text style={styles.incidentTitle}>
                    {i.kind === 'DISPUTE' ? tr('rapport.litige') : tr('rapport.incident')}
                    {i.context ? ` · ${tr.label(i.context)}` : ''}
                  </Text>
                  <Text style={desk.body}>{i.text}</Text>
                </View>
                <Text style={[desk.label, styles.link]} onPress={() => remove(i.id)}>
                  {tr('ja.retirer')}
                </Text>
              </View>
            ))}
            {r && !r.incidents.length ? (
              <Text style={desk.body}>{tr('rapport.aucunIncidentNotePour')}</Text>
            ) : null}
            <View style={styles.addIncident}>
              <Choices<'INCIDENT' | 'DISPUTE'>
                options={[
                  { value: 'INCIDENT', label: tr('rapport.incident') },
                  { value: 'DISPUTE', label: tr('rapport.litige') },
                ]}
                value={kind}
                onChange={setKind}
              />
              <View style={styles.flex}>
                <Field label={tr('rapport.ceQuiEstPasse')} value={text} onChangeText={setText} />
              </View>
              <DeskButton label={tr('rapport.noter')} onPress={add} disabled={!text.trim()} />
            </View>
            <View style={styles.stats}>
              <Stat
                label={tr('rapport.forfaitsNonJustifies')}
                value={String(unjustified)}
                alert={unjustified > 0}
              />
              <Stat
                label={tr('rapport.forfaitsJustifies')}
                value={String((r?.forfeits.length ?? 0) - unjustified)}
              />
              <Stat label={tr('rapport.boitesBalles')} value={String(r?.balls?.opened ?? 0)} />
            </View>
            {r?.forfeits.map((f) => (
              <Text key={`${f.event}${f.team}`} style={[desk.body, !f.justified && styles.error]}>
                {tr.label(f.event)} · {f.team} ·{' '}
                {f.justified ? tr('ja.justifie') : tr('ja.nonJustifie')}
                {f.reason ? ` · ${f.reason}` : ''}
              </Text>
            ))}
          </ScrollView>
          <View style={desk.side}>
            <ScrollView contentContainerStyle={styles.sideContent}>
              <Text style={desk.h2}>{tr('rapport.noteFrais')}</Text>
              {lines.map((l, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
                <View key={i} style={styles.expense}>
                  <View style={styles.flex}>
                    <Field
                      label={tr('rapport.poste')}
                      value={expenseLabel(locale, l.label)}
                      onChangeText={(v) => set(i, { label: v })}
                    />
                  </View>
                  <View style={styles.qty}>
                    <Field
                      label={tr('rapport.qte')}
                      value={l.quantity}
                      keyboardType="decimal-pad"
                      onChangeText={(v) => set(i, { quantity: v })}
                    />
                  </View>
                  <View style={styles.unit}>
                    <Field
                      label="€"
                      value={l.unit}
                      keyboardType="decimal-pad"
                      onChangeText={(v) => set(i, { unit: v })}
                    />
                  </View>
                </View>
              ))}
              <Text
                style={[desk.label, styles.link]}
                onPress={() => setLines([...lines, { label: '', quantity: '0', unit: '0' }])}
              >
                {tr('rapport.ajouterPoste')}
              </Text>
              <View style={styles.total}>
                <Text style={desk.h2}>{tr('common.total')}</Text>
                <Text style={styles.totalValue}>{euros(total)}</Text>
              </View>
              <Text style={desk.body}>{tr('rapport.verseeParClubOrganisateur')}</Text>
            </ScrollView>
            <View style={styles.sideFoot}>
              {docLanguage}
              <DeskButton
                label={tr('rapport.rapportJaPdf')}
                onPress={() => r && printHtml(jaReportHtml(r, docLocale))}
              />
              <DeskButton
                label={tr('rapport.noteFraisPdf')}
                tone="contour"
                onPress={async () => {
                  const next = await saveExpenses()
                  if (next) printHtml(jaExpensesHtml(next, docLocale))
                }}
              />
              <Text style={[desk.label, styles.link]} onPress={saveExpenses}>
                {tr('rapport.enregistrerNoteFrais')}
              </Text>
            </View>
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {r
              ? `${r.club.toUpperCase()} · ${translateDates(locale, r.dates)} · ${tr('rapportPdf.ja', { name: r.referee })}`
              : ''}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('rapport.rapportJa')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          <H2>{tr('rapport.incidentsLitiges')}</H2>
          <Choices<'INCIDENT' | 'DISPUTE'>
            options={[
              { value: 'INCIDENT', label: tr('rapport.incident') },
              { value: 'DISPUTE', label: tr('rapport.litige') },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Field label={tr('rapport.description')} value={text} onChangeText={setText} multiline />
          <Button label={tr('rapport.noterHorodate')} onPress={add} disabled={!text.trim()} />
          {r?.incidents.map((i) => (
            <View key={i.id} style={styles.row}>
              <Text style={styles.grow}>
                {new Date(i.at).toLocaleTimeString(localeTag(), {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · {i.kind === 'DISPUTE' ? tr('rapport.litige') : tr('rapport.incident')}
                {i.context ? ` · ${tr.label(i.context)}` : ''} · {i.text}
              </Text>
              <Button label={tr('ja.retirer')} variant="discret" onPress={() => remove(i.id)} />
            </View>
          ))}

          <H2>{tr('rapport.forfaits', { n: r?.forfeits.length ?? 0 })}</H2>
          {r?.forfeits.map((f) => (
            <Meta key={`${f.event}${f.team}`} style={!f.justified && styles.error}>
              {tr.label(f.event)} · {f.team} ·{' '}
              {f.justified ? tr('ja.justifie') : tr('ja.nonJustifie')}
              {f.reason ? ` · ${f.reason}` : ''}
            </Meta>
          ))}

          <H2>{tr('rapport.noteFrais2')}</H2>
          {lines.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
            <View key={i} style={styles.inline}>
              <View style={styles.wide}>
                <Field
                  label={tr('rapport.poste')}
                  value={expenseLabel(locale, l.label)}
                  onChangeText={(v) => set(i, { label: v })}
                />
              </View>
              <View style={styles.grow}>
                <Field
                  label={tr('rapport.quantite')}
                  value={l.quantity}
                  keyboardType="decimal-pad"
                  onChangeText={(v) => set(i, { quantity: v })}
                />
              </View>
              <View style={styles.grow}>
                <Field
                  label={tr('rapport.prixUnitaire')}
                  value={l.unit}
                  keyboardType="decimal-pad"
                  onChangeText={(v) => set(i, { unit: v })}
                />
              </View>
            </View>
          ))}
          <Button
            label={tr('rapport.poste2')}
            variant="discret"
            onPress={() => setLines([...lines, { label: '', quantity: '0', unit: '0' }])}
          />
          <Text style={styles.big}>
            {tr('rapport.total', {
              replace: total.toLocaleString(localeTag(), {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
            })}
          </Text>
          <Button
            label={tr('rapport.enregistrerNoteFrais')}
            variant="contour"
            onPress={saveExpenses}
          />

          <H2>{tr('ja.pdf')}</H2>
          {docLanguage}
          <Button
            label={tr('rapport.rapportJaPdf')}
            onPress={() => r && printHtml(jaReportHtml(r, docLocale))}
          />
          <Button
            label={tr('rapport.noteFraisPdf')}
            onPress={async () => {
              const next = await saveExpenses()
              if (next) printHtml(jaExpensesHtml(next, docLocale))
            }}
          />
          <BackButton
            label={tr('ja.retourTournoi')}
            onPress={() => router.replace({ pathname: '/tournoi/[id]', params: { id } })}
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  docLanguage: { gap: 6 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  grow: { flex: 1, fontFamily: fonts.mono, fontSize: 13, color: colors.encre },
  wide: { flex: 2 },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, color: colors.encre },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  flex: { flex: 1, gap: 4 },
  deskMain: { padding: 32, gap: 16 },
  incident: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    paddingBottom: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  time: { width: 70, fontFamily: fonts.display, fontSize: 26, color: colors.encre },
  incidentTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  link: { textDecorationLine: 'underline', textAlign: 'center' },
  addIncident: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  stats: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: colors.encre,
    alignSelf: 'flex-start',
  },
  sideContent: { gap: 12 },
  sideFoot: { gap: 12, paddingTop: 12 },
  expense: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  qty: { width: 70 },
  unit: { width: 90 },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 3,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  totalValue: { fontFamily: fonts.display, fontSize: 40, color: colors.encre },
})

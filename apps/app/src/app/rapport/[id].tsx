import {
  Button,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  H2,
  Header,
  Kicker,
  Meta,
  Title,
} from '@padelja/design-system'
import { type JaReport, jaExpensesHtml, jaReportHtml } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk } from '@/components/Desk'
import { Stat } from '@/components/LiveBoard'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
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
  const [error, setError] = useState<string | null>(null)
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

  if (desktop) {
    const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`
    const unjustified = r?.forfeits.filter((f) => !f.justified).length ?? 0
    const hhmm = (iso: string) =>
      new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={r ? `${r.referee} · ${r.tournament} · ${r.dates}` : ''}
          title="Rapport"
        />
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            <Text style={desk.h2}>Incidents</Text>
            {r?.incidents.map((i) => (
              <View key={i.id} style={styles.incident}>
                <Text style={styles.time}>{hhmm(i.at)}</Text>
                <View style={styles.flex}>
                  <Text style={styles.incidentTitle}>
                    {i.kind === 'DISPUTE' ? 'Litige' : 'Incident'}
                    {i.context ? ` · ${i.context}` : ''}
                  </Text>
                  <Text style={desk.body}>{i.text}</Text>
                </View>
                <Text style={[desk.label, styles.link]} onPress={() => remove(i.id)}>
                  Retirer
                </Text>
              </View>
            ))}
            {r && !r.incidents.length ? (
              <Text style={desk.body}>Aucun incident noté pour l’instant.</Text>
            ) : null}
            <View style={styles.addIncident}>
              <Choices<'INCIDENT' | 'DISPUTE'>
                options={[
                  { value: 'INCIDENT', label: 'Incident' },
                  { value: 'DISPUTE', label: 'Litige' },
                ]}
                value={kind}
                onChange={setKind}
              />
              <View style={styles.flex}>
                <Field label="Ce qui s’est passé" value={text} onChangeText={setText} />
              </View>
              <DeskButton label="Noter" onPress={add} disabled={!text.trim()} />
            </View>
            <View style={styles.stats}>
              <Stat
                label="Forfaits non justifiés"
                value={String(unjustified)}
                alert={unjustified > 0}
              />
              <Stat
                label="Forfaits justifiés"
                value={String((r?.forfeits.length ?? 0) - unjustified)}
              />
              <Stat label="Boîtes de balles" value={String(r?.balls?.opened ?? 0)} />
            </View>
            {r?.forfeits.map((f) => (
              <Text key={`${f.event}${f.team}`} style={[desk.body, !f.justified && styles.error]}>
                {f.event} · {f.team} · {f.justified ? 'justifié' : 'non justifié'}
                {f.reason ? ` · ${f.reason}` : ''}
              </Text>
            ))}
            {error ? <ErrorText>{error}</ErrorText> : null}
          </ScrollView>
          <View style={desk.side}>
            <ScrollView contentContainerStyle={styles.sideContent}>
              <Text style={desk.h2}>Note de frais</Text>
              {lines.map((l, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
                <View key={i} style={styles.expense}>
                  <View style={styles.flex}>
                    <Field
                      label="Poste"
                      value={l.label}
                      onChangeText={(v) => set(i, { label: v })}
                    />
                  </View>
                  <View style={styles.qty}>
                    <Field
                      label="Qté"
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
                + Ajouter un poste
              </Text>
              <View style={styles.total}>
                <Text style={desk.h2}>Total</Text>
                <Text style={styles.totalValue}>{euros(total)}</Text>
              </View>
              <Text style={desk.body}>Versée par le club organisateur.</Text>
            </ScrollView>
            <View style={styles.sideFoot}>
              <DeskButton
                label="Rapport du JA (PDF)"
                onPress={() => r && printHtml(jaReportHtml(r))}
              />
              <DeskButton
                label="Note de frais (PDF)"
                tone="contour"
                onPress={async () => {
                  const next = await saveExpenses()
                  if (next) printHtml(jaExpensesHtml(next))
                }}
              />
              <Text style={[desk.label, styles.link]} onPress={saveExpenses}>
                Enregistrer la note de frais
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
            {r ? `${r.club.toUpperCase()} · ${r.dates} · JA ${r.referee}` : ''}
          </Kicker>
          <Title style={desktop && deskScreen.title}>Rapport du JA</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {error ? <ErrorText>{error}</ErrorText> : null}

          <H2>INCIDENTS ET LITIGES</H2>
          <Choices<'INCIDENT' | 'DISPUTE'>
            options={[
              { value: 'INCIDENT', label: 'Incident' },
              { value: 'DISPUTE', label: 'Litige' },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Field label="Description" value={text} onChangeText={setText} multiline />
          <Button label="Noter (horodaté)" onPress={add} disabled={!text.trim()} />
          {r?.incidents.map((i) => (
            <View key={i.id} style={styles.row}>
              <Text style={styles.grow}>
                {new Date(i.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}{' '}
                · {i.kind === 'DISPUTE' ? 'Litige' : 'Incident'}
                {i.context ? ` · ${i.context}` : ''} · {i.text}
              </Text>
              <Button label="Retirer" variant="discret" onPress={() => remove(i.id)} />
            </View>
          ))}

          <H2>FORFAITS ({r?.forfeits.length ?? 0})</H2>
          {r?.forfeits.map((f) => (
            <Meta key={`${f.event}${f.team}`} style={!f.justified && styles.error}>
              {f.event} · {f.team} · {f.justified ? 'justifié' : 'non justifié'}
              {f.reason ? ` · ${f.reason}` : ''}
            </Meta>
          ))}

          <H2>NOTE DE FRAIS</H2>
          {lines.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
            <View key={i} style={styles.inline}>
              <View style={styles.wide}>
                <Field label="Poste" value={l.label} onChangeText={(v) => set(i, { label: v })} />
              </View>
              <View style={styles.grow}>
                <Field
                  label="Quantité"
                  value={l.quantity}
                  keyboardType="decimal-pad"
                  onChangeText={(v) => set(i, { quantity: v })}
                />
              </View>
              <View style={styles.grow}>
                <Field
                  label="Prix unitaire €"
                  value={l.unit}
                  keyboardType="decimal-pad"
                  onChangeText={(v) => set(i, { unit: v })}
                />
              </View>
            </View>
          ))}
          <Button
            label="+ poste"
            variant="discret"
            onPress={() => setLines([...lines, { label: '', quantity: '0', unit: '0' }])}
          />
          <Text style={styles.big}>Total {total.toFixed(2).replace('.', ',')} €</Text>
          <Button label="Enregistrer la note de frais" variant="contour" onPress={saveExpenses} />

          <H2>PDF</H2>
          <Button label="Rapport du JA (PDF)" onPress={() => r && printHtml(jaReportHtml(r))} />
          <Button
            label="Note de frais (PDF)"
            onPress={async () => {
              const next = await saveExpenses()
              if (next) printHtml(jaExpensesHtml(next))
            }}
          />
          <Button
            label="Retour au tournoi"
            variant="discret"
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

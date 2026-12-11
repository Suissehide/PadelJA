import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import { type JaReport, jaExpensesHtml, jaReportHtml } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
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

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {r ? `${r.club.toUpperCase()} · ${r.dates} · JA ${r.referee}` : ''}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Rapport du JA</Text>
        </View>
        <DeskBody desktop={desktop}>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Text style={styles.h2}>INCIDENTS ET LITIGES</Text>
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

          <Text style={styles.h2}>FORFAITS ({r?.forfeits.length ?? 0})</Text>
          {r?.forfeits.map((f) => (
            <Text key={`${f.event}${f.team}`} style={[styles.meta, !f.justified && styles.error]}>
              {f.event} · {f.team} · {f.justified ? 'justifié' : 'non justifié'}
              {f.reason ? ` · ${f.reason}` : ''}
            </Text>
          ))}

          <Text style={styles.h2}>NOTE DE FRAIS</Text>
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

          <Text style={styles.h2}>PDF</Text>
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
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  grow: { flex: 1, fontFamily: fonts.mono, fontSize: 13, color: colors.encre },
  wide: { flex: 2 },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

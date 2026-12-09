import { Button, colors, Field, fonts } from '@padelja/design-system'
import { type MonthlyReport, monthlyReportHtml } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Switch, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { printHtml } from '@/lib/print'

const lastMonth = () => {
  const d = new Date()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() - 1)
  return d.toISOString().slice(0, 7)
}

/** Bilan mensuel (PJA-107) : celui envoyé le 1er, pour n'importe quel mois, imprimable en PDF ; envoi désactivable. */
export function MonthlyReportCard({ clubId }: { clubId: string }) {
  const [month, setMonth] = useState(lastMonth())
  const [report, setReport] = useState<MonthlyReport | null>(null)
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/clubs/{clubId}/monthly-report', {
      params: { path: { clubId }, query: { month } },
    })
    setReport(res.data ?? null)
    const failure = (res as { error?: unknown }).error
    setError(failure ? errorMessage(failure) : null)
  }, [clubId, month])
  // biome-ignore lint/correctness/useExhaustiveDependencies: chargé à l'ouverture, puis sur « Afficher »
  useEffect(() => {
    load()
    api
      .GET('/clubs/{clubId}', { params: { path: { clubId } } })
      .then((r) => setEnabled(r.data?.monthlyReport ?? true))
  }, [clubId])

  async function toggle(v: boolean) {
    setEnabled(v)
    const res = await api.PATCH('/clubs/{clubId}', {
      params: { path: { clubId } },
      body: { monthlyReport: v },
    })
    if (!res.data) {
      setEnabled(!v)
      setError(errorMessage(res.error))
    }
  }

  const c = report?.current
  return (
    <View style={styles.box}>
      <Text style={styles.h2}>BILAN MENSUEL</Text>
      <View style={styles.inline}>
        <View style={styles.field}>
          <Field label="Mois (AAAA-MM)" value={month} onChangeText={setMonth} />
        </View>
        <Button label="Afficher" variant="contour" onPress={load} />
        {report ? (
          <Button
            label="Imprimer en PDF"
            variant="contour"
            onPress={() => printHtml(monthlyReportHtml(report, ''))}
          />
        ) : null}
      </View>
      {c ? (
        <Text style={styles.meta}>
          {report?.empty
            ? 'Rien ce mois-ci : pas de bilan envoyé.'
            : `${c.tournaments} tournois · ${c.teams} paires · remplissage ${Math.round(c.fill * 100)} % · ${c.visitors} visiteurs`}
        </Text>
      ) : null}
      {enabled !== null ? (
        <View style={styles.inline}>
          <Switch
            value={enabled}
            onValueChange={toggle}
            accessibilityLabel="Recevoir le bilan par e-mail"
          />
          <Text style={styles.meta}>
            Recevoir le bilan par e-mail le 1er du mois (admins du club)
          </Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 12 },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  field: { minWidth: 160 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

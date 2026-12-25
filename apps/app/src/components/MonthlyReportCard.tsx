import { Button, colors, Field, fonts, Meta, Switch, useToastError } from '@padelja/design-system'
import { type MonthlyReport, monthlyReportHtml } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { printHtml } from '@/lib/print'

const lastMonth = () => {
  const d = new Date()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() - 1)
  return d.toISOString().slice(0, 7)
}

/** Bilan mensuel (PJA-107) : celui envoyé le 1er, pour n'importe quel mois, imprimable en PDF ; envoi désactivable. */
/** `bare` : sans son intertitre, quand la page affiche déjà « Bilan mensuel ». */
export function MonthlyReportCard({ clubId, bare }: { clubId: string; bare?: boolean }) {
  const [month, setMonth] = useState(lastMonth())
  const [report, setReport] = useState<MonthlyReport | null>(null)
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [, setError] = useToastError()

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
      {bare ? null : <Text style={styles.h2}>{tr('monthlyReportCard.bilanMensuel')}</Text>}
      <View style={styles.inline}>
        <View style={styles.field}>
          <Field label={tr('monthlyReportCard.moisAaaaMm')} value={month} onChangeText={setMonth} />
        </View>
        <Button label={tr('ja.afficher')} variant="contour" onPress={load} />
        {report ? (
          <Button
            label={tr('monthlyReportCard.imprimerPdf')}
            variant="contour"
            onPress={() => printHtml(monthlyReportHtml(report, ''))}
          />
        ) : null}
      </View>
      {c ? (
        <Meta>
          {report?.empty
            ? tr('monthlyReportCard.rienCeMoisCi')
            : tr('monthlyReportCard.tournoisPairesRemplissageVisiteurs', {
                tournaments: c.tournaments,
                teams: c.teams,
                fill: Math.round(c.fill * 100),
                visitors: c.visitors,
              })}
        </Meta>
      ) : null}
      {enabled !== null ? (
        <Switch
          value={enabled}
          onChange={toggle}
          label={tr('monthlyReportCard.recevoirBilanParE')}
          detail={tr('monthlyReportCard.envoyeAdminsClub')}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 12 },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  // Boutons alignés sur la case du champ, pas sur son libellé
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  field: { minWidth: 160 },
})

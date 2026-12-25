import { Button, colors, Field, fonts, Meta, useToastError } from '@padelja/design-system'
import { defaultCutDays } from '@padelja/fft-rules'
import type { CutPreview, EventRegistrations } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

const local = (iso: string) => new Date(iso).toLocaleString('sv-SE').slice(0, 16)

/**
 * Cut de l'épreuve (PJA-103) : date réglable (défaut FFT selon la catégorie), aperçu des paires
 * retenues au poids, lancement immédiat. Le serveur l'exécute seul à la date réglée.
 */
export function CutSettings({
  tournamentId,
  eventId,
  category,
  startsOn,
  list,
  onChange,
}: {
  tournamentId: string
  eventId: string
  category: string
  startsOn: string
  list: EventRegistrations
  onChange: () => void
}) {
  const path = { tournamentId, eventId }
  const [cut, setCut] = useState<CutPreview | null>(null)
  const [value, setValue] = useState('')
  const [, setError] = useToastError()
  const days = defaultCutDays(category)

  const load = useCallback(async () => {
    const { data } = await api.GET(
      '/tournaments/{tournamentId}/events/{eventId}/registrations/cut',
      {
        params: { path: { tournamentId, eventId } },
      },
    )
    if (data) {
      setCut(data)
      setValue(data.cutAt ? local(data.cutAt) : '')
    }
  }, [tournamentId, eventId])
  // biome-ignore lint/correctness/useExhaustiveDependencies: recharge quand la liste change
  useEffect(() => {
    load()
  }, [load, list])

  async function save(text: string) {
    const date = text.trim() ? new Date(text.trim().replace(' ', 'T')) : null
    if (date && Number.isNaN(date.getTime())) return setError(tr('cutSettings.cutFormatAaaaMm'))
    const { error: failure } = await api.PATCH('/tournaments/{tournamentId}/events/{eventId}', {
      params: { path },
      body: { cutAt: date?.toISOString() ?? null },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function runNow() {
    const { error: failure } = await api.POST(
      '/tournaments/{tournamentId}/events/{eventId}/registrations/cut',
      { params: { path } },
    )
    setError(failure ? errorMessage(failure) : null)
    onChange()
  }

  const fftDefault = () => {
    if (!days) return
    const d = new Date(`${startsOn}T23:59`)
    d.setDate(d.getDate() - days)
    save(local(d.toISOString()))
  }
  const name = (id: string) => {
    const r = list.registrations.find((x) => x.id === id)
    return r ? `${r.players.map((p) => p.lastName).join(' / ')} (${r.weight ?? 'NC'})` : id
  }

  return (
    <View style={styles.box}>
      <Meta>
        {cut?.cutDoneAt
          ? tr('cutSettings.cutExecute', {
              value: new Date(cut.cutDoneAt).toLocaleString(localeTag()),
            })
          : cut?.cutAt
            ? tr('cutSettings.cutExecuteraSeulCette')
            : tr('cutSettings.pasCutPairesEntrent')}
        {days ? tr('cutSettings.defautFft', { category, days }) : ''}
      </Meta>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('cutSettings.dateHeureCutVide')}
            value={value}
            onChangeText={setValue}
            placeholder="2027-02-27 23:59"
          />
        </View>
        <Button label={tr('common.save')} variant="contour" onPress={() => save(value)} />
      </View>
      <View style={styles.inline}>
        {days && !cut?.cutAt ? (
          <Button
            label={tr('cutSettings.regler', { days })}
            variant="contour"
            onPress={fftDefault}
          />
        ) : null}
        <Button label={tr('cutSettings.lancerCutMaintenant')} variant="contour" onPress={runNow} />
      </View>
      {cut && (cut.retained.length || cut.waitlist.length) ? (
        <>
          <Text style={styles.label}>
            {tr('cutSettings.retenuesAttente', {
              when: cut.cutDoneAt
                ? tr('cutSettings.resultat')
                : tr('cutSettings.apercuSiCutPassait'),
              n: cut.retained.length,
              n2: cut.waitlist.length,
            })}
          </Text>
          {cut.waitlist.map((id, i) => (
            <Meta key={id}>{tr('cutSettings.attente', { index: i + 1, id: name(id) })}</Meta>
          ))}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 200 },
  label: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
})

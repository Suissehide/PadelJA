import { Button, colors, Field, fonts } from '@padelja/design-system'
import { defaultCutDays } from '@padelja/fft-rules'
import type { CutPreview, EventRegistrations } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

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
  const [error, setError] = useState<string | null>(null)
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
    if (date && Number.isNaN(date.getTime())) return setError('Cut : format AAAA-MM-JJ HH:MM')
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
      <Text style={styles.meta}>
        {cut?.cutDoneAt
          ? `Cut exécuté le ${new Date(cut.cutDoneAt).toLocaleString('fr-FR')}.`
          : cut?.cutAt
            ? 'Le cut s’exécutera seul à cette date. Le reporter : changer la date ; l’annuler : la vider.'
            : 'Pas de cut : les paires entrent dans l’ordre d’arrivée.'}
        {days ? ` Défaut FFT en ${category} : J-${days}.` : ''}
      </Text>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Date et heure du cut (vide = pas de cut)"
            value={value}
            onChangeText={setValue}
            placeholder="2027-02-27 23:59"
          />
        </View>
        <Button label="Enregistrer" variant="contour" onPress={() => save(value)} />
      </View>
      <View style={styles.inline}>
        {days && !cut?.cutAt ? (
          <Button label={`Régler à J-${days}`} variant="contour" onPress={fftDefault} />
        ) : null}
        <Button label="Lancer le cut maintenant" variant="contour" onPress={runNow} />
      </View>
      {cut && (cut.retained.length || cut.waitlist.length) ? (
        <>
          <Text style={styles.label}>
            {cut.cutDoneAt ? 'Résultat' : 'Aperçu si le cut passait maintenant'} :{' '}
            {cut.retained.length} retenues, {cut.waitlist.length} en attente
          </Text>
          {cut.waitlist.map((id, i) => (
            <Text key={id} style={styles.meta}>
              Attente {i + 1} · {name(id)}
            </Text>
          ))}
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 200 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  label: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

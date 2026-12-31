import { Button, colors, Field, fonts, Meta, rules, useToast } from '@padelja/design-system'
import type { Invitation, MyClub } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { chooseClub } from '@/lib/storage'

/**
 * Club provisoire (PJA-134) : le JA le tient tant que le vrai club n'est pas sur Padel JA. Il corrige son nom
 * et sa ville, et lui envoie le lien de reprise le jour où il arrive.
 */
export function ProvisionalClub({
  club,
  desktop,
  onSaved,
}: {
  club: MyClub
  desktop: boolean
  onSaved: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(club.name)
  const [city, setCity] = useState(club.city ?? '')
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const params = { path: { clubId: club.id } }
  const dirty = name.trim() !== club.name || city.trim() !== (club.city ?? '')

  const load = useCallback(async () => {
    const { data } = await api.GET('/clubs/{clubId}/invitations', {
      params: { path: { clubId: club.id } },
    })
    setPending(data?.find((i) => i.role === 'ADMIN') ?? null)
  }, [club.id])
  useEffect(() => {
    load()
  }, [load])

  async function save() {
    setBusy(true)
    const { data, error } = await api.PATCH('/clubs/{clubId}', {
      params,
      body: { name: name.trim(), city: city.trim() || null },
    })
    setBusy(false)
    if (!data) return toast.error(errorMessage(error))
    toast.success(tr('sansClub.enregistre'))
    chooseClub(club.id)
    onSaved()
  }

  async function send() {
    setBusy(true)
    const { data, error } = await api.POST('/clubs/{clubId}/handover', {
      params,
      body: { email: email.trim() },
    })
    setBusy(false)
    if (!data) return toast.error(errorMessage(error))
    setEmail('')
    setPending(data)
    toast.success(tr('sansClub.lienEnvoye', { email: data.email }))
  }

  async function cancel() {
    if (!pending) return
    const { error } = await api.DELETE('/clubs/{clubId}/invitations/{invitationId}', {
      params: { path: { clubId: club.id, invitationId: pending.id } },
    })
    if (error) return toast.error(errorMessage(error))
    setPending(null)
    toast.success(tr('sansClub.lienAnnule'))
  }

  const title = [styles.title, desktop && styles.titleDesk]
  const row = desktop ? styles.row : styles.column
  const grow = desktop ? styles.grow : undefined
  return (
    <View style={styles.wrap}>
      <Text style={title}>{tr('sansClub.provisoire')}</Text>
      <Text style={styles.text}>{tr('sansClub.provisoireTexte', { name: club.name })}</Text>
      <View style={row}>
        <View style={grow}>
          <Field label={tr('ja.nomClub')} value={name} onChangeText={setName} />
        </View>
        <View style={grow}>
          <Field label={tr('ja.ville')} value={city} onChangeText={setCity} />
        </View>
        <Button
          label={tr('common.save')}
          variant="contour"
          disabled={!dirty || !name.trim() || busy}
          onPress={save}
        />
      </View>

      <Text style={title}>{tr('sansClub.transmettre')}</Text>
      <Text style={styles.text}>{tr('sansClub.transmettreTexte')}</Text>
      {pending ? (
        <View style={styles.pending}>
          <Meta>
            {tr('sansClub.lienEnAttente', {
              email: pending.email,
              date: new Date(pending.expiresAt).toLocaleDateString(localeTag()),
            })}
          </Meta>
          <Button label={tr('sansClub.annulerLien')} variant="discret" onPress={cancel} />
        </View>
      ) : null}
      <View style={row}>
        <View style={grow}>
          <Field
            label={tr('sansClub.emailClub')}
            value={email}
            onChangeText={setEmail}
            placeholder="contact@club.fr"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        <Button
          label={tr('sansClub.envoyerLien')}
          disabled={!email.includes('@') || busy}
          onPress={send}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.encre,
    textTransform: 'uppercase',
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 6,
    marginTop: 12,
  },
  titleDesk: { fontSize: 40, lineHeight: 44 },
  text: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: colors.encre,
    maxWidth: 760,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  column: { gap: 12, alignItems: 'stretch' },
  grow: { flex: 1, minWidth: 0 },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
})

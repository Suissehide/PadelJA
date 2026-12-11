import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import type { AvailabilitySlots, ManagedRegistration } from '@padelja/shared'
import { Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import { api, errorMessage } from '@/lib/api'
import { payOnline } from '@/lib/payments'

const STATUS: Record<string, string> = {
  CONFIRMED: 'Inscrite',
  WILDCARD: 'Inscrite (wild card)',
  QUALIFYING: 'Qualifications',
  WAITLIST: 'Liste d’attente',
  PENDING_VALIDATION: 'En attente de validation',
  WITHDRAWN: 'Désistée',
}

/** Lien de gestion d'une inscription en ligne (PJA-53) : voir, modifier le contact, se désister, sans compte. */
export default function GererInscription() {
  const { token, paiement } = useLocalSearchParams<{ token: string; paiement?: string }>()
  const [r, setR] = useState<ManagedRegistration | null>(null)
  const [form, setForm] = useState<{
    email: string
    phone: string
    availability: string
    availabilitySlots: AvailabilitySlots
  }>({ email: '', phone: '', availability: '', availabilitySlots: null })
  const [confirm, setConfirm] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const show = useCallback((data: ManagedRegistration) => {
    setR(data)
    setForm({
      email: data.email ?? '',
      phone: data.phone ?? '',
      availability: data.availability ?? '',
      availabilitySlots: data.availabilitySlots,
    })
  }, [])
  useEffect(() => {
    api
      .GET('/public/registrations/{token}', { params: { path: { token } } })
      .then((res) => (res.data ? show(res.data) : setError(errorMessage(res.error))))
  }, [token, show])

  async function save() {
    setError(null)
    const res = await api.PUT('/public/registrations/{token}', {
      params: { path: { token } },
      body: form,
    })
    if (res.data) {
      show(res.data)
      setMessage('Contact mis à jour')
    } else setError(errorMessage(res.error))
  }

  /** Place offerte depuis la liste d'attente : la paire la confirme avant l'échéance. */
  async function accept() {
    setError(null)
    const res = await api.POST('/public/registrations/{token}/confirm', {
      params: { path: { token } },
    })
    if (res.data) {
      show(res.data)
      setMessage('Place confirmée : ta paire est au tableau')
    } else setError(errorMessage(res.error))
  }

  async function withdraw() {
    setError(null)
    const res = await api.POST('/public/registrations/{token}/withdraw', {
      params: { path: { token } },
    })
    setConfirm(false)
    if (res.data) {
      show(res.data)
      setMessage('Désistement enregistré : la place est rendue')
    } else setError(errorMessage(res.error))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {r ? (
          <>
            <Text style={styles.kicker}>
              {r.tournament.toUpperCase()} · {r.eventLabel}
            </Text>
            <Text style={styles.title}>
              {STATUS[r.status] ?? r.status}
              {r.status === 'WAITLIST' && r.waitlistRank ? ` n° ${r.waitlistRank}` : ''}
            </Text>
            {r.players.map((p) => (
              <Text key={p.licence} style={styles.big}>
                {p.lastName} {p.firstName} <Text style={styles.meta}>· {p.licence}</Text>
              </Text>
            ))}
            {message ? <Text style={styles.ok}>{message}</Text> : null}
            {r.paid ? (
              <Text style={styles.ok}>Inscription payée</Text>
            ) : paiement === 'ok' ? (
              <Text style={styles.ok}>Paiement reçu : la confirmation arrive par e-mail.</Text>
            ) : null}
            {r.amountDueCents && r.offerExpiresAt ? (
              <View style={styles.block}>
                <Text style={styles.ok}>
                  Place réservée : règle l’inscription avant le{' '}
                  {new Date(r.offerExpiresAt).toLocaleString('fr-FR', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                  , sinon elle passe à la paire suivante.
                </Text>
                <Button
                  label={`Payer ${(r.amountDueCents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`}
                  onPress={() => payOnline(token, setError)}
                />
              </View>
            ) : r.offerExpiresAt ? (
              <View style={styles.block}>
                <Text style={styles.ok}>
                  Une place s’est libérée : confirme-la avant le{' '}
                  {new Date(r.offerExpiresAt).toLocaleString('fr-FR', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                  , sinon elle passe à la paire suivante.
                </Text>
                <Button label="Confirmer ma place" onPress={accept} />
              </View>
            ) : null}
            {r.canChange ? (
              <>
                <View style={styles.block}>
                  <Text style={styles.kicker}>CONTACT DU CAPITAINE</Text>
                  <Field
                    label="E-mail"
                    value={form.email}
                    onChangeText={(email) => setForm({ ...form, email })}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <Field
                    label="Mobile"
                    value={form.phone}
                    onChangeText={(phone) => setForm({ ...form, phone })}
                    keyboardType="phone-pad"
                  />
                  <Field
                    label="Disponibilités"
                    value={form.availability}
                    onChangeText={(availability) => setForm({ ...form, availability })}
                  />
                  {r ? (
                    <AvailabilityEditor
                      value={form.availabilitySlots}
                      onChange={(availabilitySlots) => setForm({ ...form, availabilitySlots })}
                    />
                  ) : null}
                  <Button label="Enregistrer" variant="contour" onPress={save} />
                </View>
                <View style={styles.block}>
                  {confirm ? (
                    <>
                      <Text style={styles.meta}>
                        La paire quitte l’épreuve et sa place passe à la liste d’attente. Pour
                        revenir, il faudra se réinscrire.
                      </Text>
                      <Button label="Confirmer le désistement" onPress={withdraw} />
                      <Button label="Annuler" variant="discret" onPress={() => setConfirm(false)} />
                    </>
                  ) : (
                    <Button
                      label="Se désister"
                      variant="discret"
                      onPress={() => setConfirm(true)}
                    />
                  )}
                </View>
              </>
            ) : r.status !== 'WITHDRAWN' ? (
              <Text style={styles.meta}>
                Les tableaux sont publiés : pour tout changement, contacte le juge-arbitre.
              </Text>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Link href={{ pathname: '/t/[code]', params: { code: r.code } }} style={styles.link}>
              Page du tournoi
            </Link>
          </>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  block: { gap: 10, borderTopWidth: rules.ligne, borderColor: colors.encre, paddingTop: 12 },
  big: { fontFamily: fonts.monoMedium, fontSize: 18, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  ok: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
})

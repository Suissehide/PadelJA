import {
  Button,
  colors,
  ErrorText,
  Field,
  fonts,
  Kicker,
  Meta,
  rules,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { AvailabilitySlots, ManagedRegistration } from '@padelja/shared'
import { Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import { SharesToPay } from '@/components/SharesToPay'
import { api, errorMessage } from '@/lib/api'
import { payOnline, payShare } from '@/lib/payments'

const STATUS: Record<string, string> = {
  CONFIRMED: 'Inscrite',
  WILDCARD: 'Inscrite (wild card)',
  QUALIFYING: 'Qualifications',
  WAITLIST: 'Liste d’attente',
  PENDING_VALIDATION: 'En attente de validation',
  WITHDRAWN: 'Désistée',
  SOLO: 'Seul, en attente d’un partenaire',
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
  const [, setMessage] = useToastSuccess()
  const [error, setError] = useToastError()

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
            <Kicker>
              {r.tournament.toUpperCase()} · {r.eventLabel}
            </Kicker>
            <Text style={styles.title}>
              {STATUS[r.status] ?? r.status}
              {r.status === 'WAITLIST' && r.waitlistRank ? ` n° ${r.waitlistRank}` : ''}
            </Text>
            {r.players.map((p) => (
              <Text key={p.licence} style={styles.big}>
                {p.lastName} {p.firstName} <Meta>· {p.licence}</Meta>
              </Text>
            ))}
            {r.status === 'SOLO' ? (
              <Meta>
                Tu es inscrit seul : le juge-arbitre te trouvera un partenaire et tu seras prévenu
                par e-mail, avec le lien pour payer ta part.
              </Meta>
            ) : null}
            {r.paid && r.shares.some((x) => x.priceCents > 0) ? (
              <Text style={styles.ok}>Inscription payée</Text>
            ) : paiement === 'ok' ? (
              <Text style={styles.ok}>Paiement reçu : la confirmation arrive par e-mail.</Text>
            ) : null}
            {r.amountDueCents && r.offerExpiresAt ? (
              <View style={styles.block}>
                <Text style={styles.ok}>
                  Place réservée : chaque joueur règle sa part avant le{' '}
                  {new Date(r.offerExpiresAt).toLocaleString('fr-FR', {
                    dateStyle: 'full',
                    timeStyle: 'short',
                  })}
                  , sinon elle passe à la paire suivante.
                </Text>
                <SharesToPay
                  shares={r.shares}
                  feeCents={r.feeCents}
                  payable
                  onPay={(shareId) => {
                    const share = r.shares.find((x) => x.id === shareId)
                    if (share) payShare(share.payUrl.split('/').pop() ?? '', false, setError)
                    else payOnline(token, setError)
                  }}
                  onCopy={(url) => {
                    navigator.clipboard?.writeText(url)
                    setMessage('Lien copié : envoie-le à ton partenaire')
                  }}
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
                  <Kicker>CONTACT DU CAPITAINE</Kicker>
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
                      <Meta>
                        La paire quitte l’épreuve et sa place passe à la liste d’attente. Pour
                        revenir, il faudra se réinscrire.
                      </Meta>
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
              <Meta>
                Les tableaux sont publiés : pour tout changement, contacte le juge-arbitre.
              </Meta>
            ) : null}
            <Link href={{ pathname: '/t/[code]', params: { code: r.code } }} style={styles.link}>
              Page du tournoi
            </Link>
          </>
        ) : error ? (
          <ErrorText>{error}</ErrorText>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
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
  ok: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
})

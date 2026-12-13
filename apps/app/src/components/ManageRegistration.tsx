import {
  Button,
  colors,
  ErrorText,
  Field,
  fonts,
  Kicker,
  Meta,
  rules,
  SidePanel,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { AvailabilitySlots, ManagedRegistration } from '@padelja/shared'
import { Link } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SharesToPay } from '@/components/SharesToPay'
import { api, errorMessage } from '@/lib/api'
import { payOnline, payShare } from '@/lib/payments'

/**
 * « Gérer mon inscription » en panneau latéral (inscription, Mes tournois). Les disponibilités
 * ne s'y règlent pas : elles viennent du profil joueur, envoyées telles quelles à l'enregistrement.
 */
export function ManageRegistrationPanel({
  token,
  onClose,
  onEditPair,
  onChange,
}: {
  /** null : panneau fermé. */
  token: string | null
  onClose: () => void
  onEditPair?: () => void
  onChange?: (r: ManagedRegistration) => void
}) {
  return (
    <SidePanel
      open={!!token}
      onClose={onClose}
      label="Gérer mon inscription"
      width={480}
      head={<Text style={styles.panelTitle}>MON INSCRIPTION</Text>}
    >
      {token ? (
        <ManageRegistration token={token} onEditPair={onEditPair} onChange={onChange} />
      ) : null}
    </SidePanel>
  )
}

const STATUS: Record<string, string> = {
  CONFIRMED: 'Inscrite',
  WILDCARD: 'Inscrite (wild card)',
  QUALIFYING: 'Qualifications',
  WAITLIST: 'Liste d’attente',
  PENDING_VALIDATION: 'En attente de validation',
  WITHDRAWN: 'Désistée',
  SOLO: 'Seul, en attente d’un partenaire',
}

/**
 * Gestion d'une inscription en ligne (PJA-53) : voir, modifier le contact, payer, se désister,
 * sans compte. Page du lien envoyé par e-mail, ou panneau latéral après l'inscription.
 */
export function ManageRegistration({
  token,
  paiement,
  onChange,
  onEditPair,
}: {
  token: string
  paiement?: string
  /** Inscription relue après chaque action (désistement compris). */
  onChange?: (r: ManagedRegistration) => void
  /** Retour au formulaire d'inscription (rien de payé) : la paire se modifie là. */
  onEditPair?: () => void
}) {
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

  // Rappel du parent gardé en ref : une fonction neuve à chaque rendu ne relance pas la lecture
  const changed = useRef(onChange)
  changed.current = onChange
  const show = useCallback((data: ManagedRegistration) => {
    setR(data)
    changed.current?.(data)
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
    <View style={styles.content}>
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
          {onEditPair && r.canChange && r.shares.every((x) => x.remainingCents === x.priceCents) ? (
            <Button label="Modifier la paire" variant="contour" onPress={onEditPair} />
          ) : null}
          {r.status === 'SOLO' ? (
            <Meta>
              Tu es inscrit seul : le juge-arbitre te trouvera un partenaire et tu seras prévenu par
              e-mail, avec le lien pour payer ta part.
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
                  <Button label="Se désister" variant="discret" onPress={() => setConfirm(true)} />
                )}
              </View>
            </>
          ) : r.status !== 'WITHDRAWN' ? (
            <Meta>Les tableaux sont publiés : pour tout changement, contacte le juge-arbitre.</Meta>
          ) : null}
          <Link href={{ pathname: '/t/[code]', params: { code: r.code } }} style={styles.link}>
            Page du tournoi
          </Link>
        </>
      ) : error ? (
        <ErrorText>{error}</ErrorText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  panelTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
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

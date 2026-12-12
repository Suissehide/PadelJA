import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  SectionTitle,
  Title,
  useToast,
} from '@padelja/design-system'
import {
  type BillingSimulation,
  type ClubBilling,
  isSubscribed,
  type MyClub,
} from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Tag } from '@/components/Desk'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, storage } from '@/lib/storage'

const FEATURES = [
  'Mode TV multi-écrans : jusqu’à 8 canaux et les sponsors du club en rotation',
  'Partenaires du club sur les affiches de podium',
  'Marque blanche : adresse du club (sous-domaine ou domaine), mention Padel JA masquée',
  'API publique en lecture pour le site du club',
]

const SIMULATIONS: { event: BillingSimulation['event']; label: string }[] = [
  { event: 'cancel', label: 'Résilier en fin de période' },
  { event: 'resume', label: 'Reprendre' },
  { event: 'past_due', label: 'Paiement en échec' },
  { event: 'end', label: 'Fin de l’abonnement' },
]

const euros = (cents: number) => `${(cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',')} €`
const date = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Page de paiement Stripe (Checkout ou portail) : même onglet sur le web, navigateur sur mobile. */
const open = (url: string) => {
  if (Platform.OS === 'web') window.location.assign(url)
  else Linking.openURL(url)
}

/** État de l'abonnement en une ligne, avec l'étiquette de statut. */
function summary(b: ClubBilling): { tag: Parameters<typeof Tag>[0]; text: string } {
  if (b.status === 'past_due')
    return {
      tag: { label: 'Paiement en échec', tone: 'late' },
      text: 'Le dernier prélèvement a échoué : mets à jour la carte pour garder Club Pro.',
    }
  if (isSubscribed(b.status) && b.cancelAt)
    return {
      tag: { label: 'Résilié', tone: 'called' },
      text: `Club Pro reste ouvert jusqu’au ${date(b.cancelAt)}, sans nouveau prélèvement.`,
    }
  if (isSubscribed(b.status))
    return {
      tag: { label: 'Actif', tone: 'live' },
      text: b.renewsAt
        ? `Prochain prélèvement le ${date(b.renewsAt)} : ${euros(b.priceCents)} HT.`
        : 'Abonnement en cours.',
    }
  if (b.manual)
    return {
      tag: { label: 'Offert', tone: 'piste' },
      text: 'Club Pro est offert au club par Padel JA.',
    }
  return {
    tag: { label: 'Gratuit', tone: 'plain' },
    text: 'Formule gratuite : tournois, inscriptions et jour J sans abonnement.',
  }
}

/**
 * Abonnement Club Pro du club (Stripe Billing) : souscription par Stripe Checkout, gestion (carte,
 * factures, résiliation) sur le portail client Stripe. Sans Stripe configuré, hors production, des
 * boutons simulent les événements de l'abonnement.
 */
export default function SubscriptionScreen() {
  const { abonnement } = useLocalSearchParams<{ abonnement?: string }>()
  const desktop = useDesktop()
  const toast = useToast()
  const [club, setClub] = useState<MyClub | null>(null)
  const [billing, setBilling] = useState<ClubBilling | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (clubId: string) => {
    const res = await api.GET('/clubs/{clubId}/billing', { params: { path: { clubId } } })
    if (res.data) setBilling(res.data)
    else toast.error(errorMessage(res.error))
  }, [])

  useEffect(() => {
    ;(async () => {
      const { data, error } = await api.GET('/clubs')
      if (!data) return toast.error(errorMessage(error))
      const saved = await storage.get(CURRENT_CLUB)
      const current = data.find((c) => c.id === saved) ?? data[0] ?? null
      setClub(current)
      if (current) load(current.id)
    })()
  }, [load])

  // Retour de Stripe Checkout : l'abonnement s'active à la confirmation (webhook), on relit l'état
  useEffect(() => {
    if (abonnement !== 'ok' || !club) return
    toast.success('Merci ! Club Pro s’active dès la confirmation du paiement.')
    router.setParams({ abonnement: undefined })
    const timer = setTimeout(() => load(club.id), 3000)
    return () => clearTimeout(timer)
  }, [abonnement, club, load])

  const redirect = async (kind: 'checkout' | 'portal') => {
    if (!club) return
    setBusy(true)
    const res =
      kind === 'checkout'
        ? await api.POST('/clubs/{clubId}/billing/checkout', {
            params: { path: { clubId: club.id } },
          })
        : await api.POST('/clubs/{clubId}/billing/portal', {
            params: { path: { clubId: club.id } },
          })
    setBusy(false)
    if (!res.data) return toast.error(errorMessage(res.error))
    if (billing?.mode === 'simulation') {
      // Simulation : l'abonnement a démarré côté API, pas de page Stripe à ouvrir
      toast.success('Abonnement Club Pro activé (simulation)')
      return load(club.id)
    }
    open(res.data.url)
  }

  const simulate = async (event: BillingSimulation['event']) => {
    if (!club) return
    const res = await api.POST('/clubs/{clubId}/billing/simulate', {
      params: { path: { clubId: club.id } },
      body: { event },
    })
    if (!res.data) return toast.error(errorMessage(res.error))
    setBilling(res.data)
    toast.info(`Simulation : ${SIMULATIONS.find((s) => s.event === event)?.label.toLowerCase()}`)
  }

  const isAdmin = !!club?.roles.includes('ADMIN')
  const subscribed = isSubscribed(billing?.status)
  const state = billing ? summary(billing) : null

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {club ? `${club.name.toUpperCase()} · ABONNEMENT` : ' '}
          </Kicker>
          <Title style={desktop && deskScreen.title}>CLUB PRO</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {club && !club.roles.some((r) => r === 'ADMIN' || r === 'JAP') ? (
            <Meta>L’abonnement est géré par les admins du club.</Meta>
          ) : null}
          {billing && state ? (
            <>
              <View style={styles.state}>
                <Tag {...state.tag} />
                <Text style={styles.stateText}>{state.text}</Text>
              </View>

              <View style={styles.offer}>
                <Text style={styles.price}>
                  {euros(billing.priceCents)} <Text style={styles.priceUnit}>HT / mois</Text>
                </Text>
                <Meta>Sans engagement : résiliable à tout moment, effet en fin de mois payé.</Meta>
                <SectionTitle>CE QUE DÉBLOQUE CLUB PRO</SectionTitle>
                {FEATURES.map((f) => (
                  <Text key={f} style={styles.feature}>
                    — {f}
                  </Text>
                ))}
              </View>

              {!isAdmin ? (
                <Meta>Seul un admin du club peut souscrire ou gérer l’abonnement.</Meta>
              ) : billing.mode === 'off' ? (
                <Meta>
                  L’abonnement en ligne ouvre bientôt. En attendant, écris-nous pour activer Club
                  Pro.
                </Meta>
              ) : subscribed ? (
                billing.portal ? (
                  <View style={styles.actions}>
                    <Button
                      label="Gérer l’abonnement"
                      variant="contour"
                      arrow
                      disabled={busy}
                      onPress={() => redirect('portal')}
                    />
                    <Meta>Carte bancaire, factures et résiliation, sur le portail Stripe.</Meta>
                  </View>
                ) : null
              ) : (
                <View style={styles.actions}>
                  <Button
                    label={`S’abonner · ${euros(billing.priceCents)} HT / mois`}
                    variant="bleu"
                    arrow
                    disabled={busy}
                    onPress={() => redirect('checkout')}
                  />
                  <Meta>
                    Paiement sécurisé par Stripe (carte, SEPA selon le compte). Facture au nom du
                    club, numéro de TVA intracommunautaire accepté.
                  </Meta>
                </View>
              )}

              {isAdmin && billing.mode === 'simulation' ? (
                <View style={styles.simulation}>
                  <SectionTitle>SIMULATION · STRIPE NON CONFIGURÉ</SectionTitle>
                  <Meta>
                    Sans clé Stripe, l’abonnement démarre sans paiement et ces boutons rejouent ce
                    que Stripe enverrait. Ils disparaissent dès que Stripe est configuré.
                  </Meta>
                  <View style={styles.simButtons}>
                    {SIMULATIONS.map((s) => (
                      <Button
                        key={s.event}
                        label={s.label}
                        variant="discret"
                        onPress={() => simulate(s.event)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 16, maxWidth: 720, width: '100%', alignSelf: 'center' },
  state: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  stateText: {
    flex: 1,
    minWidth: 220,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
  },
  offer: {
    gap: 8,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  price: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: colors.encre },
  priceUnit: { fontFamily: fonts.monoBold, fontSize: 14 },
  feature: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20, color: colors.encre },
  actions: { gap: 8, alignItems: 'flex-start' },
  simulation: { gap: 8, marginTop: 16 },
  simButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})

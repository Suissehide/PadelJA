import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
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
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Tag } from '@/components/Desk'
import { NoClub } from '@/components/Onboarding'
import { deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { openStripe } from '@/lib/payments'
import { CURRENT_CLUB, storage } from '@/lib/storage'

/** Formule gratuite (grille tarifaire : gratuit le jour J, 1 € par paire payé par les joueurs). */
const freeFeatures = () => [
  tr('abonnement.tournoisInscriptionsLigne'),
  tr('abonnement.pagePubliqueEcranTv'),
  tr('ja.assistants'),
]
const proFeatures = () => [
  tr('abonnement.tvMultiCanauxSponsors'),
  tr('abonnement.couleursLogoClubPartout'),
  tr('abonnement.adresseClubSousDomaine'),
  tr('abonnement.apiPubliqueClub'),
]

type SimEvent = BillingSimulation['event']
const SIM_LABEL: Record<SimEvent, string> = {
  get subscribe() {
    return tr('abonnement.paiementReussi')
  },
  get cancel() {
    return tr('abonnement.resilierFinPeriode')
  },
  get resume() {
    return tr('abonnement.annulerResiliation')
  },
  get past_due() {
    return tr('abonnement.paiementEchec')
  },
  get end() {
    return tr('abonnement.finImmediate')
  },
}

/** Événements Stripe qui ont un sens dans l'état simulé : on ne propose que ceux-là. */
function simulationsFor(b: ClubBilling): SimEvent[] {
  if (!isSubscribed(b.status)) return []
  if (b.status === 'past_due') return ['subscribe', 'end']
  if (b.cancelAt) return ['resume', 'end']
  return ['cancel', 'past_due', 'end']
}

const euros = (cents: number, decimals = cents % 100 !== 0) => tr.money(cents, { cents: decimals })
const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString(localeTag(), { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = (iso: string) =>
  new Date(iso)
    .toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit', year: 'numeric' })
    .replaceAll('/', '.')

/** État de l'abonnement en une phrase, avec son étiquette de statut. */
function summary(b: ClubBilling): { tag: Parameters<typeof Tag>[0]; text: string } | null {
  if (b.status === 'past_due')
    return {
      tag: { label: tr('abonnement.paiementEchec'), tone: 'late' },
      text: tr('abonnement.dernierPrelevementEchoueMets'),
    }
  if (isSubscribed(b.status) && b.cancelAt)
    return {
      tag: { label: tr('abonnement.resilie'), tone: 'called' },
      text: tr('abonnement.clubProResteOuvert', { cancelAt: longDate(b.cancelAt) }),
    }
  if (isSubscribed(b.status))
    return {
      tag: { label: tr('abonnement.actif'), tone: 'live' },
      text: b.renewsAt
        ? tr('abonnement.prochainPrelevementHt', {
            renewsAt: longDate(b.renewsAt),
            priceCents: euros(b.priceCents),
          })
        : tr('abonnement.abonnementCours'),
    }
  if (b.manual)
    return {
      tag: { label: tr('mine.method.WAIVED'), tone: 'piste' },
      text: tr('abonnement.clubProEstOffert'),
    }
  return null
}

/**
 * Abonnement et factures du club (maquette Web 10, PJA-70) : formule actuelle, offre Club Pro
 * (Stripe Checkout), gestion sur le portail client Stripe, factures et moyen de paiement.
 * Sans Stripe configuré, hors production, des boutons simulent les événements de l'abonnement.
 */
export default function SubscriptionScreen() {
  const { abonnement } = useLocalSearchParams<{ abonnement?: string }>()
  const desktop = useDesktop()
  const toast = useToast()
  const [club, setClub] = useState<MyClub | null>(null)
  const [noClub, setNoClub] = useState(false)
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
      setNoClub(!current)
      if (current) load(current.id)
    })()
  }, [load])

  // Retour de Stripe Checkout : l'abonnement s'active à la confirmation (webhook), on relit l'état
  useEffect(() => {
    if (abonnement !== 'ok' || !club) return
    toast.success(tr('abonnement.merciClubProActive'))
    router.setParams({ abonnement: undefined })
    const timer = setTimeout(() => load(club.id), 3000)
    return () => clearTimeout(timer)
  }, [abonnement, club, load])

  const redirect = async (kind: 'checkout' | 'portal') => {
    if (!club) return
    setBusy(true)
    const path = { params: { path: { clubId: club.id } } }
    const res =
      kind === 'checkout'
        ? await api.POST('/clubs/{clubId}/billing/checkout', path)
        : await api.POST('/clubs/{clubId}/billing/portal', path)
    setBusy(false)
    if (!res.data) return toast.error(errorMessage(res.error))
    if (billing?.mode === 'simulation') {
      // Simulation : l'abonnement a démarré côté API, pas de page Stripe à ouvrir
      toast.success(tr('abonnement.abonnementClubProActive'))
      return load(club.id)
    }
    openStripe(res.data.url)
  }

  const simulate = async (event: BillingSimulation['event']) => {
    if (!club) return
    const res = await api.POST('/clubs/{clubId}/billing/simulate', {
      params: { path: { clubId: club.id } },
      body: { event },
    })
    if (!res.data) return toast.error(errorMessage(res.error))
    setBilling(res.data)
    toast.info(tr('abonnement.simulation', { text: SIM_LABEL[event].toLowerCase() }))
  }

  const isAdmin = !!club?.roles.includes('ADMIN')
  const subscribed = isSubscribed(billing?.status)
  const state = billing ? summary(billing) : null
  const price = billing ? tr('abonnement.prixParMois', { price: euros(billing.priceCents) }) : ''

  /** Passer à Découverte : résiliation sur le portail Stripe (en fin de période payée). */
  const downgrade = () => (billing?.mode === 'simulation' ? simulate('cancel') : redirect('portal'))

  /** Bouton de bas de carte : « Formule actuelle » (inactif) ou « Passer à … », inactif sans droit admin. */
  const planButton = (plan: 'free' | 'pro') => {
    if (!billing) return null
    const isCurrent = plan === 'pro' ? billing.pro : !billing.pro
    const scheduled = plan === 'free' && !!billing.cancelAt
    const canSwitch =
      isAdmin &&
      !busy &&
      billing.mode !== 'off' &&
      (plan === 'pro'
        ? !subscribed
        : subscribed && !scheduled && (billing.portal || billing.mode === 'simulation'))
    return (
      <View style={styles.cardAction}>
        <Button
          label={
            isCurrent
              ? tr('abonnement.formuleActuelle')
              : scheduled && billing.cancelAt
                ? tr('abonnement.decouverte', { cancelAt: shortDate(billing.cancelAt) })
                : tr('abonnement.passer', {
                    plan: plan === 'pro' ? tr('ja.clubPro') : tr('abonnement.decouverte2'),
                  })
          }
          variant={plan === 'pro' ? 'blanc' : 'noir'}
          arrow={!isCurrent && canSwitch}
          disabled={isCurrent || !canSwitch}
          onPress={plan === 'pro' ? () => redirect('checkout') : downgrade}
        />
      </View>
    )
  }

  /** Les deux formules côte à côte, à la même hauteur, la formule du club repérée en tête de carte. */
  const current = billing ? (
    <View style={[styles.card, desktop && styles.cardDesk]}>
      <Text style={styles.cardKicker}>
        {billing.pro ? tr('abonnement.formuleGratuite') : tr('abonnement.formuleActuelle2')}
      </Text>
      <Text style={styles.cardTitle}>{tr('abonnement.decouverte3')}</Text>
      <Text style={styles.cardText}>{tr('abonnement.inscriptionsLigneJourSans')}</Text>
      {freeFeatures().map((f) => (
        <Text key={f} style={styles.feature}>
          {f}
        </Text>
      ))}
      {planButton('free')}
    </View>
  ) : null

  const offer = billing ? (
    <View style={[styles.card, styles.offer, desktop && styles.cardDesk]}>
      <Text style={[styles.cardKicker, styles.onBlue]}>
        {billing.pro
          ? tr('abonnement.formuleActuelle2')
          : tr('abonnement.sansEngagementResiliableTout')}
      </Text>
      <Text style={[styles.cardTitle, styles.onBlue]}>{tr('abonnement.clubPro', { price })}</Text>
      {state ? <Tag {...state.tag} /> : null}
      <Text style={[styles.cardText, styles.onBlue]}>
        {state?.text ?? tr('abonnement.joueursPaientToujours1')}
      </Text>
      {proFeatures().map((f) => (
        <Text key={f} style={[styles.feature, styles.featureOnBlue]}>
          {f}
        </Text>
      ))}
      {planButton('pro')}
    </View>
  ) : null

  const note =
    billing && !isAdmin ? (
      <Meta>{tr('abonnement.seulAdminClubPeut')}</Meta>
    ) : billing?.mode === 'off' ? (
      <Meta>{tr('abonnement.abonnementLigneOuvreBientot')}</Meta>
    ) : null

  /**
   * Panneau de test (Stripe non configuré, hors production) : encadré en pointillés pour ne pas être
   * pris pour l'écran réel, état simulé en une ligne, et seulement les événements possibles.
   */
  const simEvents = billing ? simulationsFor(billing) : []
  const simulation =
    isAdmin && billing?.mode === 'simulation' ? (
      <View
        style={styles.simulation}
        accessibilityLabel={tr('abonnement.modeTestSimulationStripe')}
      >
        <View style={styles.simHead}>
          <Text style={styles.simChip}>{tr('abonnement.modeTest')}</Text>
          <Text style={styles.simTitle}>{tr('abonnement.stripeSimule')}</Text>
        </View>
        <Text style={styles.simText}>{tr('abonnement.stripeEstPasConfigure')}</Text>
        <View style={styles.simState}>
          <Text style={styles.simLabel}>{tr('abonnement.etatSimule')}</Text>
          <Text style={styles.simStateText}>
            {state ? `${state.tag.label} · ${state.text}` : tr('abonnement.pasAbonnement')}
          </Text>
        </View>
        {simEvents.length ? (
          <View style={styles.simButtons}>
            {simEvents.map((event) => (
              <Button
                key={event}
                label={SIM_LABEL[event]}
                variant={event === 'end' || event === 'past_due' ? 'alerte' : 'contour'}
                onPress={() => simulate(event)}
              />
            ))}
          </View>
        ) : (
          <Text style={styles.simText}>{tr('abonnement.passerClubProDemarre')}</Text>
        )}
      </View>
    ) : null

  /** Factures et moyen de paiement (colonne de droite sur ordinateur). */
  const invoices = billing ? (
    <View style={[styles.invoices, desktop && styles.invoicesDesk]}>
      <Text style={styles.h2}>{tr('abonnement.factures')}</Text>
      {billing.invoices.length ? (
        billing.invoices.map((i) => (
          <View key={i.id} style={styles.invoice}>
            <View style={styles.grow}>
              <Text style={styles.invoiceNumber}>{i.number}</Text>
              <Text style={styles.invoiceDate}>{shortDate(i.date)}</Text>
            </View>
            <Text style={styles.invoiceAmount}>{euros(i.amountCents, true)}</Text>
            {i.pdfUrl ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={tr('abonnement.facturePdf', { number: i.number })}
                onPress={() => i.pdfUrl && Linking.openURL(i.pdfUrl)}
                style={styles.pdf}
              >
                {(s) => (
                  <Text
                    style={[
                      styles.pdfText,
                      (s as typeof s & { hovered?: boolean }).hovered && styles.pdfHover,
                    ]}
                  >
                    {tr('ja.pdf')}
                  </Text>
                )}
              </Pressable>
            ) : (
              <Text style={[styles.pdfText, styles.pdf, styles.pdfOff]}>—</Text>
            )}
          </View>
        ))
      ) : (
        <Meta>{tr('abonnement.aucuneFacturePourInstant')}</Meta>
      )}
      <Meta>{tr('abonnement.abonnementPreleveChaqueMois')}</Meta>
      <View style={styles.method}>
        <Text style={styles.cardKicker}>{tr('abonnement.moyenPaiement')}</Text>
        <Text style={styles.methodText}>{billing.paymentMethod ?? tr('ja.aucun')}</Text>
        {isAdmin && billing.portal ? (
          <Pressable
            accessibilityRole="link"
            disabled={busy}
            onPress={() => redirect('portal')}
            style={styles.portal}
          >
            {(s) => (
              <Text
                style={[
                  styles.pdfText,
                  (s as typeof s & { hovered?: boolean }).hovered && styles.pdfHover,
                ]}
              >
                {tr('abonnement.changerMoyenPaiementFactures')}
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  ) : null

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {club ? tr('abonnement.facturation', { name: club.name.toUpperCase() }) : ' '}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('abonnement.abonnement')}</Title>
        </Header>
        {noClub ? (
          // Sans club (maquette Web · JA sans données, JV-C) : l'abonnement se prend pour un club
          <NoClub desktop={desktop} />
        ) : desktop ? (
          <View style={styles.columns}>
            <View style={styles.left}>
              <View style={styles.cards}>
                {current}
                {offer}
              </View>
              {note}
              {simulation}
            </View>
            {invoices}
          </View>
        ) : (
          <View style={styles.mobile}>
            {current}
            {offer}
            {note}
            {invoices}
            {simulation}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 16 },
  grow: { flex: 1, minWidth: 0 },
  columns: { flexDirection: 'row', alignItems: 'stretch', flexGrow: 1 },
  left: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 24,
    paddingHorizontal: 32,
    borderRightWidth: 1.5,
    borderColor: colors.encre,
    gap: 24,
  },
  // Cartes étirées à la même hauteur, bouton calé en bas
  cards: { flexDirection: 'row', gap: 20, alignItems: 'stretch' },
  mobile: { gap: 16 },
  card: {
    gap: 10,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  cardDesk: { flex: 1, minWidth: 0 },
  offer: { backgroundColor: colors.piste, borderColor: colors.piste },
  onBlue: { color: colors.blanc },
  cardKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  cardTitle: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, color: colors.encre },
  cardText: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 18, color: '#333333' },
  feature: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 18,
    color: colors.encre,
    paddingVertical: 9,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
  featureOnBlue: { color: colors.blanc, borderColor: colors.blanc },
  cardAction: { marginTop: 'auto', paddingTop: 8 },
  portal: { marginTop: 6 },
  simulation: {
    gap: 12,
    padding: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.encre,
  },
  simHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  simChip: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: colors.blanc,
    backgroundColor: colors.encre,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  simTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.encre },
  simText: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.encre },
  simState: {
    gap: 4,
    padding: 10,
    backgroundColor: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.encre,
  },
  simLabel: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.grisTexte },
  simStateText: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 18, color: colors.encre },
  simButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  invoices: { gap: 12 },
  invoicesDesk: { width: 420, paddingVertical: 24, paddingHorizontal: 28 },
  h2: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.encre },
  invoice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    paddingVertical: 4,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  invoiceNumber: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  invoiceDate: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.grisTexte,
    marginTop: 4,
  },
  invoiceAmount: { width: 80, fontFamily: fonts.display, fontSize: 20, color: colors.encre },
  pdf: { width: 60 },
  pdfText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.pisteHover },
  pdfHover: { color: colors.encre },
  pdfOff: { color: colors.grisTexte },
  method: { marginTop: 12, gap: 6 },
  methodText: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
})

import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  Copy,
  colors,
  fonts,
  Icon,
  ListChecks,
  type LucideIcon,
  Plus,
  QrCode,
  Trophy,
  Upload,
  useToastSuccess,
} from '@padelja/design-system'
import type { Court, MyClub } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { useAccount } from '@/lib/space'
import { CURRENT_CLUB, storage } from '@/lib/storage'

/**
 * Pages de l'espace club sans données (maquette Web · JA sans données) : un compte neuf n'a ni club
 * ni tournoi ; chaque page vide dit quoi faire ensuite.
 */

type Hover = { hovered?: boolean }

/** Club courant et ses pistes (undefined : chargement ; null : aucun club). */
export function useCurrentClub(enabled = true) {
  const [club, setClub] = useState<MyClub | null | undefined>(undefined)
  const [courts, setCourts] = useState<Court[]>([])
  useEffect(() => {
    if (!enabled) return
    ;(async () => {
      const { data } = await api.GET('/clubs').catch(() => ({ data: undefined }))
      const saved = await storage.get(CURRENT_CLUB)
      const current = data?.find((c) => c.id === saved) ?? data?.[0] ?? null
      setClub(current)
      if (current)
        setCourts(
          (await api.GET('/clubs/{clubId}/courts', { params: { path: { clubId: current.id } } }))
            .data ?? [],
        )
    })()
  }, [enabled])
  return { club, courts }
}

/** Bouton carré de la maquette (noir, blanc ou contour), icône à gauche ou flèche à droite. */
function Action({
  label,
  onPress,
  tone = 'noir',
  icon,
}: {
  label: string
  onPress: () => void
  tone?: 'noir' | 'blanc' | 'contour' | 'contourBlanc'
  icon?: LucideIcon
}) {
  const bg = {
    noir: colors.encre,
    blanc: colors.blanc,
    contour: colors.blanc,
    contourBlanc: 'transparent',
  }[tone]
  const fg = tone === 'noir' || tone === 'contourBlanc' ? colors.blanc : colors.encre
  const border = tone === 'contourBlanc' || tone === 'blanc' ? colors.blanc : colors.encre
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={(state) => [
        styles.action,
        { backgroundColor: bg, borderColor: border },
        (state as typeof state & Hover).hovered && styles.actionHover,
      ]}
    >
      {icon ? <Icon icon={icon} size={17} color={fg} /> : null}
      <Text style={[styles.actionText, { color: fg }]}>{label}</Text>
      {icon ? null : <Icon icon={ArrowRight} size={17} color={fg} />}
    </Pressable>
  )
}

const go = (href: Href) => () => router.push(href)

function Step({
  n,
  title,
  text,
  state,
  action,
  link,
  children,
}: {
  n: number
  title: string
  text: string
  state: 'done' | 'current' | 'next'
  action?: ReactNode
  link?: { label: string; href: Href }
  children?: ReactNode
}) {
  const done = state === 'done'
  const next = state === 'next'
  return (
    <View style={[styles.stepWrap, state === 'current' && styles.stepCurrent]}>
      <View style={[styles.step, !children && state !== 'current' && styles.stepLine]}>
        <View
          style={[
            styles.stepBox,
            done && styles.stepBoxDone,
            state === 'current' && styles.stepBoxCurrent,
            next && styles.stepBoxNext,
          ]}
        >
          {done ? (
            <Icon icon={Check} size={22} color={colors.blanc} />
          ) : (
            <Text style={[styles.stepNum, { color: next ? colors.grisClair : colors.blanc }]}>
              {n}
            </Text>
          )}
        </View>
        <View style={styles.grow}>
          <Text style={[styles.stepTitle, next && styles.muted]}>{title}</Text>
          <Text style={[styles.stepText, next && styles.muted]}>
            {text}
            {link ? (
              <>
                {' '}
                <Text accessibilityRole="link" style={styles.link} onPress={go(link.href)}>
                  {link.label}
                </Text>
              </>
            ) : null}
          </Text>
        </View>
        {action}
      </View>
      {children}
    </View>
  )
}

/**
 * Accueil sans tournoi (JV-A1, JV-A2) : les 3 étapes vers le premier tournoi. Sans club, la
 * première est ouverte ; avec un club, la dernière devient une affiche bleue.
 */
export function FirstSteps({
  club,
  courts,
  desktop,
}: {
  club: MyClub | null
  courts: Court[]
  desktop: boolean
}) {
  const email = useAccount()?.email
  const active = courts.filter((c) => c.active)
  const indoor = active.filter((c) => c.indoor).length
  const courtsText = active.length
    ? `${tr.n('onboarding.interieure', indoor)}, ${tr.n('onboarding.exterieure', active.length - indoor)}.`
    : ''
  return (
    <View style={styles.steps}>
      <Text style={styles.kicker}>{tr('onboarding.tonPremierTournoi3')}</Text>
      <View style={styles.stepList}>
        {club ? (
          <Step
            n={1}
            title={tr('onboarding.clubCree')}
            text={`${[club.name, club.city].filter(Boolean).join(' · ')}.`}
            state="done"
            link={{
              label: tr('common.edit'),
              href: club.provisional ? '/club' : '/club?vue=identite',
            }}
          />
        ) : (
          <Step
            n={1}
            title={tr('onboarding.creeTonClub')}
            text={tr('onboarding.nomAdresseHorairesCouleur')}
            state="current"
            action={
              desktop ? (
                <Action label={tr('onboarding.creerMonClub')} onPress={go('/club-nouveau')} />
              ) : null
            }
          >
            <View style={styles.join}>
              {desktop ? null : (
                <Action label={tr('onboarding.creerMonClub')} onPress={go('/club-nouveau')} />
              )}
              <Text style={styles.small}>
                {tr('onboarding.tonClubEstDeja')}
                {email ? (
                  <>
                    {' '}
                    {tr('onboarding.avec')} <Text style={styles.bold}>{email}</Text>
                  </>
                ) : null}{' '}
                {tr('onboarding.clubMembresTuRecevras')}
              </Text>
              <Text accessibilityRole="link" style={styles.link} onPress={go('/club-provisoire')}>
                {tr('sansClub.lien')}
              </Text>
            </View>
          </Step>
        )}
        {club && active.length ? (
          <Step
            n={2}
            title={tr.n('onboarding.pisteAjoutee', active.length)}
            text={courtsText}
            state="done"
            link={{ label: tr('ja.voirPistes'), href: '/club' }}
          />
        ) : (
          <Step
            n={2}
            title={tr('onboarding.ajouteTesPistes')}
            text={tr('onboarding.nombrePistesInterieurOu')}
            state={club ? 'current' : 'next'}
            action={
              club ? (
                <Action label={tr('onboarding.ajouterMesPistes')} onPress={go('/club')} />
              ) : null
            }
          />
        )}
        {club && active.length ? null : (
          <Step
            n={3}
            title={tr('onboarding.lanceTournoi')}
            text={tr('onboarding.epreuvesFormatSuggereInscriptions')}
            state="next"
          />
        )}
      </View>
      {club && active.length ? (
        <View style={styles.hero}>
          <Text style={[styles.kicker, styles.kickerBlue]}>
            {tr('onboarding.etape3TonPremier')}
          </Text>
          <Text style={[styles.heroTitle, !desktop && styles.heroTitlePhone]}>
            {tr('onboarding.creeTonPremierTournoi')}
          </Text>
          <Text style={styles.heroText}>{tr('onboarding.nomDatesEpreuvesPadel')}</Text>
          <View style={styles.actions}>
            <Action
              label={tr('ja.nouveauTournoi')}
              icon={Plus}
              tone="blanc"
              onPress={go('/tournoi-nouveau')}
            />
            <Action
              label={tr('onboarding.importerDepuisMoja')}
              icon={Upload}
              tone="contourBlanc"
              onPress={go('/import')}
            />
          </View>
        </View>
      ) : null}
    </View>
  )
}

/** Encadré « Tu joues aussi ? » de la colonne de droite de l'accueil. */
export function PlayerToo() {
  return (
    <View style={styles.playerToo}>
      <Text style={styles.kicker}>{tr('onboarding.tuJouesAussi')}</Text>
      <Text style={styles.small}>{tr('onboarding.tesInscriptionsTonProfil')}</Text>
      <Text accessibilityRole="link" style={styles.link} onPress={go('/mes-tournois')}>
        {tr('onboarding.espaceJoueur')}
      </Text>
    </View>
  )
}

const TIPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: ListChecks,
    get title() {
      return tr('onboarding.formatSuggere')
    },
    get text() {
      return tr('onboarding.poulesTableauMultiChances')
    },
  },
  {
    icon: CalendarDays,
    get title() {
      return tr('onboarding.planningAutomatique')
    },
    get text() {
      return tr('onboarding.matchsSePlacentSur')
    },
  },
  {
    icon: QrCode,
    get title() {
      return tr('onboarding.inscriptionsLigne')
    },
    get text() {
      return tr('onboarding.lienQrPartagerPaires')
    },
  },
]

/** Tournois, aucun tournoi (JV-T) : les deux façons de commencer, et ce que fait Padel JA. */
export function EmptyTournaments({ desktop }: { desktop: boolean }) {
  return (
    <View style={styles.emptyWrap}>
      <View style={[styles.empty, !desktop && styles.emptyPhone]}>
        <View style={styles.emptyIcon}>
          <Icon icon={Trophy} size={desktop ? 56 : 40} color={colors.pisteHover} />
        </View>
        <View style={[styles.grow, styles.gap12]}>
          <Text style={styles.emptyTitle}>{tr('onboarding.aucunTournoiPourInstant')}</Text>
          <Text style={styles.body}>{tr('onboarding.creeTonPremierTournoi2')}</Text>
          <View style={styles.actions}>
            <Action label={tr('ja.nouveauTournoi')} icon={Plus} onPress={go('/tournoi-nouveau')} />
            <Action
              label={tr('onboarding.importerDepuisMoja')}
              icon={Upload}
              tone="contour"
              onPress={go('/import')}
            />
          </View>
        </View>
      </View>
      <View style={[styles.tips, !desktop && styles.tipsPhone]}>
        {TIPS.map((t) => (
          <View key={t.title} style={styles.tip}>
            <Icon icon={t.icon} size={22} />
            <Text style={styles.tipTitle}>{t.title}</Text>
            <Text style={styles.small}>{t.text}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** Club, Identité, Abonnement sans club (JV-C) : créer son club, ou s'y faire inviter. */
export function NoClub({ desktop }: { desktop: boolean }) {
  const email = useAccount()?.email
  const [, setMessage] = useToastSuccess()
  const card = (
    blue: boolean,
    kicker: string,
    title: string,
    items: ReactNode[],
    action: ReactNode,
  ) => {
    const fg = blue ? colors.blanc : colors.encre
    return (
      <View style={[styles.choice, blue && styles.choiceBlue, desktop && styles.grow]}>
        <Text style={[styles.kicker, blue && styles.kickerBlue]}>{kicker}</Text>
        <Text style={[styles.choiceTitle, { color: fg }]}>{title}</Text>
        <View style={styles.gap10}>
          {items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: liste fixe
            <View key={i} style={styles.checkRow}>
              <Icon icon={Check} size={16} color={fg} />
              <Text style={[styles.checkText, { color: fg }]}>{it}</Text>
            </View>
          ))}
        </View>
        <View style={styles.choiceAction}>{action}</View>
      </View>
    )
  }
  return (
    <View style={[styles.noClub, desktop && styles.noClubDesk]}>
      <Text style={[styles.body, styles.ink]}>
        {tr('onboarding.tournoiAppartientToujoursClub')}
      </Text>
      <View style={[styles.choices, desktop && styles.choicesDesk]}>
        {card(
          true,
          tr('onboarding.tonClubEstPas'),
          tr('onboarding.creerMonClub'),
          [
            tr('onboarding.tuDeviensAdministrateur'),
            tr('onboarding.tuAjoutesTesPistes'),
            tr('onboarding.pagePubliqueCouleursClub'),
          ],
          <Action
            label={tr('onboarding.creerMonClub')}
            tone="blanc"
            onPress={go('/club-nouveau')}
          />,
        )}
        {card(
          false,
          tr('onboarding.tonClubEstDeja2'),
          tr('onboarding.rejoindreMonClub'),
          [
            tr('onboarding.demandeAdministrateurClubInviter'),
            <>
              {tr('onboarding.avecCetteAdresse')} <Text style={styles.bold}>{email ?? '…'}</Text>
            </>,
            tr('onboarding.lienInvitationArrivePar'),
          ],
          Platform.OS === 'web' && email ? (
            <Action
              label={tr('onboarding.copierMonEMail')}
              icon={Copy}
              tone="contour"
              onPress={() =>
                navigator.clipboard
                  ?.writeText(email)
                  .then(() => setMessage(tr('onboarding.adresseCopiee')))
                  .catch(() => null)
              }
            />
          ) : null,
        )}
        {card(
          false,
          tr('sansClub.carteKicker'),
          tr('sansClub.titre'),
          [tr('sansClub.carte1'), tr('sansClub.carte2'), tr('sansClub.carte3')],
          <Action label={tr('sansClub.titre')} tone="contour" onPress={go('/club-provisoire')} />,
        )}
      </View>
    </View>
  )
}

/** Nouveau tournoi sans club (JV-NT) : le blocage est dit dès l'ouverture. */
export function NeedClub({ desktop }: { desktop: boolean }) {
  return (
    <View style={[styles.need, desktop && styles.needDesk]}>
      {desktop ? <Icon icon={Building2} size={36} color={colors.blanc} /> : null}
      <View style={[styles.grow, styles.gap6]}>
        <Text style={styles.needTitle}>{tr('onboarding.creeAbordTonClub')}</Text>
        <Text style={[styles.body, styles.white]}>{tr('onboarding.tournoiSeJoueSur')}</Text>
      </View>
      <View style={styles.needActions}>
        <Action label={tr('onboarding.creerMonClub')} tone="blanc" onPress={go('/club-nouveau')} />
        <Text accessibilityRole="link" style={[styles.link, styles.white]} onPress={go('/club')}>
          {tr('onboarding.rejoindreClub')}
        </Text>
        <Text
          accessibilityRole="link"
          style={[styles.link, styles.white]}
          onPress={go('/club-provisoire')}
        >
          {tr('sansClub.autreClub')}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  gap6: { gap: 6 },
  gap10: { gap: 10 },
  gap12: { gap: 12 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  kickerBlue: { color: '#D6E6F5' },
  body: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: '#333333',
    maxWidth: 760,
  },
  ink: { color: colors.encre, fontSize: 15 },
  white: { color: colors.blanc },
  small: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 19, color: colors.grisTexte },
  bold: { fontFamily: fonts.monoBold, color: colors.encre },
  muted: { color: colors.grisClair },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  action: {
    height: 48,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 2,
    alignSelf: 'flex-start',
  },
  actionHover: { opacity: 0.85 },
  actionText: { fontFamily: fonts.display, fontSize: 19, textTransform: 'uppercase' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  steps: { gap: 14 },
  stepList: { borderTopWidth: 1.5, borderColor: colors.encre },
  stepWrap: {},
  stepCurrent: {
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
    marginBottom: 12,
  },
  step: { flexDirection: 'row', alignItems: 'center', gap: 20, padding: 20, flexWrap: 'wrap' },
  stepLine: { borderBottomWidth: 1.5, borderColor: colors.encre },
  stepBox: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  stepBoxDone: { backgroundColor: colors.pisteHover, borderColor: colors.pisteHover },
  stepBoxCurrent: { backgroundColor: colors.encre, borderColor: colors.encre },
  stepBoxNext: { borderColor: colors.grisClair },
  stepNum: { fontFamily: fonts.display, fontSize: 28 },
  stepTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 30,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  stepText: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: '#333333',
    marginTop: 4,
  },
  join: { paddingHorizontal: 20, paddingBottom: 18, paddingLeft: 96, gap: 12 },
  hero: {
    backgroundColor: colors.pisteHover,
    padding: 24,
    gap: 12,
    marginTop: 6,
    boxShadow: '6px 6px 0 #111',
  },
  heroTitle: {
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 48,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  heroTitlePhone: { fontSize: 34, lineHeight: 36 },
  heroText: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: colors.blanc,
    maxWidth: 640,
  },
  playerToo: {
    padding: 16,
    gap: 8,
    backgroundColor: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.encre,
    marginTop: 16,
  },
  emptyWrap: { gap: 24 },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 32,
    padding: 40,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.encre,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  emptyPhone: { flexDirection: 'column', alignItems: 'flex-start', padding: 20, gap: 16 },
  emptyIcon: {
    width: 120,
    height: 120,
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 42,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  tips: { flexDirection: 'row', gap: 16 },
  tipsPhone: { flexDirection: 'column' },
  tip: {
    flex: 1,
    gap: 8,
    padding: 18,
    backgroundColor: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.encre,
  },
  tipTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  noClub: { padding: 20, gap: 20 },
  noClubDesk: { padding: 32 },
  choices: { gap: 16 },
  choicesDesk: { flexDirection: 'row', gap: 24 },
  choice: {
    padding: 28,
    gap: 16,
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  choiceBlue: { backgroundColor: colors.pisteHover, borderColor: colors.pisteHover },
  choiceTitle: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 44,
    textTransform: 'uppercase',
  },
  checkRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  checkText: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20 },
  choiceAction: { marginTop: 'auto', paddingTop: 8 },
  need: { backgroundColor: colors.pisteHover, padding: 20, gap: 16 },
  needDesk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    padding: 24,
    marginHorizontal: 32,
    marginTop: 24,
  },
  needTitle: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 32,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  needActions: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
})

import {
  Check,
  ChevronRight,
  colors,
  fonts,
  Icon,
  type LucideIcon,
  Trophy,
  User,
  useToastError,
} from '@padelja/design-system'
import type { AccountSpace } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { rememberSpace } from '@/lib/space'

type Choice = {
  space: AccountSpace
  icon: LucideIcon
  kicker: string
  title: string
  short: string
  items: string[]
  cta: string
  blue: boolean
}

const CHOICES: Choice[] = [
  {
    space: 'PLAYER',
    icon: User,
    get kicker() {
      return tr('bienvenue.espaceJoueur')
    },
    get title() {
      return tr('bienvenue.jouer')
    },
    get short() {
      return tr('bienvenue.inscriptionsConvocationsResultats')
    },
    get items() {
      return [
        tr('bienvenue.inscrireTournoiAvecMon'),
        tr('bienvenue.mesConvocationsMesResultats'),
        tr('bienvenue.monProfilMesDisponibilites'),
      ]
    },
    get cta() {
      return tr('bienvenue.jeSuisJoueur')
    },
    blue: false,
  },
  {
    space: 'CLUB',
    icon: Trophy,
    get kicker() {
      return tr('bienvenue.espaceClub')
    },
    get title() {
      return tr('bienvenue.organiser')
    },
    get short() {
      return tr('bienvenue.jugeArbitreOuClub')
    },
    get items() {
      return [
        tr('bienvenue.creerGererTournois'),
        tr('bienvenue.planningPoulesTableauxJour'),
        tr('bienvenue.pagePubliquePistesClub'),
      ]
    },
    get cta() {
      return tr('bienvenue.jeSuisJugeArbitre')
    },
    blue: true,
  },
]

/**
 * « Tu viens pour… » (maquette Web · JA sans données, JV-0) : posée une fois à un compte neuf, sans
 * club ni inscription. Le choix est gardé sur le compte ; on change d'espace à tout moment ensuite.
 */
export default function Welcome() {
  const desktop = useDesktop()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<AccountSpace | null>(null)
  const [, setError] = useToastError()
  useEffect(() => {
    api.GET('/me').then(({ data }) => setEmail(data?.email ?? ''))
  }, [])

  async function choose(space: AccountSpace) {
    setBusy(space)
    const { error } = await api.PATCH('/me', { body: { chosenSpace: space } })
    setBusy(null)
    if (error) return setError(errorMessage(error))
    rememberSpace(space === 'CLUB' ? 'club' : 'joueur')
    router.replace((space === 'CLUB' ? '/' : '/mes-tournois') as Href)
  }

  const note = tr('bienvenue.ceEstPasDefinitif')

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <View style={styles.bar}>
        <Text style={styles.logo}>{tr('ja.padelJa')}</Text>
        {desktop && email ? <Text style={styles.email}>{email}</Text> : null}
      </View>
      <ScrollView contentContainerStyle={[styles.body, desktop && styles.bodyDesk]}>
        <View style={styles.head}>
          <Text style={styles.kicker}>
            {desktop ? tr('bienvenue.compteCreeQuestionPour') : tr('ja.compteCree')}
          </Text>
          <Text style={[styles.title, desktop && styles.titleDesk]}>
            {tr('bienvenue.tuViensPour')}
          </Text>
        </View>
        {desktop ? (
          <View style={styles.cards}>
            {CHOICES.map((c) => {
              const fg = c.blue ? colors.blanc : colors.encre
              return (
                <Pressable
                  key={c.space}
                  accessibilityRole="button"
                  accessibilityLabel={c.cta}
                  disabled={!!busy}
                  onPress={() => choose(c.space)}
                  style={(state) => [
                    styles.card,
                    c.blue && styles.cardBlue,
                    (state as typeof state & { hovered?: boolean }).hovered && styles.cardHover,
                  ]}
                >
                  <View style={[styles.iconBox, { borderColor: fg }]}>
                    <Icon icon={c.icon} size={36} color={fg} />
                  </View>
                  <Text style={[styles.kicker, c.blue && styles.kickerBlue]}>{c.kicker}</Text>
                  <Text style={[styles.cardTitle, { color: fg }]}>{c.title}</Text>
                  <View style={styles.items}>
                    {c.items.map((it) => (
                      <View key={it} style={styles.itemRow}>
                        <Icon icon={Check} size={16} color={fg} />
                        <Text style={[styles.item, { color: fg }]}>{it}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={[styles.cta, c.blue ? styles.ctaWhite : styles.ctaBlack]}>
                    <Text style={[styles.ctaText, { color: c.blue ? colors.encre : colors.blanc }]}>
                      {busy === c.space ? '…' : c.cta}
                    </Text>
                    <Icon
                      icon={ChevronRight}
                      size={18}
                      color={c.blue ? colors.encre : colors.blanc}
                    />
                  </View>
                </Pressable>
              )
            })}
          </View>
        ) : (
          <View style={styles.rows}>
            {CHOICES.map((c) => {
              const fg = c.blue ? colors.blanc : colors.encre
              return (
                <Pressable
                  key={c.space}
                  accessibilityRole="button"
                  accessibilityLabel={c.cta}
                  disabled={!!busy}
                  onPress={() => choose(c.space)}
                  style={[styles.row, c.blue && styles.cardBlue]}
                >
                  <View style={[styles.iconSmall, { borderColor: fg }]}>
                    <Icon icon={c.icon} size={24} color={fg} />
                  </View>
                  <View style={styles.grow}>
                    <Text style={[styles.rowTitle, { color: fg }]}>{c.title}</Text>
                    <Text style={[styles.rowText, { color: fg }]}>{c.short}</Text>
                  </View>
                  <Icon icon={ChevronRight} size={20} color={fg} />
                </Pressable>
              )
            })}
          </View>
        )}
        <Text style={styles.note}>{desktop ? tr('bienvenue.onNeTePose', { note }) : note}</Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  bar: {
    height: 64,
    backgroundColor: colors.menu,
    borderBottomWidth: 4,
    borderColor: colors.encre,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  logo: { fontFamily: fonts.display, fontSize: 30, color: colors.blanc },
  email: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  body: { padding: 20, gap: 18 },
  bodyDesk: { paddingHorizontal: 120, paddingVertical: 48, gap: 28, maxWidth: 1400 },
  head: { gap: 10 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  kickerBlue: { color: '#D6E6F5' },
  title: {
    fontFamily: fonts.display,
    fontSize: 52,
    lineHeight: 54,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  titleDesk: { fontSize: 96, lineHeight: 92 },
  cards: { flexDirection: 'row', gap: 28 },
  card: {
    flex: 1,
    padding: 32,
    gap: 18,
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  cardBlue: { backgroundColor: colors.pisteHover },
  cardHover: { transform: [{ translateY: -2 }], boxShadow: '6px 6px 0 #111' },
  iconBox: {
    width: 72,
    height: 72,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 56,
    textTransform: 'uppercase',
  },
  items: { gap: 10 },
  itemRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  item: { fontFamily: fonts.monoMedium, fontSize: 15, lineHeight: 22 },
  cta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  ctaBlack: { backgroundColor: colors.encre },
  ctaWhite: { backgroundColor: colors.blanc },
  ctaText: { fontFamily: fonts.display, fontSize: 19, textTransform: 'uppercase' },
  rows: { gap: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 16,
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  iconSmall: {
    width: 48,
    height: 48,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1, minWidth: 0, gap: 6 },
  rowTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, textTransform: 'uppercase' },
  rowText: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 18 },
  note: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: '#333333',
    maxWidth: 900,
  },
})

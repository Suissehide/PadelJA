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
    kicker: 'ESPACE JOUEUR',
    title: 'Jouer',
    short: 'Inscriptions, convocations, résultats.',
    items: [
      'M’inscrire à un tournoi avec mon partenaire',
      'Mes convocations et mes résultats',
      'Mon profil et mes disponibilités',
    ],
    cta: 'Je suis joueur',
    blue: false,
  },
  {
    space: 'CLUB',
    icon: Trophy,
    kicker: 'ESPACE CLUB',
    title: 'Organiser',
    short: 'Juge-arbitre ou club : tournois, planning, page du club.',
    items: [
      'Créer et gérer des tournois',
      'Planning, poules, tableaux, jour J',
      'Page publique et pistes du club',
    ],
    cta: 'Je suis juge-arbitre ou club',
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

  const note =
    'Ce n’est pas définitif : un seul compte pour les deux, et tu passes de l’un à l’autre à tout moment depuis le menu du compte.'

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <View style={styles.bar}>
        <Text style={styles.logo}>PADEL JA</Text>
        {desktop && email ? <Text style={styles.email}>{email}</Text> : null}
      </View>
      <ScrollView contentContainerStyle={[styles.body, desktop && styles.bodyDesk]}>
        <View style={styles.head}>
          <Text style={styles.kicker}>
            {desktop ? 'COMPTE CRÉÉ · UNE QUESTION POUR COMMENCER' : 'COMPTE CRÉÉ'}
          </Text>
          <Text style={[styles.title, desktop && styles.titleDesk]}>Tu viens pour…</Text>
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
        <Text style={styles.note}>
          {desktop ? `${note} On ne te pose la question qu’une fois.` : note}
        </Text>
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

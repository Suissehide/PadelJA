'use client'

import { Check, colors, fonts, Icon } from '@padelja/design-system'
import Head from 'expo-router/head'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Text, useT } from '@/i18n'
import { CodeForm } from './CodeForm'
import { Float, Notif, Pulse, Rise } from './Motion'
import {
  Bullets,
  Hero,
  hover,
  Phone,
  Pricing,
  Section,
  SectionTitle,
  SiteButton,
  SitePage,
  Steps,
  site,
  useSiteWidth,
} from './Site'

const PROFILES = {
  jap: {
    label: 'Juges-arbitres',
    title: 'Toute la table de marque dans ton téléphone',
    points: [
      'Import et export MOJA',
      'Planning qui se recale tout seul',
      'Appels et scores en un geste',
    ],
    href: '/jap',
  },
  clubs: {
    label: 'Clubs',
    title: 'Des tournois pleins, à tes couleurs',
    points: [
      'Inscriptions et paiement en ligne',
      'Écran TV avec ton logo',
      'Zéro commission pour le club',
    ],
    href: '/clubs',
  },
  joueurs: {
    label: 'Joueurs',
    title: 'Ton heure, ta piste, ton adversaire',
    points: [
      'Suivi en direct avec le code',
      'Alerte quand ton match est appelé',
      'Gratuit, sur iPhone, Android et web',
    ],
    href: '/joueurs',
  },
} as const

const DAY = [
  ['Ton match est appelé', "Le téléphone sonne : piste 3, c'est à toi."],
  ['Tu as du retard', 'Le JA est prévenu, il décale ton match.'],
  ['Score par QR code', "Tu le tapes, l'adversaire confirme."],
  ['Le JA valide', 'Un geste, et le score est publié.'],
] as const

const QUESTIONS = [
  ['Ça remplace MOJA ?', 'Non : import depuis MOJA, classement renvoyé à MOJA.'],
  ['Sans réseau au club ?', 'Ça marche quand même. Tout part au retour du réseau.'],
  ["L'app est obligatoire ?", 'Non, tout se suit aussi sur le web avec le code.'],
] as const

/** Accueil du site vitrine (maquette S1), servi sur le web aux visiteurs non connectés. */
export function Landing() {
  const t = useT()
  const { narrow } = useSiteWidth()
  const [profile, setProfile] = useState<keyof typeof PROFILES>('jap')
  const p = PROFILES[profile]
  return (
    <SitePage
      page="accueil"
      bleed
      title="Logiciel de tournoi de padel pour juges-arbitres et clubs"
      description="Padel JA gère ton tournoi de padel FFT de l'import MOJA au classement : tableaux, poules, planning des pistes, convocations, scores en direct, même hors ligne. Gratuit le jour J."
    >
      <Head>
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Padel JA',
            applicationCategory: 'SportsApplication',
            operatingSystem: 'iOS, Android, Web',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
          })}
        </script>
      </Head>
      <Hero
        dark
        kicker="JUGES-ARBITRES · CLUBS · JOUEURS"
        title="Ton tournoi de padel, sans papier ni tableur"
        points={[
          'De MOJA au classement final',
          'Joueurs prévenus sur leur téléphone',
          'Marche même sans réseau',
        ]}
        aside={<PlayerPhone />}
      >
        <SiteButton label="Créer un tournoi gratuit →" href="/connexion" event="accueil" onDark />
        <CodeForm dark />
      </Hero>
      <View style={[styles.trust, narrow && { paddingHorizontal: 20 }]}>
        {[
          'Compatible MOJA',
          'Règles FFT 2026-2027',
          'iPhone · Android · Web',
          'Marche hors ligne',
        ].map((text) => (
          <View key={text} style={styles.trustRow}>
            <Icon icon={Check} size={14} strokeWidth={2.75} />
            <Text style={styles.trustText}>{text}</Text>
          </View>
        ))}
      </View>

      <Section tone="blanc">
        <SectionTitle kicker="Pour qui" title="Choisis ton profil" />
        <View style={styles.tabs} accessibilityRole="tablist">
          {(Object.keys(PROFILES) as (keyof typeof PROFILES)[]).map((k) => (
            <Pressable
              key={k}
              onPress={() => setProfile(k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: profile === k }}
              style={[styles.tab, profile === k && styles.tabOn]}
              {...hover('tab')}
            >
              <Text style={[styles.tabText, profile === k && { color: colors.blanc }]}>
                {t(PROFILES[k].label).toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
        <Rise key={profile} style={styles.profile}>
          <Text style={[styles.profileTitle, narrow && { fontSize: 34, lineHeight: 38 }]}>
            {p.title}
          </Text>
          <Bullets items={p.points} />
          <SiteButton label="En savoir plus →" href={p.href} tone="encre" />
        </Rise>
      </Section>

      <Section tone="piste">
        <SectionTitle kicker="Le jour J" title="Joueurs et JA connectés" color={colors.blanc} />
        <Steps items={DAY} color={colors.blanc} />
      </Section>

      <Section tone="blanc">
        <View style={[site.row, { alignItems: 'center', gap: 40 }]}>
          <View style={{ flex: 1, minWidth: 280, gap: 20 }}>
            <SectionTitle kicker="App joueur" title="Ne rate plus jamais l'appel de ton match" />
            <Bullets
              items={[
                'Ton heure et ta piste',
                'Une alerte quand ton match est appelé',
                'Ton score saisi par QR code',
              ]}
            />
            <SiteButton label="Suivre mon tournoi →" href="/joueurs" tone="encre" />
          </View>
          <ScorePhone />
        </View>
      </Section>

      <Section>
        <SectionTitle kicker="Tarifs" title="Simple. Gratuit le jour J." />
        <Pricing />
      </Section>

      <Section>
        <View style={site.row}>
          {QUESTIONS.map(([q, a]) => (
            <View key={q} style={site.card}>
              <Text style={styles.qTitle}>{q}</Text>
              <Text style={site.p}>{a}</Text>
            </View>
          ))}
        </View>
      </Section>
    </SitePage>
  )
}

const RESULTS = [
  ['V', 'CARON / DUMAS', '6-2 6-4'],
  ['V', 'BERTIN / ROUX', '6-1 6-3'],
  ['D', 'LEROY / GARCIA', '4-6 6-7'],
] as const

/** Écran joueur de la maquette : prochain match et derniers résultats. */
function PlayerPhone() {
  return (
    <Float>
      <Notif style={styles.notif}>
        <View style={styles.notifCourt}>
          <Text style={styles.notifCourtText}>P3</Text>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={styles.notifTitle}>TON MATCH EST APPELÉ</Text>
          <Text style={styles.phSmall}>Piste 3 · maintenant</Text>
        </View>
      </Notif>
      <Phone>
        <View style={styles.phHead}>
          <View style={styles.live}>
            <Pulse color="#16a34a" size={8} />
            <Text style={styles.phSmall}>EN DIRECT · P100 M</Text>
          </View>
          <Text style={styles.phTeam}>DUPONT / MARTIN</Text>
        </View>
        <View style={styles.phNext}>
          <Text style={[styles.phSmall, { color: colors.blanc }]}>PROCHAIN MATCH · QUART</Text>
          <View style={styles.phRow}>
            <Text style={styles.phTime}>13:00</Text>
            <Text style={styles.phCourt}>P1</Text>
          </View>
          <Text style={styles.phVs}>CONTRE PICARD / ROGER</Text>
        </View>
        {RESULTS.map(([r, team, score]) => (
          <View key={team} style={styles.phResult}>
            <Text style={[styles.phR, r === 'V' && { color: colors.pisteHover }]}>{r}</Text>
            <Text style={styles.phResTeam}>{team}</Text>
            <Text style={styles.phSmall}>{score}</Text>
          </View>
        ))}
        <View style={styles.phCall}>
          <Text style={styles.phCallText}>Ton match est appelé : piste 1</Text>
        </View>
      </Phone>
    </Float>
  )
}

/** Saisie du score par le joueur (maquette « Ton score »). */
function ScorePhone() {
  return (
    <Phone>
      <View style={styles.phHead}>
        <Text style={styles.phSmall}>TON SCORE · PISTE 3 · POULE D</Text>
      </View>
      {(
        [
          ['GUERIN / BOYER', '6', '7'],
          ['SIMON / LAURENT', '4', '5'],
        ] as const
      ).map(([team, a, b]) => (
        <View key={team} style={styles.phResult}>
          <Text style={styles.phResTeam}>{team}</Text>
          <Text style={styles.phSet}>{a}</Text>
          <Text style={styles.phSet}>{b}</Text>
        </View>
      ))}
      <View style={[styles.phResult, { borderBottomWidth: 0 }]}>
        <Text style={styles.phSmall}>Adversaire</Text>
        <View style={styles.trustRow}>
          <Icon icon={Check} size={12} color={colors.pisteHover} strokeWidth={2.75} />
          <Text style={[styles.phSmall, { color: colors.pisteHover }]}>CONFIRMÉ</Text>
        </View>
      </View>
      <Text style={[styles.phSmall, { paddingHorizontal: 16 }]}>
        Le JA valide avant la publication.
      </Text>
      <View style={{ flex: 1 }} />
      <View style={[styles.phNext, { alignItems: 'center' }]}>
        <Text style={styles.phVs}>ENVOYER AU JA →</Text>
      </View>
    </Phone>
  )
}

const styles = StyleSheet.create({
  trust: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 28,
    paddingHorizontal: 56,
    paddingVertical: 20,
    borderTopWidth: 4,
    borderColor: colors.encre,
    backgroundColor: colors.papier,
  },
  trustText: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.encre },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 2,
    borderColor: colors.encre,
    alignSelf: 'flex-start',
  },
  tab: { paddingHorizontal: 22, height: 52, justifyContent: 'center' },
  tabOn: { backgroundColor: colors.encre },
  tabText: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
  profile: { gap: 20, marginTop: 28, maxWidth: 820 },
  profileTitle: {
    fontFamily: fonts.display,
    fontSize: 52,
    lineHeight: 56,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  qTitle: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  notif: {
    position: 'absolute',
    left: -30,
    right: -30,
    top: 58,
    zIndex: 3,
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    // ombre portée des maquettes (web)
    boxShadow: `6px 6px 0 ${colors.encre}`,
  },
  notifCourt: {
    width: 38,
    height: 38,
    backgroundColor: colors.piste,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifCourtText: { fontFamily: fonts.display, fontSize: 18, color: colors.blanc },
  notifTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.encre },
  live: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  phHead: { padding: 16, borderBottomWidth: 4, borderColor: colors.encre, gap: 6 },
  phSmall: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  phTeam: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.encre },
  phNext: { backgroundColor: colors.piste, padding: 16, gap: 8 },
  phRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  phTime: { fontFamily: fonts.display, fontSize: 70, lineHeight: 70, color: colors.blanc },
  phCourt: { fontFamily: fonts.display, fontSize: 46, lineHeight: 46, color: colors.blanc },
  phVs: { fontFamily: fonts.display, fontSize: 19, color: colors.blanc },
  phResult: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  phR: { fontFamily: fonts.display, fontSize: 22, width: 22, color: colors.encre },
  phResTeam: { flex: 1, fontFamily: fonts.display, fontSize: 16, color: colors.encre },
  phSet: {
    fontFamily: fonts.display,
    fontSize: 28,
    width: 28,
    textAlign: 'center',
    color: colors.encre,
  },
  phCall: { margin: 16, backgroundColor: colors.encre, padding: 12 },
  phCallText: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.blanc,
    textAlign: 'center',
  },
})

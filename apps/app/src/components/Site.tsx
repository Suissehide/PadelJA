import { colors, fonts, rules } from '@padelja/design-system'
import { type Href, Link, router, usePathname } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useRef, useState } from 'react'
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { track } from '@/lib/analytics'
import { FEATURE_GROUPS, FEATURES } from './features'
import { Rise } from './Motion'

/**
 * Survol, curseur et focus du site (web) : feuille de style globale ciblée par `data-hover`,
 * plus simple que des états survolés composant par composant. `!important` passe devant les styles en ligne.
 */
const HOVER_CSS = `
a,[role=button],[role=tab],[role=link]{cursor:pointer}
[data-hover]{transition:transform .12s ease,box-shadow .12s ease,background-color .12s ease,color .12s ease,opacity .12s ease,border-color .12s ease}
[data-hover=u]:hover{text-decoration:underline!important;text-decoration-thickness:2px!important;text-underline-offset:5px!important}
[data-hover=btn]:hover{transform:translate(-3px,-3px)!important}
[data-hover=btn][data-shadow=encre]:hover{box-shadow:4px 4px 0 ${colors.encre}!important}
[data-hover=btn][data-shadow=blanc]:hover{box-shadow:4px 4px 0 ${colors.blanc}!important}
[data-hover=btn][data-shadow=piste]:hover{box-shadow:4px 4px 0 ${colors.piste}!important}
[data-hover=btn]:active{transform:none!important;box-shadow:none!important}
[data-hover=row]:hover{background-color:${colors.papier}!important}
[data-hover=rowBlanc]:hover{background-color:${colors.blanc}!important}
[data-hover=dim]:hover{opacity:.65}
[data-hover=chip]:hover{background-color:${colors.encre}!important;color:${colors.blanc}!important}
[data-hover=card]:hover{border-color:${colors.piste}!important;color:${colors.piste}!important}
[data-hover=tab]:hover{background-color:${colors.grisFond}!important}
[data-hover=tab][aria-selected=true]:hover{background-color:${colors.encre}!important}
:focus-visible{outline:3px solid ${colors.piste}!important;outline-offset:3px}
@media (prefers-reduced-motion:reduce){[data-hover]{transition:none}[data-hover=btn]:hover{transform:none!important}}
`
if (
  Platform.OS === 'web' &&
  typeof document !== 'undefined' &&
  !document.getElementById('pj-hover')
) {
  const tag = document.createElement('style')
  tag.id = 'pj-hover'
  tag.textContent = HOVER_CSS
  document.head.appendChild(tag)
}

/** Attribut `data-hover` (react-native-web le rend depuis `dataSet`). */
export const hover = (kind: string, shadow?: string) =>
  ({ dataSet: shadow ? { hover: kind, shadow } : { hover: kind } }) as object

/** En dev, compte de démo sans connexion : accès direct à l'espace JA. */
const DEV_SPACE = !!process.env.EXPO_PUBLIC_DEV_USER_ID

const WHO = [
  { href: '/jap', label: 'Juges-arbitres' },
  { href: '/clubs', label: 'Clubs' },
  { href: '/joueurs', label: 'Joueurs' },
  { href: '/tournoi-padel-entreprise', label: 'Entreprises et CSE' },
] as const

const FOOTER = [
  {
    title: 'Fonctionnalités',
    links: FEATURES.filter((f) =>
      ['inscription', 'moja', 'planning', 'saisie', 'affichage', 'mode'].some((k) =>
        f.slug.startsWith(k),
      ),
    ).map((f) => ({ href: `/${f.slug}`, label: f.title })),
  },
  { title: 'Pour qui', links: WHO },
  {
    title: 'Ressources',
    links: [
      { href: '/outils', label: 'Outils gratuits' },
      { href: '/guide-organiser-tournoi-padel', label: 'Guide : organiser un tournoi' },
      { href: '/types-tournois-padel', label: 'Types de tournois' },
      { href: '/academie', label: 'Académie JA' },
      { href: '/faq', label: 'FAQ' },
    ],
  },
  {
    title: 'Padel JA',
    links: [
      { href: '/tarifs', label: 'Tarifs' },
      { href: '/tournois', label: 'Trouver un tournoi' },
      { href: '/robot', label: 'Robot Padel JA' },
      { href: '/mentions-legales', label: 'CGU · Confidentialité' },
    ],
  },
] as const

/** Largeur de la page : mobile sous 760 px, menu repliable sous 1100 px. */
export function useSiteWidth() {
  const { width } = useWindowDimensions()
  return { narrow: width < 760, compact: width < 1100 }
}

/**
 * Site vitrine (PJA-66), d'après les maquettes « Site vitrine » et « Site pages » :
 * en-tête avec menus, bandeau d'appel et pied de page sombre.
 * `bleed` : les sections prennent toute la largeur ; sinon le contenu est centré avec marges.
 * Une visite de page = un événement Umami (`vue-<page>`), sans cookie.
 */
export function SitePage({
  title,
  description,
  page,
  bleed,
  ctaBand = true,
  children,
}: {
  title: string
  description: string
  page: string
  bleed?: boolean
  ctaBand?: boolean
  children: React.ReactNode
}) {
  const { narrow } = useSiteWidth()
  const [menu, setMenu] = useState(false)
  useEffect(() => track(`vue-${page}`), [page])
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.scroll}>
      <Head>
        <title>{`${title} · Padel JA`}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={`${title} · Padel JA`} />
        <meta property="og:description" content={description} />
      </Head>
      <Header menu={menu} onMenu={() => setMenu(!menu)} />
      {menu ? (
        <MobileMenu />
      ) : (
        <>
          {bleed ? (
            children
          ) : (
            <View style={[styles.body, narrow && styles.bodyNarrow]}>{children}</View>
          )}
          {ctaBand ? <CtaBand /> : null}
          <Footer />
        </>
      )}
    </ScrollView>
  )
}

function Header({ menu, onMenu }: { menu: boolean; onMenu: () => void }) {
  const { narrow, compact } = useSiteWidth()
  const [open, setOpen] = useState<'features' | 'who' | null>(null)
  const toggle = (key: 'features' | 'who') => setOpen(open === key ? null : key)
  const path = usePathname()
  const ref = useRef<React.ComponentRef<typeof View>>(null)
  // Menu ouvert : un clic ailleurs ou Échap le referme
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return
    const node = ref.current as unknown as HTMLElement | null
    const away = (e: PointerEvent) => !node?.contains(e.target as Node) && setOpen(null)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const navLink = (href: Href, label: string) => (
    <Link href={href} style={[styles.navLink, path === href && styles.navActive]} {...hover('u')}>
      {label}
    </Link>
  )
  const trigger = (key: 'features' | 'who', label: string) => (
    <Pressable
      onPress={() => toggle(key)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open === key }}
      {...hover('u')}
    >
      <Text style={[styles.navLink, open === key && styles.navActive]}>
        {label} {open === key ? '▴' : '▾'}
      </Text>
    </Pressable>
  )
  return (
    <View ref={ref} style={[styles.header, narrow && styles.headerNarrow]}>
      <View style={styles.headerLeft}>
        <Link
          href="/"
          style={[styles.logo, narrow && { fontSize: 28 }]}
          accessibilityLabel="Padel JA, accueil"
        >
          PADEL JA
        </Link>
        {compact ? null : (
          <View style={styles.nav}>
            {trigger('features', 'Fonctionnalités')}
            {trigger('who', 'Pour qui')}
            {navLink('/outils', 'Outils gratuits')}
            {navLink('/tarifs', 'Tarifs')}
            {navLink('/faq', 'FAQ')}
          </View>
        )}
      </View>
      {compact ? (
        <Pressable
          onPress={onMenu}
          accessibilityRole="button"
          accessibilityLabel={menu ? 'Fermer le menu' : 'Ouvrir le menu'}
          style={styles.burger}
          {...hover('tab')}
        >
          <Text style={styles.burgerText}>{menu ? '✕' : '☰'}</Text>
        </Pressable>
      ) : (
        <View style={styles.headerRight}>
          {navLink(
            DEV_SPACE ? '/?espace=1' : '/connexion',
            DEV_SPACE ? 'Espace JA (dev)' : 'Connexion',
          )}
          <SiteButton label="Créer un tournoi" href="/connexion" event="entete" tone="encre" />
        </View>
      )}
      {open === 'features' ? (
        <View style={styles.mega}>
          {FEATURE_GROUPS.map((g) => (
            <View key={g.key} style={styles.megaCol}>
              <Text style={styles.megaKicker}>{g.label}</Text>
              {FEATURES.filter((f) => f.group === g.key).map((f) => (
                <Link
                  key={f.slug}
                  href={`/${f.slug}` as Href}
                  onPress={() => setOpen(null)}
                  asChild
                >
                  <Pressable style={styles.megaItem} {...hover('row')}>
                    <Text style={styles.megaTitle}>{f.title}</Text>
                    <Text style={styles.megaText} numberOfLines={1}>
                      {f.summary}
                    </Text>
                  </Pressable>
                </Link>
              ))}
            </View>
          ))}
          <View style={[styles.megaCol, styles.megaSide]}>
            <Text style={styles.megaKicker}>Tout voir</Text>
            <Link
              href="/fonctionnalites"
              onPress={() => setOpen(null)}
              style={styles.megaTitle}
              {...hover('u')}
            >
              Toutes les fonctionnalités →
            </Link>
          </View>
        </View>
      ) : null}
      {open === 'who' ? (
        <View style={[styles.mega, styles.whoMenu]}>
          <View style={styles.megaCol}>
            {WHO.map((w) => (
              <Link
                key={w.href}
                href={w.href}
                onPress={() => setOpen(null)}
                style={[styles.megaItem, styles.megaTitle, styles.whoItem]}
                {...hover('row')}
              >
                {w.label}
              </Link>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  )
}

function MobileMenu() {
  const [sub, setSub] = useState<'features' | 'who' | null>(null)
  const entry = (label: string, key: 'features' | 'who') => (
    <Pressable
      onPress={() => setSub(sub === key ? null : key)}
      accessibilityRole="button"
      accessibilityState={{ expanded: sub === key }}
      style={styles.mItem}
      {...hover('dim')}
    >
      <Text style={styles.mText}>
        {label} {sub === key ? '▴' : '▾'}
      </Text>
      <Text style={styles.mArrow}>{sub === key ? '↓' : '→'}</Text>
    </Pressable>
  )
  const link = (label: string, href: Href) => (
    <Link key={label} href={href} style={styles.mSub} {...hover('u')}>
      {label}
    </Link>
  )
  return (
    <View style={styles.mobileMenu}>
      {entry('Fonctionnalités', 'features')}
      {sub === 'features' ? (
        <View style={styles.mSubs}>
          {link('Toutes les fonctionnalités', '/fonctionnalites')}
          {FEATURES.map((f) => link(f.title, `/${f.slug}` as Href))}
        </View>
      ) : null}
      {entry('Pour qui', 'who')}
      {sub === 'who' ? (
        <View style={styles.mSubs}>{WHO.map((w) => link(w.label, w.href))}</View>
      ) : null}
      {(
        [
          ['Outils gratuits', '/outils'],
          ['Tarifs', '/tarifs'],
          ['FAQ', '/faq'],
        ] as const
      ).map(([label, href]) => (
        <Link key={href} href={href} style={styles.mItem} {...hover('dim')}>
          <Text style={styles.mText}>{label}</Text>
          <Text style={styles.mArrow}>→</Text>
        </Link>
      ))}
      <View style={styles.mActions}>
        <SiteButton label="Créer un tournoi" href="/connexion" event="menu" tone="blanc" full />
        <SiteButton label="Connexion" href="/connexion" tone="contourBlanc" full />
      </View>
    </View>
  )
}

function CtaBand() {
  const { narrow } = useSiteWidth()
  return (
    <View style={[styles.band, narrow && styles.bandNarrow]}>
      <Text style={[styles.bandTitle, narrow && { fontSize: 44, lineHeight: 48 }]}>
        Ton prochain tournoi commence ici
      </Text>
      <View style={[styles.bandSide, narrow && { alignItems: 'flex-start' }]}>
        <SiteButton label="Créer un tournoi →" href="/connexion" event="bandeau" tone="blanc" />
        <Text style={styles.bandSmall}>Gratuit le jour J · sans carte bancaire</Text>
      </View>
    </View>
  )
}

function Footer() {
  const { narrow } = useSiteWidth()
  return (
    <View style={[styles.footer, narrow && styles.footerNarrow]}>
      <View style={[styles.footerBrand, narrow && { flexBasis: '100%' }]}>
        <Text style={styles.footerLogo}>PADEL JA</Text>
        <Text style={styles.footerText}>
          Gestion de tournois de padel pour les juges-arbitres et les clubs.
        </Text>
        <Text style={styles.footerSmall}>© {new Date().getFullYear()} Padel JA</Text>
      </View>
      {FOOTER.map((col) => (
        <View key={col.title} style={[styles.footerCol, narrow && { flexBasis: '45%' }]}>
          <Text style={styles.footerKicker}>{col.title}</Text>
          {col.links.map((l) => (
            <Link key={l.href} href={l.href as Href} style={styles.footerLink} {...hover('u')}>
              {l.label}
            </Link>
          ))}
        </View>
      ))}
    </View>
  )
}

/** Appel à l'action mesuré dans Umami, puis navigation. */
export function cta(name: string, href: Href) {
  track(`cta-${name}`)
  router.push(href)
}

type Tone = 'piste' | 'encre' | 'blanc' | 'contour' | 'contourBlanc'

/** Bouton-lien du site : grand libellé Anton, aplat de couleur. `event` = appel à l'action mesuré (`cta-<event>`). */
export function SiteButton({
  label,
  href,
  onPress,
  event,
  tone = 'piste',
  full,
  onDark,
}: {
  label: string
  href?: Href
  onPress?: () => void
  event?: string
  tone?: Tone
  full?: boolean
  /** Sur fond sombre : ombre de survol blanche. */
  onDark?: boolean
}) {
  const press = () => {
    if (event) track(`cta-${event}`)
    onPress?.()
  }
  const box = StyleSheet.flatten([
    styles.btn,
    TONES[tone].box,
    full && { alignSelf: 'stretch' as const },
  ])
  const text = <Text style={[styles.btnText, TONES[tone].text]}>{label}</Text>
  const hv = hover('btn', onDark ? 'blanc' : TONES[tone].shadow)
  return href ? (
    <Link href={href} asChild onPress={press}>
      <Pressable style={box} {...hv}>
        {text}
      </Pressable>
    </Link>
  ) : (
    <Pressable onPress={press} style={box} accessibilityRole="button" {...hv}>
      {text}
    </Pressable>
  )
}

const TONES = {
  piste: { box: { backgroundColor: colors.piste }, text: { color: colors.blanc }, shadow: 'encre' },
  encre: { box: { backgroundColor: colors.encre }, text: { color: colors.blanc }, shadow: 'piste' },
  blanc: { box: { backgroundColor: colors.blanc }, text: { color: colors.encre }, shadow: 'encre' },
  contour: {
    box: { borderWidth: 2, borderColor: colors.encre },
    text: { color: colors.encre },
    shadow: 'piste',
  },
  contourBlanc: {
    box: { borderWidth: 2, borderColor: colors.blanc },
    text: { color: colors.blanc },
    shadow: 'blanc',
  },
} as const

/** Section pleine largeur : papier, sombre (encre) ou bleue (piste). */
export function Section({
  tone = 'papier',
  children,
  style,
}: {
  tone?: 'papier' | 'encre' | 'piste' | 'blanc'
  children: React.ReactNode
  style?: object
}) {
  const { narrow } = useSiteWidth()
  return (
    <View
      style={[
        styles.section,
        narrow && styles.sectionNarrow,
        { backgroundColor: colors[tone === 'papier' ? 'papier' : tone] },
        style,
      ]}
    >
      <View style={styles.sectionInner}>{children}</View>
    </View>
  )
}

/** Ouverture de page : surtitre, grand titre, flèches, actions ; visuel à droite (en dessous sur mobile). */
export function Hero({
  kicker,
  title,
  lead,
  points,
  dark,
  aside,
  children,
}: {
  kicker?: string
  title: string
  lead?: string
  points?: readonly string[]
  dark?: boolean
  aside?: React.ReactNode
  children?: React.ReactNode
}) {
  const { narrow, compact } = useSiteWidth()
  const ink = dark ? colors.blanc : colors.encre
  return (
    <Section tone={dark ? 'encre' : 'papier'} style={{ borderTopWidth: 0 }}>
      <View style={[styles.heroRow, compact && { flexDirection: 'column', alignItems: 'stretch' }]}>
        <Rise style={styles.heroText}>
          {kicker ? (
            <Text style={[styles.heroKicker, { color: ink, borderColor: ink }]}>{kicker}</Text>
          ) : null}
          <Text
            style={[
              styles.heroTitle,
              { color: ink },
              narrow && { fontSize: 50, lineHeight: 54 },
              compact && !narrow && { fontSize: 76, lineHeight: 80 },
            ]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {lead ? <Text style={[styles.lead, { color: ink }]}>{lead}</Text> : null}
          {points ? <Bullets items={points} color={ink} /> : null}
          {children}
        </Rise>
        {aside ? (
          <Rise delay={250} style={styles.heroAside}>
            {aside}
          </Rise>
        ) : null}
      </View>
    </Section>
  )
}

export function Bullets({
  items,
  color = colors.encre,
}: {
  items: readonly string[]
  color?: string
}) {
  return (
    <View style={{ gap: 10 }}>
      {items.map((t) => (
        <Text key={t} style={[styles.bullet, { color }]}>
          <Text style={styles.bulletArrow}>→ </Text>
          {t}
        </Text>
      ))}
    </View>
  )
}

/** En-tête de section : surtitre en capitales et titre Anton. */
export function SectionTitle({
  kicker,
  title,
  color = colors.encre,
}: {
  kicker: string
  title: string
  color?: string
}) {
  const { narrow } = useSiteWidth()
  return (
    <View style={{ gap: 10, marginBottom: 28 }}>
      <Text style={[styles.kicker, { color }]}>{kicker}</Text>
      <Text
        style={[styles.h2, { color }, narrow && { fontSize: 38, lineHeight: 42 }]}
        accessibilityRole="header"
      >
        {title}
      </Text>
    </View>
  )
}

/** Étapes numérotées 01, 02, 03… avec un texte court sous chacune. */
export function Steps({
  items,
  color = colors.encre,
}: {
  items: readonly (readonly [string, string?])[]
  color?: string
}) {
  return (
    <View style={site.row}>
      {items.map(([title, text], i) => (
        <View key={title} style={[styles.step, { borderColor: color }]}>
          <Text style={[styles.stepNum, { color }]}>{String(i + 1).padStart(2, '0')}</Text>
          <Text style={[styles.h3, { color }]}>{title}</Text>
          {text ? <Text style={[site.p, { color }]}>{text}</Text> : null}
        </View>
      ))}
    </View>
  )
}

/** Questions fréquentes repliables. */
export function Faq({ items }: { items: readonly (readonly [string, string])[] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <View style={styles.faq}>
      {items.map(([q, a], i) => (
        <View key={q} style={styles.faqItem}>
          <Pressable
            onPress={() => setOpen(open === i ? null : i)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open === i }}
            style={styles.faqQ}
            {...hover('u')}
          >
            <Text style={styles.h3}>{q}</Text>
            <Text style={styles.h3}>{open === i ? '−' : '+'}</Text>
          </Pressable>
          {open === i ? <Text style={site.p}>{a}</Text> : null}
        </View>
      ))}
    </View>
  )
}

// Grille en vigueur (Notion « Modèle de revenus », hypothèses PDEC-3), à valider avant mise en ligne
const OFFERS = [
  {
    name: 'Gratuit',
    price: '0 €',
    unit: 'le jour J',
    points: ['Import et export MOJA', 'Planning, scores, page publique', 'Convocations et mode TV'],
    action: 'Commencer',
  },
  {
    name: 'Inscriptions',
    price: '1 €',
    unit: 'par paire payée',
    points: ['Paiement encaissé par le club', "Liste d'attente", 'Remboursements en un geste'],
    action: 'Ouvrir les inscriptions',
    highlight: true,
  },
  {
    name: 'Club Pro',
    price: '29 €',
    unit: 'HT par mois',
    points: [
      'TV avec sponsors et couleurs',
      'SMS inclus, statistiques',
      'Widget pour le site du club',
    ],
    action: 'Passer au Club Pro',
  },
] as const

/** Les trois offres, en colonnes (empilées sur mobile). */
export function Pricing() {
  return (
    <View>
      <View style={site.row}>
        {OFFERS.map((o) => {
          const ink = 'highlight' in o ? colors.blanc : colors.encre
          return (
            <View
              key={o.name}
              style={[styles.offer, 'highlight' in o && { backgroundColor: colors.piste }]}
            >
              <Text style={[styles.kicker, { color: ink }]}>{o.name.toUpperCase()}</Text>
              <Text style={[styles.price, { color: ink }]}>{o.price}</Text>
              <Text style={[styles.offerUnit, { color: ink }]}>{o.unit}</Text>
              <Bullets items={o.points} color={ink} />
              <View style={{ flex: 1 }} />
              <SiteButton
                label={o.action}
                href="/connexion"
                event={`tarif-${o.name.toLowerCase()}`}
                tone={'highlight' in o ? 'blanc' : 'encre'}
                full
              />
            </View>
          )
        })}
      </View>
      <Text style={[site.p, { marginTop: 18, maxWidth: 900 }]}>
        <Text style={{ color: colors.pisteHover, fontFamily: fonts.monoBold }}>1 € par paire</Text>{' '}
        sur les inscriptions payées en ligne, affiché au joueur ou absorbé par le club. Le jour J
        reste gratuit, l'abonnement Club Pro est facultatif.
      </Text>
    </View>
  )
}

/** Faux téléphone des maquettes : cadre noir arrondi, contenu libre. */
export function Phone({ children }: { children: React.ReactNode }) {
  return <View style={styles.phone}>{children}</View>
}

export const site = StyleSheet.create({
  kicker: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.8, color: colors.grisTexte },
  hero: {
    fontFamily: fonts.display,
    fontSize: 64,
    lineHeight: 70,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  h1: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 50,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  h2: { fontFamily: fonts.display, fontSize: 24, color: colors.encre, textTransform: 'uppercase' },
  p: {
    fontFamily: fonts.monoMedium,
    fontSize: 15,
    lineHeight: 23,
    color: colors.encre,
    maxWidth: 720,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  card: {
    flex: 1,
    minWidth: 240,
    borderTopWidth: rules.section,
    borderColor: colors.encre,
    paddingTop: 12,
    gap: 8,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' },
})

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  scroll: { minHeight: '100%' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 56,
    paddingVertical: 20,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    backgroundColor: colors.papier,
    gap: 16,
    zIndex: 10,
  },
  headerNarrow: { paddingHorizontal: 20, paddingVertical: 14 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 48 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  logo: { fontFamily: fonts.display, fontSize: 34, color: colors.encre },
  nav: { flexDirection: 'row', gap: 28 },
  navLink: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.encre },
  navActive: { textDecorationLine: 'underline', color: colors.pisteHover },
  whoItem: { paddingHorizontal: 8 },
  burger: {
    width: 48,
    height: 48,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burgerText: { fontFamily: fonts.monoBold, fontSize: 22, color: colors.encre },
  mega: {
    position: 'absolute',
    top: '100%',
    left: 56,
    right: 56,
    marginTop: 8,
    backgroundColor: colors.blanc,
    borderWidth: 3,
    borderColor: colors.encre,
    flexDirection: 'row',
    // ombre portée « brutaliste » des maquettes (web)
    boxShadow: `14px 14px 0 ${colors.encre}`,
  },
  whoMenu: { right: undefined, left: 260, width: 320 },
  megaCol: {
    flex: 1,
    minWidth: 0,
    padding: 24,
    gap: 6,
    borderRightWidth: 1.5,
    borderColor: colors.encre,
  },
  megaSide: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 260,
    borderRightWidth: 0,
    backgroundColor: colors.papier,
  },
  megaKicker: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  megaItem: {
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderBottomWidth: 1.5,
    borderColor: '#dddddd',
  },
  megaTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  megaText: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  mobileMenu: {
    backgroundColor: colors.encre,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flex: 1,
  },
  mItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 18,
    borderBottomWidth: 1.5,
    borderColor: colors.blanc,
  },
  mText: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  mArrow: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.blanc },
  mSubs: { paddingVertical: 8, gap: 2 },
  mSub: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.blanc, paddingVertical: 8 },
  mActions: { gap: 10, marginTop: 28 },
  body: {
    paddingHorizontal: 48,
    paddingVertical: 40,
    gap: 28,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    flex: 1,
  },
  bodyNarrow: { paddingHorizontal: 20, paddingVertical: 24 },
  section: {
    paddingHorizontal: 56,
    paddingVertical: 64,
    borderTopWidth: rules.section,
    borderColor: colors.encre,
  },
  sectionNarrow: { paddingHorizontal: 20, paddingVertical: 40 },
  sectionInner: { maxWidth: 1328, width: '100%', alignSelf: 'center' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 48 },
  heroText: { flex: 1, gap: 28 },
  heroAside: { alignItems: 'center' },
  heroKicker: {
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontFamily: fonts.monoBold,
    fontSize: 13,
  },
  heroTitle: {
    fontFamily: fonts.display,
    fontSize: 100,
    lineHeight: 104,
    textTransform: 'uppercase',
  },
  lead: { fontFamily: fonts.monoMedium, fontSize: 18, lineHeight: 27, maxWidth: 720 },
  bullet: { fontFamily: fonts.monoBold, fontSize: 18, lineHeight: 24 },
  bulletArrow: { fontFamily: fonts.display },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  h2: { fontFamily: fonts.display, fontSize: 60, lineHeight: 64, textTransform: 'uppercase' },
  h3: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 30,
    color: colors.encre,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  step: { flex: 1, minWidth: 220, borderTopWidth: rules.section, paddingTop: 16, gap: 8 },
  stepNum: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60 },
  faq: { borderTopWidth: rules.section, borderColor: colors.encre },
  faqItem: { borderBottomWidth: 1.5, borderColor: colors.encre, paddingVertical: 16, gap: 10 },
  faqQ: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  offer: {
    flex: 1,
    minWidth: 260,
    borderWidth: 3,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 24,
    gap: 12,
  },
  price: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76 },
  offerUnit: { fontFamily: fonts.monoBold, fontSize: 14, marginTop: -8 },
  btn: {
    height: 56,
    paddingHorizontal: 26,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  btnText: { fontFamily: fonts.display, fontSize: 21, textTransform: 'uppercase' },
  band: {
    backgroundColor: colors.piste,
    borderTopWidth: rules.section,
    borderColor: colors.encre,
    paddingHorizontal: 56,
    paddingVertical: 72,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 28,
  },
  bandNarrow: {
    paddingHorizontal: 20,
    paddingVertical: 48,
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  bandTitle: {
    fontFamily: fonts.display,
    fontSize: 76,
    lineHeight: 80,
    color: colors.blanc,
    textTransform: 'uppercase',
    flexShrink: 1,
    maxWidth: 900,
  },
  bandSide: { gap: 10, alignItems: 'flex-end' },
  bandSmall: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.blanc },
  footer: {
    backgroundColor: colors.encre,
    paddingHorizontal: 56,
    paddingVertical: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 36,
  },
  footerNarrow: { paddingHorizontal: 20, paddingVertical: 36, gap: 28 },
  footerBrand: { flex: 1.2, minWidth: 220, gap: 16 },
  footerLogo: { fontFamily: fonts.display, fontSize: 40, color: colors.blanc },
  footerText: {
    fontFamily: fonts.monoMedium,
    fontSize: 15,
    lineHeight: 24,
    color: '#e0e0e0',
    maxWidth: 300,
  },
  footerSmall: { fontFamily: fonts.monoMedium, fontSize: 13, color: '#c8c8c8' },
  footerCol: { flex: 1, minWidth: 150, gap: 12 },
  footerKicker: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: '#c8c8c8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  footerLink: { fontFamily: fonts.monoMedium, fontSize: 15, color: colors.blanc },
  phone: {
    width: 280,
    minHeight: 520,
    borderWidth: 9,
    borderColor: colors.encre,
    borderRadius: 34,
    backgroundColor: colors.papier,
    overflow: 'hidden',
  },
})

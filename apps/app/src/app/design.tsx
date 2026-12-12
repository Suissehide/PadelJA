import {
  Banner,
  BottomNav,
  BracketMatch,
  Button,
  Card,
  Checkbox,
  ChoiceList,
  Choices,
  ClubLogo,
  ColorPicker,
  CourtTV,
  ErrorText,
  Field,
  FileDrop,
  fonts,
  H2,
  Header,
  HeaderTV,
  KeyFigures,
  Kicker,
  Label,
  ListRow,
  MatchCard,
  MatchLine,
  MemberRow,
  Meta,
  NextMatchCard,
  NextTV,
  PaymentRow,
  PoolGrid,
  ResultRow,
  RoleChip,
  rules,
  ScorePad,
  SectionTitle,
  SponsorTV,
  StandingRow,
  Status,
  Steps,
  Switch,
  ThemeProvider,
  Title,
  Toast,
  TournamentCard,
  TournamentHero,
  typeTV,
  useTheme,
  useToast,
} from '@padelja/design-system'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

const TEAMS = [
  { id: 'a', label: 'Leroy / Garcia' },
  { id: 'b', label: 'Mercier / Noël' },
  { id: 'c', label: 'Caron / Dumas' },
  { id: 'd', label: 'Bertin / Roux' },
]
const GRID = [
  ['', '6-2', '6-4', '7-5'],
  ['2-6', '', '6-3', '4-6'],
  ['4-6', '3-6', '', '6-1'],
  ['5-7', '6-4', '1-6', ''],
]
const RESULTS: Record<string, string> = Object.fromEntries(
  TEAMS.flatMap((r, i) => TEAMS.map((col, j) => [`${r.id}:${col.id}`, GRID[i]?.[j] ?? ''])),
)

/** Catalogue du design system : composants en clair, sombre et aux couleurs d'un club. */
export default function DesignCatalog() {
  const [mode, setMode] = useState<'clair' | 'sombre'>('clair')
  const [club, setClub] = useState<string | null>(null)
  return (
    <ThemeProvider mode={mode} club={club}>
      <Catalog mode={mode} setMode={setMode} club={club} setClub={setClub} />
    </ThemeProvider>
  )
}

function Catalog(p: {
  mode: 'clair' | 'sombre'
  setMode: (m: 'clair' | 'sombre') => void
  club: string | null
  setClub: (c: string | null) => void
}) {
  const c = useTheme()
  const [field, setField] = useState('')
  const [tab, setTab] = useState('A')
  const [check, setCheck] = useState(true)
  const [on, setOn] = useState(true)
  const [nav, setNav] = useState('Ma paire')
  const toast = useToast()
  const [choice, setChoice] = useState('ab')
  const [step, setStep] = useState(0)
  const [swatch, setSwatch] = useState<string>('#00603a')
  const h = (t: string) => <Text style={[styles.kicker, { color: c.grisTexte }]}>{t}</Text>
  return (
    <SafeAreaView style={[styles.page, { backgroundColor: c.papier }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.header, { borderColor: c.encre }]}>
          {h('PACKAGES/DESIGN-SYSTEM')}
          <Text style={[styles.title, { color: c.encre }]}>Design system</Text>
        </View>
        <Choices
          options={[
            { value: 'clair', label: 'Plein soleil' },
            { value: 'sombre', label: 'Sombre' },
          ]}
          value={p.mode}
          onChange={p.setMode}
        />
        <Choices
          options={[
            { value: '', label: 'Bleu piste' },
            { value: '#1a4d2e', label: 'Club vert' },
            { value: '#ffe600', label: 'Club jaune' },
          ]}
          value={p.club ?? ''}
          onChange={(v) => p.setClub(v || null)}
        />
        {h('COULEURS')}
        <View style={styles.swatches}>
          {Object.entries(c).map(([k, v]) => (
            <View key={k} style={styles.swatch}>
              <View style={[styles.chip, { backgroundColor: v, borderColor: c.encre }]} />
              <Text style={[styles.meta, { color: c.encre }]}>
                {k} {v}
              </Text>
            </View>
          ))}
        </View>
        {h('COMPOSANTS · COMMUNS')}
        {h('PJ-BOUTON')}
        <View style={styles.inline}>
          <Button label="Valider la poule" arrow />
          <Button label="Appeler sur P3" variant="bleu" />
          <Button label="Reporter" variant="contour" />
          <Button label="Imprimer" variant="discret" />
        </View>
        {h('PJ-STATUT')}
        <View style={styles.inline}>
          <Status status="direct" />
          <Status status="appele" />
          <Status status="attente" />
          <Status status="retard" label="+12 MIN" />
          <Status status="forfait" />
          <Status status="termine" />
        </View>
        {h('PJ-ONGLETS')}
        <Choices
          options={['A', 'B', 'C', 'D'].map((v) => ({ value: v, label: v }))}
          value={tab}
          onChange={setTab}
        />
        {h('TEXTES')}
        <Header>
          <Kicker>3 POULES · 12 PAIRES</Kicker>
          <Title>Titre d'écran</Title>
        </Header>
        <H2>INTERTITRE DE BLOC</H2>
        <SectionTitle>INTERTITRE DE SECTION</SectionTitle>
        <Label>Texte courant · Leroy / Garcia</Label>
        <Meta>Texte secondaire · P100 M · 9 h 00</Meta>
        <ErrorText>Message d'erreur : set incomplet</ErrorText>
        {h('CASE À COCHER')}
        <Checkbox checked={check} onChange={setCheck} label="Piste 1" detail="Indoor · éclairée" />
        <Checkbox checked={!check} onChange={(v) => setCheck(!v)} label="Piste 2" />
        {h('INTERRUPTEUR')}
        <Switch
          value={on}
          onChange={setOn}
          label="Recevoir le bilan par e-mail le 1er du mois"
          detail="Prend effet tout de suite"
        />
        <Switch value={!on} onChange={(v) => setOn(!v)} label="Piste 3 disponible" />
        <Switch value={on} onChange={setOn} label="Réglage verrouillé" disabled />
        {h('ÉQUIPE ET RÔLES')}
        <View style={styles.row}>
          <RoleChip label="ADMIN CLUB" on />
          <RoleChip label="JAP" on={check} onPress={() => setCheck(!check)} />
          <RoleChip label="ADJOINT" on={false} onPress={() => {}} disabled />
        </View>
        <MemberRow
          name="Camille Martin"
          detail="camille@club.fr"
          you
          roles={[
            { value: 'ADMIN', label: 'ADMIN CLUB', on: true },
            { value: 'JAP', label: 'JAP', on: true },
          ]}
          action="Quitter le club"
          confirm="Quitter le club ? Vous perdrez l’accès."
          onAction={() => {}}
        />
        <MemberRow
          name="Hugo Leroy"
          detail="hugo@club.fr"
          roles={[
            { value: 'JAP', label: 'JAP', on: check, editable: true },
            { value: 'ASSISTANT', label: 'ADJOINT', on: true, editable: true },
          ]}
          onToggleRole={() => setCheck(!check)}
          action="Retirer"
          confirm="Retirer Hugo Leroy du club ?"
          onAction={() => {}}
        />
        <MemberRow
          name="adjoint@club.fr"
          detail="Expire le 19/12/2026"
          roles={[{ value: 'ASSISTANT', label: 'ADJOINT', on: false }]}
          badge="INVITATION ENVOYÉE"
          action="Révoquer"
          onAction={() => {}}
        />
        {h('CARTE ET LIGNE DE LISTE')}
        <Card>
          <Label>Carte encadrée</Label>
          <Meta>Un bloc : une paire, une piste, un tournoi</Meta>
        </Card>
        <ListRow>
          <Label>Ligne de liste</Label>
          <Meta>filet dessous</Meta>
        </ListRow>
        {h('PJ-CHAMP')}
        <Field
          label="Licence joueur 1"
          placeholder="N° de licence FFT"
          value={field}
          onChangeText={setField}
        />
        <Field
          label="Licence joueur 2"
          value="4520 113"
          hint="Garcia Hugo · 940 pts · licence valide"
        />
        <Field label="Avec erreur" value="6-4 4" error="Set incomplet" />
        {h('PJ-LIGNE-MATCH')}
        <View style={styles.bleed}>
          <MatchLine
            time="10:20"
            court="P2"
            teamA="Roux / Lambert"
            teamB="Faure / Girard"
            event="P100 M · Poule C"
            status="direct"
            score="6-4 3-6 5-4"
          />
          <MatchLine
            time="11:40"
            court="P3"
            teamA="Guerin / Boyer"
            teamB="Simon / Laurent"
            event="P100 M · Poule D"
            status="appele"
          />
          <MatchLine
            time="11:55"
            court="P4"
            teamA="Masson / Roche"
            teamB="Hubert / Lemoine"
            event="P25 D · Poule B"
            status="retard"
            statusLabel="+12 MIN"
          />
        </View>
        {h('PJ-LIGNE-CLASSEMENT')}
        <View style={styles.bleed}>
          <StandingRow
            rank={1}
            team="Leroy / Garcia"
            won={2}
            lost={0}
            sets="4-0"
            games="24-11"
            qualified
          />
          <StandingRow rank={3} team="Mercier / Noël" won={1} lost={1} sets="2-2" games="21-17" />
        </View>
        {h('PJ-MATCH-MOBILE')}
        <View style={[styles.phone, { borderColor: c.encre }]}>
          <MatchCard
            time="11:40"
            court="P3"
            teamA="Guerin / Boyer"
            teamB="Simon / Laurent"
            event="P100 M · Poule D"
            status="appele"
          />
          <MatchCard
            time="11:55"
            court="P4"
            teamA="Masson / Roche"
            teamB="Hubert / Lemoine"
            event="P25 D · Poule B"
            status="retard"
            statusLabel="+12 MIN"
          />
        </View>
        {h('COMPOSANTS · APP')}
        {h('PJ-NAV-MOBILE')}
        <View style={styles.phone}>
          <BottomNav
            items={['Ma paire', 'Ordre de jeu', 'Tableaux']}
            active={nav}
            onSelect={setNav}
          />
        </View>
        {h('PJ-BANDEAU')}
        <View style={[styles.phone, styles.stack]}>
          <Banner tone="alerte" text="Hors ligne · 2 saisies en attente" action="Synchro auto" />
          <Banner tone="info" text="Match appelé sur P3" action="Il y a 2 min" />
          <Banner tone="encre" text="Tournoi terminé" action="Voir le classement" />
        </View>
        {h('PJ-TOAST')}
        <View style={[styles.phone, styles.stack]}>
          <Toast tone="succes" text="Profil enregistré" />
          <Toast tone="info" text="3 e-mail(s) envoyé(s)" />
          <Toast tone="erreur" text="Connexion impossible, réessaie dans un instant" />
          <View style={styles.row}>
            <Button label="Succès" onPress={() => toast.success('Profil enregistré')} />
            <Button
              label="Erreur"
              variant="contour"
              onPress={() => toast.error('Connexion impossible, réessaie dans un instant')}
            />
          </View>
        </View>
        {h('PJ-CHOIX')}
        <View style={styles.phone}>
          <ChoiceList
            options={[
              {
                value: 'wo',
                title: 'Forfait',
                detail: "La paire ne s'est pas présentée avant le match",
              },
              { value: 'ab', title: 'Abandon', detail: 'Match commencé, score conservé tel quel' },
              {
                value: 'np',
                title: 'Match non disputé',
                detail: 'Aucun résultat, aucun point attribué',
              },
            ]}
            value={choice}
            onChange={setChoice}
          />
        </View>
        {h('COMPOSANTS · WEB')}
        {h('PJ-CHIFFRES')}
        <KeyFigures
          items={[
            { label: 'Joués', value: '18/42' },
            { label: 'En jeu', value: '3' },
            { label: 'Fin est.', value: '19:40' },
            { label: 'Retards', value: '1' },
          ]}
        />
        {h('PJ-ETAPES')}
        <Steps
          items={['Infos et épreuves', 'Pistes et horaires', 'Format', 'Inscriptions']}
          active={step}
          onSelect={setStep}
        />
        {h('COMPOSANTS · TV')}
        {h('PJ-PISTE-TV')}
        <View style={[styles.tv, { backgroundColor: c.piste }]}>
          <CourtTV
            court="P2"
            teamA="Roux / Lambert"
            teamB="Faure / Girard"
            scoreA="6 3 5"
            scoreB="4 6 4"
          />
          <CourtTV
            court="P4"
            teamA="Leroy / Garcia"
            teamB="Mercier / Noël"
            scoreA="2 6 3"
            scoreB="6 4 1"
          />
        </View>
        {h('PJ-SUIVANT-TV')}
        <NextTV
          time="11:40"
          info="P3 · P100 M · Poule D"
          teamA="Guerin / Boyer"
          teamB="Simon / Laurent"
        />
        <NextTV
          time="11:55"
          info="P4 · P25 D · Poule B"
          teamA="Masson / Roche"
          teamB="Hubert / Lemoine"
        />
        {h('COMPOSANTS · TABLEAU ET POULE')}
        {h('PJ-MATCH-TABLEAU')}
        <View style={styles.inline}>
          <View style={styles.bracket}>
            <BracketMatch
              info="Quart · P1 · 13:00"
              a={{ seed: 1, team: 'Dupont / Martin', score: '6 6' }}
              b={{ seed: 8, team: 'Picard / Roger', score: '3 4' }}
              winner="a"
            />
          </View>
          <View style={styles.bracket}>
            <BracketMatch
              info="Demie · P1 · 15:00"
              a={{ team: 'Vainq. Q1' }}
              b={{ team: 'Vainq. Q2' }}
            />
          </View>
        </View>
        {h('PJ-GRILLE-POULE')}
        <PoolGrid
          title="Poule A"
          info="P100 M · 2 qualifiés"
          teams={TEAMS}
          result={(a, b) => RESULTS[`${a}:${b}`] ?? null}
        />
        {h('PJ-CLAVIER-SCORE')}
        <View style={styles.phone}>
          <ScorePad
            target="Jeux · Leroy / Garcia"
            set={3}
            onDigit={() => {}}
            onCancel={() => {}}
            onNext={() => {}}
          />
        </View>
        {h('COMPOSANTS · INSCRIPTIONS ET JOUEURS')}
        {h('PJ-LIGNE-PAIEMENT')}
        <View style={styles.bleed}>
          <PaymentRow
            team="Dupont / Martin"
            event="P100 M"
            amount="30 €"
            mode="En ligne"
            state="paye"
          />
          <PaymentRow
            team="Masson / Roche"
            event="P25 D"
            amount="20 €"
            mode="Sur place"
            state="du"
          />
          <PaymentRow
            team="Caron / Dumas"
            event="P100 M"
            amount="30 €"
            mode="En ligne"
            state="rembourse"
          />
        </View>
        {h('PJ-CARTE-TOURNOI')}
        <View style={styles.inline}>
          <View style={styles.bracket}>
            <TournamentCard
              day="7"
              month="Nov."
              title="Tournoi de la Toussaint"
              club="Padel Club des Lucioles"
              events="P250 M · P100 X"
              places="6 places"
            />
          </View>
          <View style={styles.bracket}>
            <TournamentCard
              day="17"
              month="Oct."
              title="Open d'automne"
              club="Padel Club des Lucioles"
              events="P100 M · P25 D"
              full
            />
          </View>
        </View>
        {h('COMPOSANTS · TV CLUB PRO')}
        {h('PJ-SPONSOR-TV')}
        <SponsorTV name="Brasserie du Rhône" text="-10 % sur présentation du bracelet" />
        {h('PJ-ENTETE-TV')}
        <HeaderTV
          color="#00603a"
          tournament="Open d'automne"
          club="Padel Club des Lucioles"
          info="Canal 2 · 15:42"
          logo={<ClubLogo name="Padel Club des Lucioles" inverse size={56} />}
        />
        {h('PERSONNALISATION · CLUB ET TOURNOI')}
        {h('PJ-LOGO-CLUB')}
        <View style={styles.inline}>
          <ClubLogo name="Les Marées Padel" initials="LMP" color="#ab1f24" size={80} round />
          <ClubLogo name="Padel Club des Lucioles" color="#00603a" size={80} />
          <ClubLogo name="Padel JA" initials="PJ" size={32} />
        </View>
        {h('PJ-COULEUR')}
        <View style={styles.phone}>
          <ColorPicker label="Couleur du tournoi" value={swatch} onChange={setSwatch} />
        </View>
        {h('PJ-DEPOT-FICHIER')}
        <View style={styles.inline}>
          <View style={styles.bracket}>
            <FileDrop
              label="Logo du club"
              fileName="logo-lucioles.svg"
              help="SVG ou PNG transparent · 512 px minimum"
              preview={<ClubLogo name="Padel Club des Lucioles" color="#00603a" size={64} round />}
              onPick={() => {}}
            />
          </View>
          <View style={styles.bracket}>
            <FileDrop label="Image de fond" help="JPG 1920 × 1080" onPick={() => {}} />
          </View>
        </View>
        {h('PJ-PISTE-TV · COULEUR DU CLUB')}
        <View style={[styles.tv, { backgroundColor: swatch }]}>
          <CourtTV
            court="P3"
            teamA="Dupont / Martin"
            teamB="Faure / Girard"
            scoreA="6 4"
            scoreB="3 2"
            color={swatch}
          />
        </View>
        {h('JOUEUR · BANDEAU, PROCHAIN MATCH, PARCOURS')}
        <View style={styles.bleed}>
          <TournamentHero
            kicker="PADEL CLUB DES LUCIOLES · 16-18 OCT."
            title="Open d'automne"
            live="En direct · 18/42"
            tabs={{
              items: [
                { key: 'live', label: 'En direct' },
                { key: 'pools', label: 'Poules' },
              ],
              active: 'live',
              onSelect: () => {},
            }}
          />
        </View>
        <NextMatchCard
          kicker="Prochain match · Demi-finale"
          time="16:40"
          court="P2"
          opponent="Contre Roux / Lambert"
          note="Rendez-vous à la table du JA 15 min avant"
        />
        <ResultRow mark="V" win title="Mercier / Noël" meta="Poule A" value="6-3 6-4" />
        <ResultRow mark="D" title="Roux / Lambert" meta="Quart de finale" value="4-6 2-6" />
        {h('THÈME TV (10 M)')}
        <Text style={{ fontFamily: fonts.display, fontSize: typeTV.paire, color: c.encre }}>
          Roux / Lambert
        </Text>
        <Text style={{ fontFamily: fonts.display, fontSize: typeTV.score, color: c.piste }}>
          6-4 3-2
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 20, gap: 12, maxWidth: 1100, width: '100%' },
  bleed: { marginHorizontal: -20 },
  phone: { width: 370, maxWidth: '100%', borderWidth: 1.5 },
  stack: { gap: 12, borderWidth: 0 },
  row: { flexDirection: 'row', gap: 12 },
  tv: { paddingHorizontal: 32, maxWidth: 640 },
  bracket: { width: 340, maxWidth: '100%' },
  header: { borderBottomWidth: rules.section, paddingBottom: 12, gap: 6 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, paddingTop: 8 },
  title: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, textTransform: 'uppercase' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { width: 150, gap: 4 },
  chip: { height: 40, borderWidth: 1 },
  meta: { fontFamily: fonts.mono, fontSize: 11 },
})

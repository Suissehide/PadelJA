import {
  Button,
  colors,
  Header,
  Kicker,
  LinkRow,
  Meta,
  SectionTitle,
  Title,
} from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { Linking, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import {
  GuideStep,
  GuideWarning,
  MiniScreen,
  MOJA_MANUAL_URL,
  MOJA_URL,
  MojaFlow,
} from '@/components/MojaGuide'
import { DeskBody, PageHeader, useDesktop } from '@/components/WebShell'

/**
 * Tuto MOJA du juge-arbitre : avant le tournoi, export des inscrits Ten'Up depuis MOJA puis import
 * dans Padel JA ; après, export du classement Padel JA puis import et clôture dans MOJA sous 24 h.
 * Ouvert depuis la fiche du tournoi, l'import et l'export MOJA (tournamentId facultatif).
 */
export default function MojaGuideScreen() {
  const desktop = useDesktop()
  const { tournamentId } = useLocalSearchParams<{ tournamentId?: string }>()
  const open = (url: string) => Linking.openURL(url)

  const body = (
    <DeskBody desktop={desktop}>
      <Meta>
        MOJA (Mon Outil Juge-Arbitre) est l’application de la FFT où vivent les inscriptions Ten’Up
        et l’homologation. Vous y passez au début et à la fin du tournoi ; tout le reste se fait
        dans Padel JA.
      </Meta>
      <View style={styles.links}>
        <LinkRow
          title="Ouvrir MOJA"
          detail="moja.fft.fr · connexion avec votre compte FFT"
          onPress={() => open(MOJA_URL)}
        />
        <LinkRow
          title="Manuel utilisateur MOJA (PDF)"
          detail="Guide officiel de la FFT, 105 pages"
          onPress={() => open(MOJA_MANUAL_URL)}
        />
      </View>

      <SectionTitle>AVANT LE TOURNOI · RÉCUPÉRER LES INSCRITS</SectionTitle>
      <MojaFlow
        wide={desktop}
        direction="aller"
        file="inscrits.xlsx"
        from={
          <MiniScreen
            app="moja"
            title="Liste des inscrits"
            rows={[{ label: 'Paire 1 · licences OK' }, { label: 'Paire 2 · licences OK' }]}
            action="Exporter"
          />
        }
        to={
          <MiniScreen
            app="padelja"
            title="Import MOJA"
            rows={[{ label: 'Déposez le fichier', tone: 'vide' }]}
            action="Importer"
          />
        }
      />
      <GuideStep n={1} title="Connectez-vous à MOJA">
        <Meta>
          Allez sur moja.fft.fr et connectez-vous avec votre compte FFT (le même que Ten’Up).
        </Meta>
      </GuideStep>
      <GuideStep n={2} title="Ouvrez votre tournoi">
        <Meta>
          Menu Compétitions, à gauche : retrouvez le tournoi par son numéro d’homologation, puis
          l’épreuve (P100 Messieurs, P250 Dames…).
        </Meta>
      </GuideStep>
      <GuideStep n={3} title="Exportez la liste des inscrits">
        <Meta>
          Exportez la liste en Excel ou CSV, un fichier par épreuve. Ce sont les paires inscrites
          sur Ten’Up : leurs licences ont déjà été contrôlées au moment de l’inscription, inutile de
          les revérifier.
        </Meta>
      </GuideStep>
      <GuideStep n={4} title="Importez le fichier dans Padel JA">
        <Meta>
          Ouvrez Import MOJA (menu du tournoi, rubrique Avant) et déposez le fichier. Si ses
          colonnes sont inconnues, indiquez une fois à quoi correspond chacune : le format est
          retenu pour les prochains imports. Vérifiez les ajouts et modifications, puis validez.
        </Meta>
        {tournamentId ? (
          <View style={styles.inline}>
            <Button
              label="Ouvrir l’import MOJA"
              arrow
              onPress={() => router.push({ pathname: '/import', params: { tournamentId } })}
            />
          </View>
        ) : null}
      </GuideStep>
      <GuideStep n={5} title="Refaites l’import à la clôture des inscriptions">
        <Meta>
          Des paires s’inscrivent ou se désistent jusqu’à la date limite : exportez et importez à
          nouveau. Padel JA montre seulement ce qui change (ajouts, modifications, retraits) et vous
          décochez ce que vous ne voulez pas appliquer.
        </Meta>
      </GuideStep>

      <GuideWarning title="Une paire inscrite hors Ten’Up doit aussi exister dans MOJA">
        <Meta>
          Une paire inscrite directement chez Padel JA (lien d’inscription, au comptoir) n’est pas
          connue de la FFT. Ajoutez-la dans votre tournoi MOJA, sinon son résultat ne comptera pas
          au classement. Tant qu’elle n’y est pas, le prochain import la propose en « Retrait » :
          décochez-la.
        </Meta>
      </GuideWarning>

      <SectionTitle>APRÈS LE TOURNOI · RENVOYER LES RÉSULTATS</SectionTitle>
      <MojaFlow
        wide={desktop}
        direction="retour"
        file="classement.csv"
        from={
          <MiniScreen
            app="padelja"
            title="Export MOJA"
            rows={[{ label: '1 · Martin / Durand' }, { label: '2 · Petit / Roux' }]}
            action="Générer le fichier"
          />
        }
        to={
          <MiniScreen
            app="moja"
            title="Résultats du tournoi"
            rows={[{ label: 'Résultats importés' }, { label: 'Homologation', tone: 'vide' }]}
            action="Clôturer"
          />
        }
      />
      <GuideStep n={6} title="Générez le classement dans Padel JA">
        <Meta>
          Passez le tournoi à « Terminé » après la dernière finale, puis ouvrez Export MOJA (menu du
          tournoi, rubrique Après). Quand tous les points sont réglés (scores, licences, numéro
          d’homologation), générez le fichier : rangs et points par joueur, rien à ressaisir.
        </Meta>
        {tournamentId ? (
          <View style={styles.inline}>
            <Button
              label="Ouvrir l’export MOJA"
              arrow
              onPress={() =>
                router.push({ pathname: '/classement/[id]', params: { id: tournamentId } })
              }
            />
          </View>
        ) : null}
      </GuideStep>
      <GuideStep n={7} title="Importez le classement dans MOJA">
        <Meta>
          Dans MOJA, ouvrez le tournoi et importez le fichier dans les résultats de chaque épreuve.
          Vérifiez que chaque paire retrouve son rang.
        </Meta>
      </GuideStep>
      <GuideStep n={8} title="Clôturez l’homologation dans les 24 h">
        <Meta>
          Le règlement FFT demande au juge-arbitre de saisir les résultats et de clôturer
          l’homologation dans MOJA au plus tard 24 h après la fin du tournoi. Les points
          n’apparaissent dans Ten’Up qu’après le calcul du classement.
        </Meta>
      </GuideStep>
      <GuideStep n={9} title="Une erreur après la clôture ?">
        <Meta>
          Seul le juge-arbitre peut corriger : déclôturez l’homologation dans MOJA, corrigez (ou
          réimportez un fichier généré à nouveau dans Padel JA), puis clôturez de nouveau.
        </Meta>
      </GuideStep>

      <View style={styles.links}>
        <LinkRow
          title="Manuel MOJA"
          detail="Pour le détail de chaque écran de MOJA"
          onPress={() => open(MOJA_MANUAL_URL)}
        />
      </View>
      <BackButton onPress={() => router.back()} />
    </DeskBody>
  )

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker="Aide juge-arbitre · inscriptions et résultats FFT" title="Tuto MOJA" />
        <ScrollView>{body}</ScrollView>
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>AIDE JUGE-ARBITRE</Kicker>
          <Title>Tuto MOJA</Title>
        </Header>
        {body}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  links: { gap: 8 },
  inline: { flexDirection: 'row', marginTop: 4 },
})

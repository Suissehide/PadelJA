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
import { tr } from '@/lib/i18n'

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
      <Meta>{tr('aideMoja.mojaMonOutilJuge')}</Meta>
      <View style={styles.links}>
        <LinkRow
          title={tr('aideMoja.ouvrirMoja')}
          detail={tr('aideMoja.mojaFftFrConnexion')}
          onPress={() => open(MOJA_URL)}
        />
        <LinkRow
          title={tr('aideMoja.manuelUtilisateurMojaPdf')}
          detail={tr('aideMoja.guideOfficielFft105')}
          onPress={() => open(MOJA_MANUAL_URL)}
        />
      </View>

      <SectionTitle>{tr('aideMoja.avantTournoiRecupererInscrits')}</SectionTitle>
      <MojaFlow
        wide={desktop}
        direction="aller"
        file="inscrits.xlsx"
        from={
          <MiniScreen
            app="moja"
            title={tr('ja.listeInscrits')}
            rows={[
              { label: tr('aideMoja.paire1LicencesOk') },
              { label: tr('aideMoja.paire2LicencesOk') },
            ]}
            action={tr('aideMoja.exporter')}
          />
        }
        to={
          <MiniScreen
            app="padelja"
            title={tr('ja.importMoja')}
            rows={[{ label: tr('aideMoja.deposezFichier'), tone: 'vide' }]}
            action={tr('aideMoja.importer')}
          />
        }
      />
      <GuideStep n={1} title={tr('aideMoja.connectezVousMoja')}>
        <Meta>{tr('aideMoja.allezSurMojaFft')}</Meta>
      </GuideStep>
      <GuideStep n={2} title={tr('aideMoja.ouvrezVotreTournoi')}>
        <Meta>{tr('aideMoja.menuCompetitionsGaucheRetrouvez')}</Meta>
      </GuideStep>
      <GuideStep n={3} title={tr('aideMoja.exportezListeInscrits')}>
        <Meta>{tr('aideMoja.exportezListeExcelOu')}</Meta>
      </GuideStep>
      <GuideStep n={4} title={tr('aideMoja.importezFichierDansPadel')}>
        <Meta>{tr('aideMoja.ouvrezImportMojaMenu')}</Meta>
        {tournamentId ? (
          <View style={styles.inline}>
            <Button
              label={tr('aideMoja.ouvrirImportMoja')}
              arrow
              onPress={() => router.push({ pathname: '/import', params: { tournamentId } })}
            />
          </View>
        ) : null}
      </GuideStep>
      <GuideStep n={5} title={tr('aideMoja.refaitesImportClotureInscriptions')}>
        <Meta>{tr('aideMoja.pairesInscriventOuSe')}</Meta>
      </GuideStep>

      <GuideWarning title={tr('aideMoja.paireInscriteHorsTen')}>
        <Meta>{tr('aideMoja.paireInscriteDirectementChez')}</Meta>
      </GuideWarning>

      <SectionTitle>{tr('aideMoja.apresTournoiRenvoyerResultats')}</SectionTitle>
      <MojaFlow
        wide={desktop}
        direction="retour"
        file="classement.csv"
        from={
          <MiniScreen
            app="padelja"
            title={tr('ja.exportMoja')}
            rows={[{ label: '1 · Martin / Durand' }, { label: '2 · Petit / Roux' }]}
            action={tr('ja.genererFichier')}
          />
        }
        to={
          <MiniScreen
            app="moja"
            title={tr('aideMoja.resultatsTournoi')}
            rows={[
              { label: tr('aideMoja.resultatsImportes') },
              { label: tr('aideMoja.homologation'), tone: 'vide' },
            ]}
            action={tr('aideMoja.cloturer')}
          />
        }
      />
      <GuideStep n={6} title={tr('aideMoja.generezClassementDansPadel')}>
        <Meta>{tr('aideMoja.passezTournoiTermineApres')}</Meta>
        {tournamentId ? (
          <View style={styles.inline}>
            <Button
              label={tr('aideMoja.ouvrirExportMoja')}
              arrow
              onPress={() =>
                router.push({ pathname: '/classement/[id]', params: { id: tournamentId } })
              }
            />
          </View>
        ) : null}
      </GuideStep>
      <GuideStep n={7} title={tr('aideMoja.importezClassementDansMoja')}>
        <Meta>{tr('aideMoja.dansMojaOuvrezTournoi')}</Meta>
      </GuideStep>
      <GuideStep n={8} title={tr('aideMoja.cloturezHomologationDans24')}>
        <Meta>{tr('aideMoja.reglementFftDemandeJuge')}</Meta>
      </GuideStep>
      <GuideStep n={9} title={tr('aideMoja.erreurApresCloture')}>
        <Meta>{tr('aideMoja.seulJugeArbitrePeut')}</Meta>
      </GuideStep>

      <View style={styles.links}>
        <LinkRow
          title={tr('aideMoja.manuelMoja')}
          detail={tr('aideMoja.pourDetailChaqueEcran')}
          onPress={() => open(MOJA_MANUAL_URL)}
        />
      </View>
      <BackButton onPress={() => router.back()} />
    </DeskBody>
  )

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={tr('aideMoja.aideJugeArbitreInscriptions')} title={tr('ja.tutoMoja')} />
        <ScrollView>{body}</ScrollView>
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('aideMoja.aideJugeArbitre')}</Kicker>
          <Title>{tr('ja.tutoMoja')}</Title>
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

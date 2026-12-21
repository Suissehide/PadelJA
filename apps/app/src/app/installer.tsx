import {
  Button,
  colors,
  Download,
  fonts,
  Header,
  Icon,
  Kicker,
  type LucideIcon,
  rules,
  Share,
  SquarePlus,
  Title,
  useToast,
} from '@padelja/design-system'
import { router } from 'expo-router'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { APP_STORE_URL, PLAY_STORE_URL, useInstall } from '@/lib/install'

/**
 * Installer l'app web (PWA) sur l'écran d'accueil ou le bureau, lien « Installer l'app » de la
 * vitrine : un bouton là où le navigateur le permet (Chrome, Edge, Android), la marche à suivre
 * sur iPhone et iPad. Les liens des stores s'ajoutent quand les apps natives sont publiées.
 */
export default function InstallScreen() {
  const desktop = useDesktop()
  const toast = useToast()
  const { state, install } = useInstall()

  const onInstall = async () => {
    if (await install()) toast.success('Padel JA est installée')
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView>
        {desktop ? (
          <PageHeader kicker="App Padel JA" title="Installer l'app" />
        ) : (
          <Header style={styles.mHead}>
            <Kicker>APP PADEL JA</Kicker>
            <Title>INSTALLER L'APP</Title>
          </Header>
        )}
        <View style={[styles.body, desktop && styles.bodyDesk]}>
          <Text style={styles.lead}>
            Padel JA s'installe sans passer par un store : une icône sur ton écran d'accueil ou ton
            bureau, et l'app s'ouvre en plein écran, sans barre de navigateur.
          </Text>

          {state === 'installed' || state === 'native' ? (
            <>
              <Text style={styles.text}>C'est fait : tu utilises déjà l'app installée.</Text>
              <Button label="Ouvrir Padel JA" arrow onPress={() => router.replace('/')} />
            </>
          ) : null}

          {state === 'prompt' ? (
            <View style={[styles.buttons, !desktop && styles.stack]}>
              <Button label="Installer l'app" icon={Download} onPress={onInstall} />
            </View>
          ) : null}

          {state === 'ios' ? (
            <View style={styles.steps}>
              <Step n={1} icon={Share}>
                Touche le bouton Partager, en bas de Safari (en haut à droite dans Chrome).
              </Step>
              <Step n={2} icon={SquarePlus}>
                Choisis « Sur l'écran d'accueil ». Fais défiler la liste s'il n'apparaît pas tout de
                suite.
              </Step>
              <Step n={3}>Touche « Ajouter » : l'icône Padel JA rejoint tes apps.</Step>
            </View>
          ) : null}

          {state === 'unsupported' ? (
            <View style={styles.steps}>
              <Text style={styles.text}>
                Ce navigateur ne propose pas l'installation directe. Ouvre cette page dans Chrome ou
                Edge (ordinateur et Android) ou dans Safari (iPhone et iPad).
              </Text>
              <Text style={styles.text}>
                Ailleurs, cherche « Installer » ou « Ajouter à l'écran d'accueil » dans le menu du
                navigateur. Si rien ne s'affiche, l'app est peut-être déjà installée.
              </Text>
            </View>
          ) : null}

          {APP_STORE_URL || PLAY_STORE_URL ? (
            <View style={styles.stores}>
              <Kicker>AUSSI SUR LES STORES</Kicker>
              <View style={[styles.buttons, !desktop && styles.stack]}>
                {APP_STORE_URL ? (
                  <Button
                    label="App Store"
                    variant="contour"
                    onPress={() => Linking.openURL(APP_STORE_URL)}
                  />
                ) : null}
                {PLAY_STORE_URL ? (
                  <Button
                    label="Google Play"
                    variant="contour"
                    onPress={() => Linking.openURL(PLAY_STORE_URL)}
                  />
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function Step({ n, icon, children }: { n: number; icon?: LucideIcon; children: string }) {
  return (
    <View style={styles.step}>
      <Text style={styles.stepN}>{n}</Text>
      <Text style={[styles.text, styles.stepText]}>{children}</Text>
      {icon ? <Icon icon={icon} size={22} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  mHead: { paddingHorizontal: 20, paddingTop: 16 },
  page: { flex: 1, backgroundColor: colors.papier },
  body: { padding: 20, gap: 24 },
  bodyDesk: { paddingHorizontal: 32, paddingVertical: 40, maxWidth: 760 },
  lead: { fontFamily: fonts.monoMedium, fontSize: 17, lineHeight: 26, color: colors.encre },
  text: { fontFamily: fonts.mono, fontSize: 15, lineHeight: 23, color: colors.encre },
  buttons: { flexDirection: 'row', gap: 12 },
  stack: { flexDirection: 'column' },
  steps: { gap: 12 },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    padding: 14,
  },
  stepN: { fontFamily: fonts.display, fontSize: 28, color: colors.encre, width: 22 },
  stepText: { flex: 1 },
  stores: { gap: 12, borderTopWidth: rules.ligne, borderColor: colors.encre, paddingTop: 24 },
})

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
import { useT } from '@/lib/i18n'
import { APP_STORE_URL, PLAY_STORE_URL, useInstall } from '@/lib/install'

/**
 * Installer l'app web (PWA) sur l'écran d'accueil ou le bureau, lien « Installer l'app » de la
 * vitrine : un bouton là où le navigateur le permet (Chrome, Edge, Android), la marche à suivre
 * sur iPhone et iPad. Les liens des stores s'ajoutent quand les apps natives sont publiées.
 */
export default function InstallScreen() {
  const t = useT()
  const desktop = useDesktop()
  const toast = useToast()
  const { state, install } = useInstall()

  const onInstall = async () => {
    if (await install()) toast.success(t('install.done'))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView>
        {desktop ? (
          <PageHeader kicker={t('install.kicker')} title={t('nav.install')} />
        ) : (
          <Header style={styles.mHead}>
            <Kicker>{t('install.kicker').toUpperCase()}</Kicker>
            <Title>{t('nav.install').toUpperCase()}</Title>
          </Header>
        )}
        <View style={[styles.body, desktop && styles.bodyDesk]}>
          <Text style={styles.lead}>{t('install.lead')}</Text>

          {state === 'installed' || state === 'native' ? (
            <>
              <Text style={styles.text}>{t('install.already')}</Text>
              <Button label={t('install.open')} arrow onPress={() => router.replace('/')} />
            </>
          ) : null}

          {state === 'prompt' ? (
            <View style={[styles.buttons, !desktop && styles.stack]}>
              <Button label={t('nav.install')} icon={Download} onPress={onInstall} />
            </View>
          ) : null}

          {state === 'ios' ? (
            <View style={styles.steps}>
              <Step n={1} icon={Share}>
                {t('install.ios1')}
              </Step>
              <Step n={2} icon={SquarePlus}>
                {t('install.ios2')}
              </Step>
              <Step n={3}>{t('install.ios3')}</Step>
            </View>
          ) : null}

          {state === 'unsupported' ? (
            <View style={styles.steps}>
              <Text style={styles.text}>{t('install.unsupported')}</Text>
              <Text style={styles.text}>{t('install.elsewhere')}</Text>
            </View>
          ) : null}

          {APP_STORE_URL || PLAY_STORE_URL ? (
            <View style={styles.stores}>
              <Kicker>{t('install.stores')}</Kicker>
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

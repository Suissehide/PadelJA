import { Anton_400Regular } from '@expo-google-fonts/anton'
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
} from '@expo-google-fonts/ibm-plex-mono'
import { colors, ThemeProvider, ToastProvider } from '@padelja/design-system'
import { activateRules, registerRules } from '@padelja/fft-rules'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { Fragment, useEffect } from 'react'
import { ImpersonationBanner } from '@/components/ImpersonationBanner'
import { InstallBanner } from '@/components/InstallBanner'
import { OfflineBanner } from '@/components/OfflineBanner'
import { LocalizedUi } from '@/components/UiTexts'
import { WebShell } from '@/components/WebShell'
import { api } from '@/lib/api'
import { useLocale } from '@/lib/i18n'
// Garde l'invite d'installation du navigateur, envoyée une seule fois au chargement
import '@/lib/install'
import { useTrackRoute } from '@/lib/loginRedirect'
import { useNotifications } from '@/lib/push'
import { Sentry } from '@/lib/sentry'
import { useHotUpdates } from '@/lib/updates'

function RootLayout() {
  const [loaded] = useFonts({
    Anton_400Regular,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  })
  const locale = useLocale()
  useHotUpdates()
  useTrackRoute()
  useNotifications()
  // Saisons FFT saisies au back-office (PJA-78), ajoutées aux règles du code
  useEffect(() => {
    api
      .GET('/referential/rules')
      .then(({ data }) => {
        if (!data) return
        for (const r of data.versions) registerRules(r.version, r.rules as never)
        // Saison appliquée aux nouveaux tournois, après la bascule du 1er janvier (PJA-80)
        activateRules(data.active)
      })
      .catch(() => {})
  }, [])
  if (!loaded) return null
  // ponytail: thème clair imposé tant que les écrans lisent `colors` en dur ; passer `mode` au système une fois migrés vers useTheme
  return (
    <ThemeProvider mode="clair">
      <LocalizedUi>
        <ToastProvider>
          <ImpersonationBanner />
          <OfflineBanner />
          <WebShell>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.papier },
              }}
              // Changer de langue remonte les écrans : `tr` se lit au rendu, sans abonnement
              screenLayout={({ children }) => <Fragment key={locale}>{children}</Fragment>}
            />
          </WebShell>
          {/* Sous l'écran, pas par-dessus : les barres du bas (jour J, joueur) restent visibles */}
          <InstallBanner />
        </ToastProvider>
      </LocalizedUi>
    </ThemeProvider>
  )
}

export default Sentry.wrap(RootLayout)

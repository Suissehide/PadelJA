import { Anton_400Regular } from '@expo-google-fonts/anton'
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
} from '@expo-google-fonts/ibm-plex-mono'
import { colors, ThemeProvider } from '@padelja/design-system'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { OfflineBanner } from '@/components/OfflineBanner'
import { Sentry } from '@/lib/sentry'

function RootLayout() {
  const [loaded] = useFonts({
    Anton_400Regular,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  })
  if (!loaded) return null
  // ponytail: thème clair imposé tant que les écrans lisent `colors` en dur ; passer `mode` au système une fois migrés vers useTheme
  return (
    <ThemeProvider mode="clair">
      <OfflineBanner />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.papier } }}
      />
    </ThemeProvider>
  )
}

export default Sentry.wrap(RootLayout)

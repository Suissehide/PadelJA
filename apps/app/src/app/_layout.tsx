import { Anton_400Regular } from '@expo-google-fonts/anton'
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
} from '@expo-google-fonts/ibm-plex-mono'
import { colors } from '@padelja/design-system'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'

export default function RootLayout() {
  const [loaded] = useFonts({
    Anton_400Regular,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  })
  if (!loaded) return null
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.papier } }}
    />
  )
}

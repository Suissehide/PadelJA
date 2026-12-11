import { Button, Choices, colors, fonts, rules } from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Image, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { API_URL } from '@/lib/auth'

/** Visuel podium à partager (PJA-76) : carré pour les publications, story pour Instagram et WhatsApp. */
export default function PodiumScreen() {
  const { code, event } = useLocalSearchParams<{ code: string; event?: string }>()
  const [format, setFormat] = useState<'square' | 'story'>('square')
  const [message, setMessage] = useState<string | null>(null)
  const url = `${API_URL}/public/tournaments/${code}/podium.png?format=${format}${event ? `&event=${event}` : ''}`
  const fileName = `podium-${code}-${format}.png`

  async function share() {
    if (Platform.OS !== 'web') return Share.share({ url, message: url })
    const res = await fetch(url)
    if (!res.ok) return setMessage('Le podium sera disponible à la fin de l’épreuve.')
    const file = new File([await res.blob()], fileName, { type: 'image/png' })
    // Partage natif du navigateur (mobile) avec l'image jointe, sinon téléchargement
    if (navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: 'Podium' })
    else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = fileName
      a.click()
      setMessage('Image téléchargée : publie-la depuis ton téléphone ou ton ordinateur.')
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>INSTAGRAM · WHATSAPP · FACEBOOK</Text>
          <Text style={styles.title}>Podium à partager</Text>
        </View>
        <Choices
          options={[
            { value: 'square', label: 'Carré 1080 × 1080' },
            { value: 'story', label: 'Story 1080 × 1920' },
          ]}
          value={format}
          onChange={setFormat}
        />
        <Image
          source={{ uri: url }}
          style={[styles.preview, { aspectRatio: format === 'story' ? 1080 / 1920 : 1 }]}
          resizeMode="contain"
          onError={() => setMessage('Le podium sera disponible à la fin de l’épreuve.')}
        />
        {message ? <Text style={styles.meta}>{message}</Text> : null}
        <Button label="Partager l’image" onPress={share} />
        <Text style={styles.meta}>
          Noms des moins de 15 ans réduits et joueurs opposés à l’affichage masqués.
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  preview: { width: '100%', borderWidth: rules.ligne, borderColor: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
})

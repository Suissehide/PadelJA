import { Button, Choices, colors, fonts, rules } from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Image, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { API_URL } from '@/lib/auth'

type Format = 'square' | 'story' | 'a4'
const RATIO: Record<Format, number> = { square: 1, story: 1080 / 1920, a4: 1240 / 1754 }

/** Affiche d'annonce du tournoi (PJA-104), régénérée à chaque ouverture : publication, story, A4. */
export default function PosterScreen() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const [format, setFormat] = useState<Format>('square')
  const [template, setTemplate] = useState<'clair' | 'encre'>('clair')
  const [message, setMessage] = useState<string | null>(null)
  const url = `${API_URL}/public/tournaments/${code}/poster.png?format=${format}&template=${template}`
  const fileName = `affiche-${code}-${format}.png`

  async function share() {
    if (Platform.OS !== 'web') return Share.share({ url, message: url })
    const res = await fetch(url)
    if (!res.ok) return setMessage('Affiche disponible une fois le tournoi publié.')
    const file = new File([await res.blob()], fileName, { type: 'image/png' })
    if (format !== 'a4' && navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: 'Affiche du tournoi' })
    else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = fileName
      a.click()
      setMessage(
        format === 'a4'
          ? 'Image A4 téléchargée : imprime-la en pleine page.'
          : 'Image téléchargée.',
      )
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>INSTAGRAM · WHATSAPP · IMPRESSION</Text>
          <Text style={styles.title}>Affiche du tournoi</Text>
        </View>
        <Choices<Format>
          options={[
            { value: 'square', label: 'Carré' },
            { value: 'story', label: 'Story' },
            { value: 'a4', label: 'A4' },
          ]}
          value={format}
          onChange={setFormat}
        />
        <Choices<'clair' | 'encre'>
          options={[
            { value: 'clair', label: 'Clair' },
            { value: 'encre', label: 'Encre' },
          ]}
          value={template}
          onChange={setTemplate}
        />
        <Image
          source={{ uri: url }}
          style={[styles.preview, { aspectRatio: RATIO[format] }]}
          resizeMode="contain"
          onError={() => setMessage('Affiche disponible une fois le tournoi publié.')}
        />
        {message ? <Text style={styles.meta}>{message}</Text> : null}
        <Button
          label={format === 'a4' ? 'Télécharger pour imprimer' : 'Partager l’image'}
          onPress={share}
        />
        <Text style={styles.meta}>
          Nom, dates, épreuves et prix suivent le tournoi : modifie-le, l'affiche suit. Le QR mène à
          l'inscription en ligne.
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

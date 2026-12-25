import {
  Button,
  Choices,
  colors,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  useToast,
} from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Image, Platform, ScrollView, Share, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { API_URL } from '@/lib/auth'
import { tr, withLang } from '@/lib/i18n'

type Format = 'square' | 'story' | 'a4'
const RATIO: Record<Format, number> = { square: 1, story: 1080 / 1920, a4: 1240 / 1754 }

/** Affiche d'annonce du tournoi (PJA-104), régénérée à chaque ouverture : publication, story, A4. */
export default function PosterScreen() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const [format, setFormat] = useState<Format>('square')
  const [template, setTemplate] = useState<'clair' | 'encre'>('clair')
  const [message, setMessage] = useState<string | null>(null)
  const toast = useToast()
  const url = withLang(
    `${API_URL}/public/tournaments/${code}/poster.png?format=${format}&template=${template}`,
  )
  const fileName = `affiche-${code}-${format}.png`

  async function share() {
    if (Platform.OS !== 'web') return Share.share({ url, message: url })
    const res = await fetch(url)
    if (!res.ok) return setMessage(tr('affiche.afficheDisponibleFoisTournoi'))
    const file = new File([await res.blob()], fileName, { type: 'image/png' })
    if (format !== 'a4' && navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: tr('affiche.afficheTournoi') })
    else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = fileName
      a.click()
      toast.success(
        format === 'a4' ? tr('affiche.imageA4TelechargeeImprime') : tr('affiche.imageTelechargee'),
      )
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('affiche.instagramWhatsappImpression')}</Kicker>
          <Title>{tr('affiche.afficheTournoi')}</Title>
        </Header>
        <Choices<Format>
          options={[
            { value: 'square', label: tr('affiche.carre') },
            { value: 'story', label: tr('affiche.story') },
            { value: 'a4', label: 'A4' },
          ]}
          value={format}
          onChange={setFormat}
        />
        <Choices<'clair' | 'encre'>
          options={[
            { value: 'clair', label: tr('affiche.clair') },
            { value: 'encre', label: tr('affiche.encre') },
          ]}
          value={template}
          onChange={setTemplate}
        />
        <Image
          source={{ uri: url }}
          style={[styles.preview, { aspectRatio: RATIO[format] }]}
          resizeMode="contain"
          onError={() => setMessage(tr('affiche.afficheDisponibleFoisTournoi'))}
        />
        {message ? <Meta>{message}</Meta> : null}
        <Button
          label={
            format === 'a4' ? tr('affiche.telechargerPourImprimer') : tr('affiche.partagerImage')
          }
          onPress={share}
        />
        <Meta>{tr('affiche.nomDatesEpreuvesPrix')}</Meta>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  preview: { width: '100%', borderWidth: rules.ligne, borderColor: colors.encre },
})

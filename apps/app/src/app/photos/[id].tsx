import {
  Button,
  Choices,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  Title,
  useToast,
} from '@padelja/design-system'
import type { Photo } from '@padelja/shared'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { tr } from '@/lib/i18n'

const MAX = 1600

/** Photos du tournoi (PJA-100) : prises au bord de la piste, réduites puis publiées sur la page publique. */
export default function PhotosScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [list, setList] = useState<Photo[]>([])
  const [caption, setCaption] = useState('')
  const [consent, setConsent] = useState<'oui' | 'non'>('non')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const path = { tournamentId: id }

  const load = useCallback(() => {
    api
      .GET('/tournaments/{tournamentId}/photos', { params: { path: { tournamentId: id } } })
      .then((res) => {
        if (res.data) setList(res.data)
        else toast.error(errorMessage(res.error))
      })
  }, [id])
  useEffect(load, [load])

  async function pick(camera: boolean) {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 }
    const r = camera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts)
    const asset = r.canceled ? null : r.assets[0]
    if (!asset) return
    setBusy(true)
    const big = Math.max(asset.width, asset.height) > MAX
    const resize = asset.width >= asset.height ? { width: MAX } : { height: MAX }
    const out = await manipulateAsync(asset.uri, big ? [{ resize }] : [], {
      compress: 0.7,
      format: SaveFormat.JPEG,
      base64: true,
    })
    const res = await api.POST('/tournaments/{tournamentId}/photos', {
      params: { path },
      body: {
        data: (out.base64 ?? '').replace(/^data:image\/\w+;base64,/, ''),
        width: out.width,
        height: out.height,
        caption,
        consent: true,
      },
    })
    setBusy(false)
    if (res.data) {
      setCaption('')
      toast.success(tr('photos.photoPublieeSurPage'))
      load()
    } else toast.error(errorMessage(res.error))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {tr('photos.pagePubliqueRetraitSur')}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('public.tab.photos')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          <Field label={tr('photos.legendeFacultatif')} value={caption} onChangeText={setCaption} />
          <Text style={styles.note}>{tr('photos.pasMineurReconnaissableSans')}</Text>
          <Choices<'oui' | 'non'>
            options={[
              { value: 'non', label: tr('photos.verifier') },
              { value: 'oui', label: tr('photos.pasMineurOuAccord') },
            ]}
            value={consent}
            onChange={setConsent}
          />
          <View style={styles.row}>
            <Button
              label={tr('photos.prendrePhoto')}
              onPress={() => pick(true)}
              disabled={busy || consent !== 'oui'}
            />
            <Button
              label={tr('photos.depuisGalerie')}
              variant="contour"
              onPress={() => pick(false)}
              disabled={busy || consent !== 'oui'}
            />
          </View>
          {list.map((p) => (
            <View key={p.id} style={styles.card}>
              <Image
                source={{ uri: `${API_URL}${p.path}` }}
                style={[styles.img, { aspectRatio: p.width / p.height }, p.hidden && styles.dim]}
              />
              <Text style={styles.note}>
                {p.caption || tr('photos.sansLegende')}
                {p.hidden ? tr('photos.retraitDemandeParJoueur') : ''}
              </Text>
              <View style={styles.row}>
                {p.hidden ? (
                  <Button
                    label={tr('photos.remettreLigne')}
                    variant="discret"
                    onPress={async () => {
                      const res = await api.POST(
                        '/tournaments/{tournamentId}/photos/{id}/restore',
                        {
                          params: { path: { ...path, id: p.id } },
                        },
                      )
                      if (res.data) setList(res.data)
                    }}
                  />
                ) : null}
                <Button
                  label={tr('ja.supprimer')}
                  variant="discret"
                  onPress={async () => {
                    await api.DELETE('/tournaments/{tournamentId}/photos/{id}', {
                      params: { path: { ...path, id: p.id } },
                    })
                    load()
                  }}
                />
              </View>
            </View>
          ))}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  note: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 6, borderTopWidth: 1, borderColor: colors.encre, paddingTop: 10 },
  img: { width: '100%' },
  dim: { opacity: 0.35 },
})

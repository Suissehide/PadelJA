import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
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

const MAX = 1600

/** Photos du tournoi (PJA-100) : prises au bord de la piste, réduites puis publiées sur la page publique. */
export default function PhotosScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [list, setList] = useState<Photo[]>([])
  const [caption, setCaption] = useState('')
  const [consent, setConsent] = useState<'oui' | 'non'>('non')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const path = { tournamentId: id }

  const load = useCallback(() => {
    api
      .GET('/tournaments/{tournamentId}/photos', { params: { path: { tournamentId: id } } })
      .then((res) => {
        if (res.data) setList(res.data)
        else setMsg(errorMessage(res.error))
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
      setMsg('Photo publiée sur la page du tournoi.')
      load()
    } else setMsg(errorMessage(res.error))
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            PAGE PUBLIQUE · RETRAIT SUR DEMANDE
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Photos</Text>
        </View>
        <DeskBody desktop={desktop}>
          <Field label="Légende (facultatif)" value={caption} onChangeText={setCaption} />
          <Text style={styles.note}>
            Pas de mineur reconnaissable sans l'accord du club et de ses parents.
          </Text>
          <Choices<'oui' | 'non'>
            options={[
              { value: 'non', label: 'À vérifier' },
              { value: 'oui', label: 'Pas de mineur, ou accord obtenu' },
            ]}
            value={consent}
            onChange={setConsent}
          />
          <View style={styles.row}>
            <Button
              label="Prendre une photo"
              onPress={() => pick(true)}
              disabled={busy || consent !== 'oui'}
            />
            <Button
              label="Depuis la galerie"
              variant="contour"
              onPress={() => pick(false)}
              disabled={busy || consent !== 'oui'}
            />
          </View>
          {msg ? <Text style={styles.note}>{msg}</Text> : null}
          {list.map((p) => (
            <View key={p.id} style={styles.card}>
              <Image
                source={{ uri: `${API_URL}${p.path}` }}
                style={[styles.img, { aspectRatio: p.width / p.height }, p.hidden && styles.dim]}
              />
              <Text style={styles.note}>
                {p.caption || 'Sans légende'}
                {p.hidden ? ' · retrait demandé par un joueur, masquée' : ''}
              </Text>
              <View style={styles.row}>
                {p.hidden ? (
                  <Button
                    label="Remettre en ligne"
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
                  label="Supprimer"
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
  note: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 6, borderTopWidth: 1, borderColor: colors.encre, paddingTop: 10 },
  img: { width: '100%' },
  dim: { opacity: 0.35 },
})

import { colors, fonts } from '@padelja/design-system'
import type { Photo } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { Image, Platform, StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useLive } from '@/lib/live'

/** Galerie publique du tournoi (PJA-100), rechargée à chaque photo ajoutée ou retirée. */
export function PhotoGallery({ code, tournamentId }: { code: string; tournamentId?: string }) {
  const [list, setList] = useState<Photo[]>([])
  const load = useCallback(() => {
    api
      .GET('/public/tournaments/{code}/photos', { params: { path: { code } } })
      .then((res) => res.data && setList(res.data))
  }, [code])
  useEffect(load, [load])
  useLive(tournamentId, 'public', load)

  async function removal(id: string) {
    const ok =
      Platform.OS !== 'web' ||
      window.confirm('Vous figurez sur cette photo ? Elle sera retirée tout de suite.')
    if (!ok) return
    await api.POST('/public/photos/{id}/removal', { params: { path: { id } } })
    load()
  }

  if (!list.length) return <Text style={styles.note}>Pas encore de photo.</Text>
  return (
    <View style={styles.grid}>
      {list.map((p) => (
        <View key={p.id} style={styles.card}>
          <Image
            source={{ uri: `${API_URL}${p.path}` }}
            style={[styles.img, { aspectRatio: p.width / p.height }]}
            accessibilityLabel={p.caption || 'Photo du tournoi'}
          />
          {p.caption ? <Text style={styles.caption}>{p.caption}</Text> : null}
          <Text style={styles.note} onPress={() => removal(p.id)}>
            Vous êtes sur la photo ? Demander le retrait
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexBasis: 300, flexGrow: 1, gap: 4 },
  img: { width: '100%' },
  caption: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  note: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
})

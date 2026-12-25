import type { PublicClub } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

const date = (d: string) =>
  new Date(d).toLocaleDateString(localeTag(), { weekday: 'short', day: 'numeric', month: 'short' })

/**
 * Widget pour le site du club (PJA-73, Club Pro), à intégrer en iframe :
 * /widget/<club>?n=5&couleur=0a7d3b. Prochains tournois, inscription, et lien vers le direct.
 */
export default function ClubWidget() {
  const { id, n, couleur } = useLocalSearchParams<{ id: string; n?: string; couleur?: string }>()
  const [c, setC] = useState<PublicClub | null>(null)
  const accent = couleur && /^[0-9a-f]{6}$/i.test(couleur) ? `#${couleur}` : (c?.color ?? '#111111')

  useEffect(() => {
    const load = () =>
      api
        .GET('/public/clubs/{clubId}', { params: { path: { clubId: id } } })
        .then((res) => res.data && setC(res.data))
    load()
    const timer = setInterval(load, 30_000)
    return () => clearInterval(timer)
  }, [id])

  if (!c) return null
  if (!c.pro) return <Text style={styles.meta}>{tr('widget.widgetReserveAbonnementClub')}</Text>
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const open = (path: string) => Linking.openURL(`${origin}${path}`)
  const list = c.tournaments
    .filter((t) => t.upcoming)
    .sort(
      (a, b) =>
        Number(b.registrationOpen) - Number(a.registrationOpen) ||
        a.startsOn.localeCompare(b.startsOn),
    )
    .slice(0, Math.min(Number(n) || 5, 20))
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={[styles.title, { color: accent }]}>
        {tr('widget.tournois', { name: c.name })}
      </Text>
      {list.length ? null : <Text style={styles.meta}>{tr('widget.pasTournoiAnnoncePour')}</Text>}
      {list.map((t) => (
        <View key={t.code} style={[styles.row, { borderColor: accent }]}>
          <Text style={styles.meta}>
            {date(t.startsOn)} · {t.events.join(', ')}
          </Text>
          <Text style={styles.name}>{t.name}</Text>
          <View style={styles.inline}>
            {t.status === 'IN_PROGRESS' ? (
              <Text style={[styles.link, { color: accent }]} onPress={() => open(`/t/${t.code}`)}>
                {tr('widget.directTableauxScores')}
              </Text>
            ) : null}
            {t.registrationOpen ? (
              <Text
                style={[styles.link, { color: accent }]}
                onPress={() => open(`/inscription/${t.code}`)}
              >
                {tr('widget.inscrire')}
              </Text>
            ) : (
              <Text style={styles.link} onPress={() => open(`/t/${t.code}`)}>
                {tr('widget.voir')}
              </Text>
            )}
          </View>
        </View>
      ))}
      <Text style={styles.meta} onPress={() => open(`/clubs/${id}`)}>
        {tr('widget.tousTournoisClubPadel')}
      </Text>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { padding: 12, gap: 8, backgroundColor: '#ffffff' },
  title: { fontSize: 18, fontWeight: '700' },
  row: { borderLeftWidth: 4, paddingLeft: 10, paddingVertical: 4, gap: 2 },
  name: { fontSize: 16, fontWeight: '600', color: '#111111' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  link: { fontSize: 14, fontWeight: '600', color: '#111111' },
  meta: { fontSize: 13, color: '#555555' },
})

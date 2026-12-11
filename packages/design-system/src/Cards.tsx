import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/** Carte tournoi PJ-Carte-Tournoi : date en bloc noir, titre, club, épreuves, places restantes ou COMPLET. */
export function TournamentCard({
  day,
  month,
  title,
  club,
  events,
  places,
  full,
  onPress,
}: {
  day: string
  month: string
  title: string
  club?: string
  events?: string
  /** Ex. « 3 places » ; ignoré quand full. */
  places?: string
  full?: boolean
  onPress?: () => void
}) {
  const c = useTheme()
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'link' : undefined}
      style={[styles.card, { borderColor: c.encre, backgroundColor: c.blanc }]}
    >
      <View style={[styles.date, { backgroundColor: c.encre }]}>
        <Text style={[styles.day, { color: c.blanc }]}>{day}</Text>
        <Text style={[styles.month, { color: c.blanc }]}>{month.toUpperCase()}</Text>
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, { color: c.encre }]}>{title}</Text>
        {club ? <Text style={[styles.club, { color: c.grisTexte }]}>{club}</Text> : null}
        {events || places || full ? (
          <View style={styles.foot}>
            <Text style={[styles.events, { color: c.encre }]}>{events ?? ''}</Text>
            {full ? (
              <Text style={[styles.events, { color: c.grisTexte }]}>COMPLET</Text>
            ) : places ? (
              <Text style={[styles.events, { color: c.pisteHover }]}>{places}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

/** QR code PJ-QR : image du QR dans un cadre blanc, libellé dessous. */
export function QrCard({ uri, label, size = 140 }: { uri: string; label: string; size?: number }) {
  const c = useTheme()
  return (
    <View style={[styles.qr, { borderColor: c.encre }]}>
      <Image
        source={{ uri }}
        style={{ width: size, height: size }}
        accessibilityLabel={`QR code · ${label}`}
      />
      <Text style={[styles.qrLabel, { color: '#111111' }]}>{label.toUpperCase()}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderWidth: rules.ligne },
  date: { width: 72, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 12 },
  day: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36 },
  month: { fontFamily: fonts.monoBold, fontSize: 11 },
  body: { flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25, textTransform: 'uppercase' },
  club: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  events: { fontFamily: fonts.monoBold, fontSize: 12, textTransform: 'uppercase' },
  qr: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: rules.ligne,
  },
  qrLabel: { fontFamily: fonts.monoBold, fontSize: 12, textAlign: 'center', maxWidth: 160 },
})

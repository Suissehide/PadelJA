import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { ChevronRight, Icon } from './Icon'
import { useUiTexts } from './texts'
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
  action,
  tone,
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
  /** Cliquable : texte du lien à droite (« Voir le détail ») ; par défaut une flèche seule. */
  action?: string
  /** Couleur du bloc date : bleu (inscrit), orange (liste d'attente) ; noir par défaut. */
  tone?: 'piste' | 'alerte'
}) {
  const texts = useUiTexts()
  const c = useTheme()
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'link' : undefined}
      accessibilityHint={onPress ? (action ?? texts.openTournament) : undefined}
      style={(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        return [
          styles.card,
          { borderColor: c.encre, backgroundColor: c.blanc },
          onPress && hovered && { backgroundColor: c.papier, boxShadow: `4px 4px 0 ${c.encre}` },
        ]
      }}
    >
      <View
        style={[
          styles.date,
          { backgroundColor: tone === 'piste' ? c.piste : tone === 'alerte' ? c.alerte : c.encre },
        ]}
      >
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
              <Text style={[styles.events, { color: c.grisTexte }]}>{texts.full}</Text>
            ) : places ? (
              <Text style={[styles.events, { color: c.pisteHover }]}>{places}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* Cliquable : une flèche (et un libellé) à droite, pour qu'on comprenne qu'on peut ouvrir la carte */}
      {onPress ? (
        <View style={[styles.go, { borderColor: c.encre }]}>
          {action ? <Text style={[styles.goText, { color: c.encre }]}>{action}</Text> : null}
          <Icon icon={ChevronRight} size={22} />
        </View>
      ) : null}
    </Pressable>
  )
}

/**
 * Ligne cliquable : cadre blanc, intitulé, détail en gris et chevron à droite, comme la carte
 * tournoi. Au survol, fond papier et ombre décalée. Pour les listes d'actions (« À faire »).
 */
export function LinkRow({
  title,
  detail,
  onPress,
}: {
  title: string
  detail?: string
  onPress: () => void
}) {
  const c = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        return [
          styles.linkRow,
          { borderColor: c.encre, backgroundColor: c.blanc },
          hovered && { backgroundColor: c.papier, boxShadow: `4px 4px 0 ${c.encre}` },
        ]
      }}
    >
      <View style={styles.linkBody}>
        <Text style={[styles.linkTitle, { color: c.encre }]}>{title}</Text>
        {detail ? (
          <Text style={[styles.linkDetail, { color: c.grisTexte }]} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon icon={ChevronRight} size={20} />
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
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 10,
    borderWidth: rules.ligne,
  },
  linkBody: { flex: 1, minWidth: 0, gap: 2 },
  linkTitle: { fontFamily: fonts.monoBold, fontSize: 14 },
  linkDetail: { fontFamily: fonts.monoMedium, fontSize: 12 },
  card: { flexDirection: 'row', borderWidth: rules.ligne },
  go: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderLeftWidth: rules.ligne,
  },
  goText: { fontFamily: fonts.monoBold, fontSize: 12 },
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

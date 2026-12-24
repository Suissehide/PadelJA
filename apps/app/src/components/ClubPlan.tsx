import { colors, fonts, Icon } from '@padelja/design-system'
import { footprint, MAP_ITEMS, type MapItem } from '@padelja/shared'
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { useT } from '@/lib/i18n'
import { MAP_ICONS } from './mapIcons'

/** État d'une piste sur le plan : en jeu (bleu), appelée (noir), libre (blanc), fermée (hachurée). */
export type CourtTone = 'plan' | 'free' | 'playing' | 'called' | 'closed'

export const FILL: Record<CourtTone, { bg: string; ink: string; line: string; number: string }> = {
  plan: { bg: colors.blanc, ink: colors.encre, line: colors.grisClair, number: colors.piste },
  free: { bg: colors.blanc, ink: colors.encre, line: colors.grisClair, number: colors.encre },
  playing: { bg: colors.piste, ink: colors.blanc, line: '#ffffff88', number: colors.blanc },
  called: { bg: colors.encre, ink: colors.blanc, line: '#ffffff55', number: colors.blanc },
  closed: { bg: colors.grisFond, ink: colors.encre, line: colors.grisClair, number: colors.encre },
}
// Hachures d'une piste fermée (web) ; sur téléphone, le gris suffit
const hatch: ViewStyle =
  Platform.OS === 'web'
    ? ({
        backgroundImage: 'repeating-linear-gradient(45deg, #d6d3cc 0 3px, transparent 3px 9px)',
      } as ViewStyle)
    : {}

/** Une piste dessinée comme vue du dessus : cadre, filet au milieu, numéro et nom. */
export function PlanCourt({
  number,
  caption,
  vertical,
  cell,
  tone = 'plan',
  style,
}: {
  number: number
  caption: string
  vertical: boolean
  cell: number
  tone?: CourtTone
  style?: ViewStyle
}) {
  const { w, h } = footprint({ vertical })
  const f = FILL[tone]
  const big = Math.max(14, cell * 0.55)
  return (
    <View
      style={[
        styles.court,
        { width: w * cell, height: h * cell, backgroundColor: f.bg },
        tone === 'closed' && hatch,
        style,
      ]}
    >
      <View style={[styles.lines, { borderColor: f.line, margin: cell * 0.15 }]} />
      <View
        style={[
          vertical ? styles.netH : styles.netV,
          { backgroundColor: tone === 'plan' || tone === 'free' ? colors.encre : f.ink },
        ]}
      />
      <Text style={[styles.number, { color: f.number, fontSize: big, lineHeight: big * 1.1 }]}>
        P{number}
      </Text>
      <Text
        style={[
          styles.caption,
          { color: f.ink, backgroundColor: f.bg, fontSize: Math.max(9, Math.min(28, cell * 0.2)) },
        ]}
        numberOfLines={1}
      >
        {caption.toUpperCase()}
      </Text>
    </View>
  )
}

/** Un élément du club (table JA, entrée, buvette…) : pavé noir avec son repère. */
export function PlanItem({
  item,
  cell,
  style,
}: {
  item: Pick<MapItem, 'kind' | 'vertical'>
  cell: number
  style?: ViewStyle
}) {
  const { w, h } = footprint(item)
  const t = useT()
  const meta = MAP_ITEMS[item.kind]
  const label = t(`map.${item.kind}`)
  const small = w * h === 1
  const icon = MAP_ICONS[item.kind]
  return (
    <View style={[styles.item, { width: w * cell, height: h * cell }, style]}>
      {icon ? (
        <Icon icon={icon} size={Math.max(11, cell * 0.34)} color={colors.blanc} />
      ) : (
        <Text style={[styles.itemIcon, { fontSize: Math.max(10, cell * 0.3) }]}>{meta.short}</Text>
      )}
      <Text
        style={[styles.itemLabel, { fontSize: Math.max(7, cell * (small ? 0.18 : 0.2)) }]}
        numberOfLines={1}
      >
        {(small && label.length > 6 ? `${label.slice(0, 4)}.` : label).toUpperCase()}
      </Text>
    </View>
  )
}

export type BoardCourt = {
  key: string
  number: number
  caption: string
  x: number
  y: number
  vertical: boolean
  tone: CourtTone
}

/** Plan en lecture (TV, page joueur) : seulement la zone occupée, cadrée au plus juste. */
export function PlanBoard({
  courts,
  items,
  width,
  height = Number.POSITIVE_INFINITY,
}: {
  courts: BoardCourt[]
  items: MapItem[]
  width: number
  /** Hauteur disponible (TV) : le plan tient dans les deux sens. */
  height?: number
}) {
  const pieces = [
    ...courts.map((c) => ({ ...c, ...footprint(c) })),
    ...items.map((i) => ({ ...i, ...footprint(i) })),
  ]
  if (!pieces.length) return null
  const x0 = Math.min(...pieces.map((p) => p.x))
  const y0 = Math.min(...pieces.map((p) => p.y))
  const cols = Math.max(...pieces.map((p) => p.x + p.w)) - x0
  const rows = Math.max(...pieces.map((p) => p.y + p.h)) - y0
  const cell = Math.floor(Math.min(width / cols, height / rows))
  return (
    <View style={{ width: cols * cell, height: rows * cell }}>
      {items.map((i) => (
        <PlanItem
          key={i.kind}
          item={i}
          cell={cell}
          style={{ position: 'absolute', left: (i.x - x0) * cell, top: (i.y - y0) * cell }}
        />
      ))}
      {courts.map((c) => (
        <PlanCourt
          key={c.key}
          number={c.number}
          caption={c.caption}
          vertical={c.vertical}
          cell={cell}
          tone={c.tone}
          style={{ position: 'absolute', left: (c.x - x0) * cell, top: (c.y - y0) * cell }}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  court: { borderWidth: 2, borderColor: colors.encre, overflow: 'hidden', padding: 4 },
  lines: { ...StyleSheet.absoluteFill, borderWidth: 1.5 },
  netV: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, marginLeft: -1 },
  netH: { position: 'absolute', left: 0, right: 0, top: '50%', height: 2, marginTop: -1 },
  number: { fontFamily: fonts.display },
  caption: {
    position: 'absolute',
    left: 6,
    maxWidth: '92%',
    bottom: 4,
    paddingRight: 4,
    fontFamily: fonts.monoBold,
  },
  item: {
    backgroundColor: colors.encre,
    borderWidth: 1,
    borderColor: colors.papier,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemIcon: { color: colors.blanc, fontFamily: fonts.monoBold },
  itemLabel: { color: colors.blanc, fontFamily: fonts.monoBold },
})

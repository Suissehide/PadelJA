import type { ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/** Teintes proposées au club (PJ-Nuancier) : toutes lisibles avec du texte blanc. */
export const CLUB_SWATCHES = [
  { color: '#0068ad', name: 'Bleu piste' },
  { color: '#00603a', name: 'Vert club' },
  { color: '#ab1f24', name: 'Rouge' },
  { color: '#5d3c96', name: 'Violet' },
  { color: '#a34400', name: 'Orange brûlé' },
  { color: '#111111', name: 'Encre' },
] as const

/** Logo du club PJ-Logo-Club : l'image, sinon le sigle dans un carré (ou un rond) à la couleur du club. */
export function ClubLogo({
  name,
  initials,
  image,
  color,
  size = 56,
  round,
  inverse,
}: {
  name: string
  initials?: string
  image?: string | null
  color?: string | null
  size?: number
  round?: boolean
  /** Sur fond de couleur : cadre blanc, sigle blanc. */
  inverse?: boolean
}) {
  const c = useTheme()
  const box = { width: size, height: size, borderRadius: round ? size / 2 : 0 }
  if (image)
    return (
      <Image
        source={{ uri: image }}
        style={box}
        resizeMode="contain"
        accessibilityLabel={`Logo ${name}`}
      />
    )
  const sigle =
    initials ??
    name
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .map((w) => w[0])
      .join('')
      .slice(0, 3)
      .toUpperCase()
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Logo ${name}`}
      style={[
        styles.logo,
        box,
        inverse
          ? { borderWidth: 3, borderColor: '#FFFFFF' }
          : { backgroundColor: color ?? c.piste },
      ]}
    >
      <Text style={[styles.sigle, { fontSize: Math.round(size * 0.42) }]}>{sigle}</Text>
    </View>
  )
}

/** Nuancier PJ-Nuancier : six teintes, celle choisie entourée. */
export function Swatches({
  label,
  value,
  onChange,
  help = 'Seules les teintes lisibles avec du texte blanc sont proposées.',
}: {
  label: string
  value: string | null
  onChange: (color: string) => void
  help?: string
}) {
  const c = useTheme()
  return (
    <View style={styles.swatches}>
      <Text style={[styles.label, { color: c.grisTexte }]}>{label.toUpperCase()}</Text>
      <View style={styles.swatchRow}>
        {CLUB_SWATCHES.map((s) => {
          const on = value?.toLowerCase() === s.color
          return (
            <Pressable
              key={s.color}
              accessibilityRole="radio"
              accessibilityLabel={s.name}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(s.color)}
              style={[
                styles.swatch,
                { backgroundColor: s.color },
                on && {
                  borderWidth: 3,
                  borderColor: c.papier,
                  outlineColor: c.encre,
                  outlineWidth: 3,
                  outlineStyle: 'solid',
                },
              ]}
            />
          )
        })}
      </View>
      {help ? <Text style={[styles.help, { color: c.grisTexte }]}>{help}</Text> : null}
    </View>
  )
}

/** Dépôt de fichier PJ-Depot-Fichier : zone pointillée vide, ou fichier chargé avec aperçu et « Remplacer ». */
export function FileDrop({
  label,
  help,
  fileName,
  preview,
  onPick,
}: {
  label: string
  help?: string
  fileName?: string | null
  /** Aperçu (logo) quand un fichier est chargé. */
  preview?: ReactNode
  onPick: () => void
}) {
  const c = useTheme()
  return (
    <View style={styles.drop}>
      <Text style={[styles.label, { color: c.grisTexte }]}>{label.toUpperCase()}</Text>
      {fileName ? (
        <View style={[styles.loaded, { borderColor: c.encre, backgroundColor: c.blanc }]}>
          {preview}
          <View style={styles.grow}>
            <Text style={[styles.file, { color: c.encre }]} numberOfLines={1}>
              {fileName}
            </Text>
            {help ? <Text style={[styles.help, { color: c.grisTexte }]}>{help}</Text> : null}
          </View>
          <Pressable onPress={onPick} accessibilityRole="button">
            <Text style={[styles.replace, { color: c.encre }]}>Remplacer</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={onPick}
          accessibilityRole="button"
          style={[styles.empty, { borderColor: c.encre, backgroundColor: c.blanc }]}
        >
          <Text style={[styles.emptyTitle, { color: c.encre }]}>DÉPOSER UN FICHIER</Text>
          {help ? <Text style={[styles.help, { color: c.grisTexte }]}>{help}</Text> : null}
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0, gap: 6 },
  logo: { alignItems: 'center', justifyContent: 'center' },
  sigle: { fontFamily: fonts.display, color: '#FFFFFF', letterSpacing: 0.5 },
  swatches: { gap: 10 },
  label: { fontFamily: fonts.monoBold, fontSize: 12 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 44, height: 44 },
  help: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17 },
  drop: { gap: 8 },
  loaded: {
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    borderWidth: rules.ligne,
  },
  file: { fontFamily: fonts.monoBold, fontSize: 14 },
  replace: { fontFamily: fonts.monoBold, fontSize: 12, textDecorationLine: 'underline' },
  empty: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  emptyTitle: { fontFamily: fonts.display, fontSize: 20 },
})

import { createElement, type ReactNode, useState } from 'react'
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { Field } from './Field'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/** Teintes proposées au club (PJ-Couleur) : toutes lisibles avec du texte blanc. */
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

const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * Sélecteur de couleur PJ-Couleur : un seul champ déroulant. Les teintes du nuancier sont proposées,
 * la dernière option « Autre couleur » ouvre la saisie libre (pipette du navigateur sur le web, code #RRGGBB partout).
 */
export function ColorSelect({
  label,
  value,
  onChange,
  help = 'Les teintes proposées restent lisibles avec du texte blanc.',
}: {
  label: string
  value: string | null
  onChange: (color: string) => void
  help?: string
}) {
  const c = useTheme()
  const [open, setOpen] = useState(false)
  const preset = CLUB_SWATCHES.find((s) => s.color === value?.toLowerCase())
  const [custom, setCustom] = useState(!!value && !preset)
  const shown = custom ? (HEX.test(value ?? '') ? value : null) : (preset?.color ?? null)
  const name = custom
    ? `Autre couleur${HEX.test(value ?? '') ? ` · ${value}` : ''}`
    : (preset?.name ?? 'Choisir une couleur')

  const pick = (color: string | null) => {
    setOpen(false)
    if (color) {
      setCustom(false)
      onChange(color)
    } else setCustom(true)
  }

  const row = (key: string, color: string | null, text: string, on: boolean) => (
    <Pressable
      key={key}
      accessibilityRole="menuitem"
      accessibilityState={{ selected: on }}
      onPress={() => pick(color)}
      style={({ pressed }) => [
        styles.option,
        { borderColor: c.grisFond },
        (on || pressed) && { backgroundColor: c.grisFond },
      ]}
    >
      <Chip color={color} />
      <Text style={[styles.optionText, { color: c.encre }]}>{text}</Text>
      {on ? <Text style={[styles.optionText, { color: c.encre }]}>✓</Text> : null}
    </Pressable>
  )

  return (
    <View style={styles.swatches}>
      <Text style={[styles.label, { color: c.encre }]}>{label.toUpperCase()}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${name}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[styles.select, { borderColor: c.encre, backgroundColor: c.blanc }]}
      >
        <Chip color={shown} />
        <Text style={[styles.optionText, styles.grow, { color: c.encre }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.optionText, { color: c.encre }]}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? (
        <View style={[styles.menu, { borderColor: c.encre, backgroundColor: c.blanc }]}>
          {CLUB_SWATCHES.map((s) =>
            row(s.color, s.color, s.name, !custom && preset?.color === s.color),
          )}
          {row('autre', null, 'Autre couleur…', custom)}
        </View>
      ) : null}
      {custom ? (
        <View style={styles.customRow}>
          {Platform.OS === 'web'
            ? createElement('input', {
                type: 'color',
                value: HEX.test(value ?? '') ? value : CLUB_SWATCHES[0].color,
                onChange: (e: { target: { value: string } }) => onChange(e.target.value),
                'aria-label': 'Pipette',
                style: { width: 48, height: 48, padding: 0, border: 'none', cursor: 'pointer' },
              })
            : null}
          <View style={styles.grow}>
            <Field
              label="Code couleur (#RRGGBB)"
              value={value ?? ''}
              onChangeText={onChange}
              autoCapitalize="none"
              placeholder="#0068ad"
            />
          </View>
        </View>
      ) : null}
      {help ? <Text style={[styles.help, { color: c.grisTexte }]}>{help}</Text> : null}
    </View>
  )
}

function Chip({ color }: { color: string | null }) {
  const c = useTheme()
  return (
    <View
      style={[
        styles.chip,
        color
          ? { backgroundColor: color }
          : { borderWidth: rules.ligne, borderColor: c.grisClair, borderStyle: 'dashed' },
      ]}
    />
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
  select: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderWidth: 2,
  },
  menu: { borderWidth: 2, borderTopWidth: 0, marginTop: -10 },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
  },
  optionText: { fontFamily: fonts.monoMedium, fontSize: 14 },
  chip: { width: 24, height: 24 },
  customRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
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

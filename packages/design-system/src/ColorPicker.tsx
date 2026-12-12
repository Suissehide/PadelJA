import { useEffect, useRef, useState } from 'react'
import {
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Button } from './Button'
import { COLOR_PRESETS, HEX_COLOR, type Hsv, hexToHsv, hsvToHex } from './color'
import { Dialog } from './Dialog'
import { useTheme } from './theme'
import { fonts } from './tokens'

const HUES =
  'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)'
const clamp = (x: number) => Math.min(1, Math.max(0, x))

/** Zone tactile : renvoie la position du doigt (0-1) en x et y, au toucher puis en glissant. */
function useDrag(onMove: (x: number, y: number) => void) {
  const size = useRef({ w: 1, h: 1 })
  const move = (e: GestureResponderEvent) =>
    onMove(
      clamp(e.nativeEvent.locationX / size.current.w),
      clamp(e.nativeEvent.locationY / size.current.h),
    )
  return {
    onLayout: (e: { nativeEvent: { layout: { width: number; height: number } } }) => {
      size.current = { w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 }
    },
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: move,
    onResponderMove: move,
  }
}

/**
 * Sélecteur de couleur PJ-Couleur : la couleur choisie et « Modifier », qui ouvre une popup avec
 * le carré saturation/luminosité, la barre de teinte, le code hexadécimal et les teintes proposées.
 * Même rendu sur iOS, Android et web (dégradés CSS natifs, sans dépendance).
 */
export function ColorPicker({
  label,
  value,
  onChange,
  help,
}: {
  label: string
  value: string | null
  onChange: (color: string) => void
  help?: string
}) {
  const c = useTheme()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value ?? '')
  const valid = HEX_COLOR.test(value ?? '')
  const name = COLOR_PRESETS.find((p) => p.color === value?.toLowerCase())?.name

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.encre }]}>{label.toUpperCase()}</Text>
      <View style={styles.row}>
        <View
          style={[
            styles.preview,
            { backgroundColor: valid ? (value as string) : 'transparent', borderColor: c.encre },
          ]}
        />
        <View style={styles.grow}>
          <Text style={[styles.value, { color: c.encre }]}>{valid ? value : 'Aucune couleur'}</Text>
          {name ? <Text style={[styles.help, { color: c.grisTexte }]}>{name}</Text> : null}
        </View>
        <Button
          label="Modifier"
          variant="contour"
          onPress={() => {
            setDraft(value ?? '')
            setOpen(true)
          }}
        />
      </View>
      {help ? <Text style={[styles.help, { color: c.grisTexte }]}>{help}</Text> : null}
      <Dialog
        open={open}
        title={label}
        onClose={() => setOpen(false)}
        actions={
          <>
            <Button label="Annuler" variant="discret" onPress={() => setOpen(false)} />
            <Button
              label="Valider"
              disabled={!HEX_COLOR.test(draft)}
              onPress={() => {
                onChange(draft.toLowerCase())
                setOpen(false)
              }}
            />
          </>
        }
      >
        <ColorPanel value={draft} onChange={setDraft} />
      </Dialog>
    </View>
  )
}

/** Contenu de la popup : carré, teinte, code et teintes proposées. Exporté pour un usage en ligne. */
export function ColorPanel({
  value,
  onChange,
}: {
  value: string
  onChange: (color: string) => void
}) {
  const c = useTheme()
  const valid = HEX_COLOR.test(value)
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(valid ? value : COLOR_PRESETS[0].color))
  const [text, setText] = useState(value)

  // Couleur changée de l'extérieur (raccourci) : on recale le curseur sans perdre la teinte d'un gris
  // biome-ignore lint/correctness/useExhaustiveDependencies: on ne suit que la valeur reçue
  useEffect(() => {
    setText(value)
    if (valid && hsvToHex(hsv) !== value.toLowerCase()) {
      const next = hexToHsv(value)
      setHsv(next.s === 0 ? { ...next, h: hsv.h } : next)
    }
  }, [value])

  const set = (next: Hsv) => {
    setHsv(next)
    onChange(hsvToHex(next))
  }
  const square = useDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }))
  const hue = useDrag((x) => set({ ...hsv, h: Math.min(359.9, x * 360) }))
  const current = hsvToHex(hsv)
  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 })

  return (
    <View style={styles.panel}>
      <View
        {...square}
        accessibilityLabel="Saturation et luminosité"
        style={[styles.square, { backgroundColor: pure }]}
      >
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.white]} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.black]} />
        <View
          pointerEvents="none"
          style={[
            styles.cursor,
            { left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: current },
          ]}
        />
      </View>
      <View {...hue} accessibilityLabel="Teinte" style={styles.hue}>
        <View
          pointerEvents="none"
          style={[styles.hueCursor, { left: `${(hsv.h / 360) * 100}%`, backgroundColor: pure }]}
        />
      </View>
      <View style={styles.row}>
        <View
          style={[
            styles.preview,
            { backgroundColor: valid ? current : 'transparent', borderColor: c.encre },
          ]}
        />
        <TextInput
          accessibilityLabel="Code couleur"
          value={text}
          onChangeText={(t) => {
            setText(t)
            if (HEX_COLOR.test(t)) onChange(t.toLowerCase())
          }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={7}
          placeholder="#0068ad"
          placeholderTextColor={c.grisClair}
          style={[styles.hex, { borderColor: c.encre, color: c.encre, backgroundColor: c.blanc }]}
        />
      </View>
      <Text style={[styles.label, { color: c.grisTexte }]}>TEINTES PROPOSÉES</Text>
      <View style={styles.presets}>
        {COLOR_PRESETS.map((p) => {
          const on = value.toLowerCase() === p.color
          return (
            <Pressable
              key={p.color}
              accessibilityRole="radio"
              accessibilityLabel={p.name}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(p.color)}
              style={[
                styles.preset,
                { backgroundColor: p.color },
                on && {
                  borderWidth: 2,
                  borderColor: c.blanc,
                  outlineColor: c.encre,
                  outlineWidth: 2,
                  outlineStyle: 'solid',
                },
              ]}
            />
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  panel: { gap: 12 },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  value: { fontFamily: fonts.monoBold, fontSize: 15 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  square: { height: 200, overflow: 'hidden' },
  white: { backgroundImage: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))' },
  black: { backgroundImage: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' },
  cursor: {
    position: 'absolute',
    width: 16,
    height: 16,
    marginLeft: -8,
    marginTop: -8,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 2,
    elevation: 2,
  },
  hue: { height: 16, backgroundImage: HUES },
  hueCursor: {
    position: 'absolute',
    top: -3,
    width: 10,
    height: 22,
    marginLeft: -5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 2,
    elevation: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  preview: { width: 52, height: 52, borderWidth: 1.5 },
  hex: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    fontFamily: fonts.monoMedium,
    fontSize: 16,
  },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { width: 32, height: 32 },
  help: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17 },
})

import { useEffect, useRef, useState } from 'react'
import {
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { CLUB_SWATCHES } from './Club'
import { HEX_COLOR, type Hsv, hexToHsv, hsvToHex } from './color'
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
 * Sélecteur de couleur PJ-Couleur : carré saturation/luminosité, barre de teinte, code hexadécimal
 * et teintes du club en raccourci. Même rendu sur iOS, Android et web (dégradés CSS natifs, sans dépendance).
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
  const valid = HEX_COLOR.test(value ?? '')
  const [hsv, setHsv] = useState<Hsv>(() =>
    hexToHsv(valid ? (value as string) : CLUB_SWATCHES[0].color),
  )
  const [text, setText] = useState(value ?? '')

  // Couleur changée de l'extérieur (raccourci, chargement) : on recale le curseur sans perdre la teinte du gris
  // biome-ignore lint/correctness/useExhaustiveDependencies: on ne suit que la valeur reçue
  useEffect(() => {
    setText(value ?? '')
    if (valid && hsvToHex(hsv) !== value?.toLowerCase()) {
      const next = hexToHsv(value as string)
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
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.encre }]}>{label.toUpperCase()}</Text>
      <View style={[styles.box, { borderColor: c.encre, backgroundColor: c.blanc }]}>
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
        <View style={styles.presets}>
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
                  styles.preset,
                  { backgroundColor: s.color },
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
      {help ? <Text style={[styles.help, { color: c.grisTexte }]}>{help}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 8, maxWidth: 360 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  box: { borderWidth: 1.5, padding: 12, gap: 12 },
  square: { height: 160, overflow: 'hidden' },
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
  preview: { width: 48, height: 48, borderWidth: 1.5 },
  hex: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    fontFamily: fonts.monoMedium,
    fontSize: 16,
  },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { width: 28, height: 28 },
  help: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17 },
})

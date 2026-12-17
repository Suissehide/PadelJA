import { type ComponentRef, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { focusRing, useTheme } from './theme'
import { fonts } from './tokens'

/** Clés stables des cases (au plus 10 chiffres). */
const SLOTS = [...'abcdefghij']

type Props = {
  value: string
  onChangeText: (digits: string) => void
  /** Nombre de chiffres (6 pour le code de connexion). */
  length?: number
  /** Code refusé : cases en orange. */
  error?: boolean
  /** Vérification en cours : cases grisées, saisie bloquée. */
  disabled?: boolean
  autoFocus?: boolean
  /** Cases plus grandes (écran large). */
  large?: boolean
  label?: string
}

/**
 * PJ-Code : un code à chiffres affiché en cases séparées (3 + 3). Un seul champ invisible au-dessus des
 * cases reçoit la saisie : coller le code, ou le code proposé par le clavier (one-time-code), remplit tout.
 */
export function CodeInput({
  value,
  onChangeText,
  length = 6,
  error,
  disabled,
  autoFocus,
  large,
  label = 'Code à 6 chiffres',
}: Props) {
  const c = useTheme()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [focus, setFocus] = useState(false)
  const current = Math.min(value.length, length - 1)
  const size = large ? styles.caseLarge : styles.case
  const half = Math.ceil(length / 2)

  return (
    <Pressable
      onPress={() => input.current?.focus()}
      accessible={false}
      style={styles.wrap}
      disabled={disabled}
    >
      <View style={styles.row} pointerEvents="none">
        {SLOTS.slice(0, length).map((slot, i) => {
          const digit = value[i] ?? ''
          const active = focus && !disabled && i === current
          return (
            <View key={slot} style={[styles.row, i === half && { marginLeft: large ? 10 : 6 }]}>
              <View
                style={[
                  size,
                  {
                    borderColor: error ? c.alerte : disabled ? c.grisClair : c.encre,
                    backgroundColor: disabled ? c.grisFond : c.blanc,
                  },
                  active && focusRing(c.piste),
                ]}
              >
                <Text
                  style={[
                    large ? styles.digitLarge : styles.digit,
                    { color: error ? c.alerte : disabled ? c.grisTexte : c.encre },
                  ]}
                >
                  {digit}
                </Text>
                {active && !digit ? (
                  <View style={[styles.caret, { backgroundColor: c.piste }]} />
                ) : null}
              </View>
            </View>
          )
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        // Pas de maxLength : il couperait un code collé avec espace (« 688 102 ») avant le nettoyage
        onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        editable={!disabled}
        autoFocus={autoFocus}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        accessibilityLabel={label}
        caretHidden
        style={styles.hidden}
      />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', position: 'relative' },
  row: { flexDirection: 'row', gap: 6 },
  case: {
    width: 46,
    height: 60,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caseLarge: {
    width: 60,
    height: 76,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: { fontFamily: fonts.monoBold, fontSize: 28 },
  digitLarge: { fontFamily: fonts.monoBold, fontSize: 34 },
  caret: { position: 'absolute', width: 2, top: '22%', bottom: '22%' },
  // Champ réel posé sur les cases, transparent : il garde le focus, le collage et le remplissage automatique
  hidden: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    color: 'transparent',
    fontSize: 16,
  },
})

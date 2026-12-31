import { colors, fonts } from '@padelja/design-system'
import { messageScope, messageText, messageTitle, type PublicMessage } from '@padelja/shared'
import { StyleSheet, Text, View } from 'react-native'
import { hourMinute, useT } from '@/lib/i18n'

/**
 * Bandeau d'un message du JA (retard, pluie, changement de lieu), dans la langue du lecteur : page
 * publique, écran TV (`scale` : hauteur de l'écran / 720) et aperçu avant l'envoi.
 */
export function MessageBanner({ message, scale }: { message: PublicMessage; scale?: number }) {
  const t = useT()
  const z = (n: number) => Math.round(n * (scale ?? 1))
  const scope = messageScope(message, t.locale)
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.box,
        { paddingHorizontal: z(scale ? 32 : 20), paddingVertical: z(12), gap: z(4) },
      ]}
    >
      <Text style={[styles.kicker, { fontSize: z(scale ? 16 : 12) }]}>
        {[messageTitle(message.kind, t.locale), scope, hourMinute(t, message.createdAt)]
          .filter(Boolean)
          .join(' · ')
          .toUpperCase()}
      </Text>
      <Text
        style={
          scale
            ? [styles.display, { fontSize: z(32), lineHeight: z(38) }]
            : [styles.text, styles.color]
        }
        numberOfLines={scale ? 3 : undefined}
      >
        {messageText(message, t.locale)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.alerte },
  color: { color: colors.blanc },
  kicker: { fontFamily: fonts.monoBold, color: colors.blanc },
  text: { fontFamily: fonts.monoMedium, fontSize: 15, lineHeight: 22 },
  display: { fontFamily: fonts.display, color: colors.blanc },
})

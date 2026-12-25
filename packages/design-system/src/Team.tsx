import { useState } from 'react'
import { Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { Button } from './Button'
import { Check, Icon, Plus } from './Icon'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/**
 * Pastille de rôle PJ-Rôle : cadrée quand le rôle est absent, à l'encre quand il est donné.
 * Avec onPress, elle bascule le rôle (case à cocher) ; sans, c'est une simple étiquette.
 */
export function RoleChip({
  label,
  on,
  onPress,
  disabled,
}: {
  label: string
  on: boolean
  onPress?: () => void
  disabled?: boolean
}) {
  const c = useTheme()
  const ink = on ? c.papier : c.encre
  const box = [styles.chip, { borderColor: c.encre }, on && { backgroundColor: c.encre }]
  if (!onPress)
    return (
      <View style={box}>
        <Text style={[styles.chipText, { color: ink }]}>{label}</Text>
      </View>
    )
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={`Rôle ${label}`}
      hitSlop={8}
      onPress={onPress}
      disabled={disabled}
      style={(state) => {
        const { hovered } = state as typeof state & { hovered?: boolean }
        return [...box, hovered && !on && { backgroundColor: c.blanc }, disabled && styles.off]
      }}
    >
      <Icon icon={on ? Check : Plus} size={14} color={ink} strokeWidth={2.5} />
      <Text style={[styles.chipText, { color: ink }]}>{label}</Text>
    </Pressable>
  )
}

export type MemberRole = {
  value: string
  label: string
  on: boolean
  /** Rôle que l'utilisateur connecté peut donner ou retirer à ce membre. */
  editable?: boolean
}

/**
 * Ligne d'équipe PJ-Ligne-Membre : nom, e-mail, pastilles de rôle et action à droite
 * (retirer, quitter, révoquer). L'action se confirme en deux temps sur la ligne même.
 */
export function MemberRow({
  name,
  detail,
  roles,
  onToggleRole,
  you,
  badge,
  action,
  onAction,
  confirm,
  busy,
  style,
}: {
  name: string
  detail?: string
  roles: readonly MemberRole[]
  onToggleRole?: (value: string) => void
  /** Ligne de l'utilisateur connecté. */
  you?: boolean
  /** Étiquette en plus des rôles (« Invitation envoyée »). */
  badge?: string
  /** Libellé de l'action (« Retirer », « Quitter le club », « Révoquer ») ; absent = pas d'action. */
  action?: string
  onAction?: () => void
  /** Question de confirmation ; absente = l'action part au premier appui. */
  confirm?: string
  busy?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const texts = useUiTexts()
  const c = useTheme()
  const [asking, setAsking] = useState(false)
  return (
    <View style={[styles.row, { borderColor: c.encre }, style]}>
      <View style={styles.head}>
        <View style={styles.who}>
          <Text style={[styles.name, { color: c.encre }]} numberOfLines={1}>
            {name}
            {you ? <Text style={[styles.you, { color: c.piste }]}> · {texts.you}</Text> : null}
          </Text>
          {detail ? (
            <Text style={[styles.detail, { color: c.grisTexte }]} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {action && onAction ? (
          asking ? (
            <View style={styles.confirm}>
              <Text style={[styles.detail, { color: c.encre }]}>{confirm}</Text>
              <Button label="Annuler" variant="discret" onPress={() => setAsking(false)} />
              <Button
                label={action}
                variant="noir"
                disabled={busy}
                onPress={() => {
                  setAsking(false)
                  onAction()
                }}
              />
            </View>
          ) : (
            <Button
              label={action}
              variant="discret"
              disabled={busy}
              onPress={() => (confirm ? setAsking(true) : onAction())}
            />
          )
        ) : null}
      </View>
      <View style={styles.chips}>
        {roles.map((r) => (
          <RoleChip
            key={r.value}
            label={r.label}
            on={r.on}
            disabled={busy}
            onPress={r.editable && onToggleRole ? () => onToggleRole(r.value) : undefined}
          />
        ))}
        {badge ? (
          <View style={[styles.chip, { borderColor: c.alerte }]}>
            <Text style={[styles.chipText, { color: c.alerte }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { gap: 10, paddingVertical: 14, borderBottomWidth: rules.ligne },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: fonts.display, fontSize: 22, textTransform: 'uppercase' },
  you: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  detail: { fontFamily: fonts.mono, fontSize: 13 },
  confirm: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, flexWrap: 'wrap' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
  },
  chipText: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  off: { opacity: 0.4 },
})

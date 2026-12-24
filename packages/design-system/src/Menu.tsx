import { type ComponentRef, type ReactNode, useRef, useState } from 'react'
import {
  Modal,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native'
import { Check, ChevronDown, Icon } from './Icon'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

export type MenuItem = {
  label: string
  /** Conséquence en une ligne, sous le libellé. */
  detail?: string
  /** Action destructrice : en orange. */
  danger?: boolean
  /** Choix en cours (langue…) : coche à droite. */
  selected?: boolean
  onPress: () => void
}

/**
 * Menu d'actions PJ-Menu : bouton « Actions » à chevron qui ouvre une liste sous lui, ombre pleine.
 * Range les actions rares ou irréversibles hors de la vue ; chacune ouvre ensuite sa confirmation.
 */
export function Menu({
  label = 'Actions',
  items,
  width = 300,
  trigger,
  triggerLabel,
  triggerStyle,
}: {
  label?: string
  items: readonly MenuItem[]
  width?: number
  /** Bouton d'ouverture dessiné par l'appelant (barre noire, avatar), à la place du bouton « Actions ». */
  trigger?: (state: { open: boolean; hovered: boolean }) => ReactNode
  /** Nom lu par les lecteurs d'écran pour un `trigger` sans texte. */
  triggerLabel?: string
  triggerStyle?: StyleProp<ViewStyle>
}) {
  const texts = useUiTexts()
  const c = useTheme()
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  const screen = useWindowDimensions()
  const open = () =>
    anchor.current?.measureInWindow((x: number, y: number, w: number, h: number) =>
      setAt({ top: y + h + 6, right: Math.max(8, screen.width - x - w) }),
    )
  const close = () => setAt(null)
  return (
    <>
      <Pressable
        ref={anchor}
        accessibilityRole="button"
        accessibilityLabel={triggerLabel ?? `Plus d'actions`}
        accessibilityState={{ expanded: !!at }}
        onPress={open}
        disabled={!items.length}
        style={(state) => {
          const { hovered } = state as typeof state & { hovered?: boolean }
          if (trigger) return [triggerStyle, hoveredStyle(hovered || !!at)]
          return [
            styles.button,
            { borderColor: c.encre, backgroundColor: hovered || at ? c.papier : c.blanc },
            !items.length && { opacity: 0.4 },
          ]
        }}
      >
        {(state) => {
          const { hovered } = state as typeof state & { hovered?: boolean }
          return trigger ? (
            trigger({ open: !!at, hovered: !!hovered })
          ) : (
            <>
              <Text style={[styles.buttonText, { color: c.encre }]}>{label}</Text>
              <Icon icon={ChevronDown} size={15} />
            </>
          )
        }}
      </Pressable>
      <Modal visible={!!at} transparent animationType="none" onRequestClose={close}>
        <Pressable accessibilityLabel={texts.closeMenu} style={styles.fill} onPress={close} />
        {at ? (
          <View
            accessibilityRole="menu"
            style={[
              styles.list,
              {
                top: at.top,
                right: at.right,
                width,
                backgroundColor: c.blanc,
                borderColor: c.encre,
                shadowColor: c.encre,
              },
            ]}
          >
            {items.map((item, i) => (
              <Pressable
                key={item.label}
                accessibilityRole="menuitem"
                accessibilityState={
                  item.selected === undefined ? undefined : { checked: item.selected }
                }
                onPress={() => {
                  close()
                  item.onPress()
                }}
                style={(state) => [
                  styles.item,
                  i > 0 && { borderTopWidth: rules.ligne, borderColor: '#DDDDDD' },
                  (state as typeof state & { hovered?: boolean }).hovered && {
                    backgroundColor: c.papier,
                  },
                ]}
              >
                <View style={styles.itemRow}>
                  <Text style={[styles.itemText, { color: item.danger ? c.alerte : c.encre }]}>
                    {item.label}
                  </Text>
                  {item.selected ? <Icon icon={Check} size={15} strokeWidth={3} /> : null}
                </View>
                {item.detail ? (
                  <Text style={[styles.detail, { color: c.grisTexte }]}>{item.detail}</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </Modal>
    </>
  )
}

/** Survol ou menu ouvert d'un `trigger` sur fond sombre : léger éclaircissement. */
const hoveredStyle = (on: boolean) => (on ? { opacity: 0.85 } : null)

const styles = StyleSheet.create({
  button: {
    height: 34,
    paddingHorizontal: 12,
    borderWidth: rules.ligne,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buttonText: { fontFamily: fonts.monoBold, fontSize: 13 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  list: {
    position: 'absolute',
    borderWidth: 2,
    shadowOffset: { width: 8, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  item: { paddingVertical: 12, paddingHorizontal: 14, gap: 3 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemText: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 19 },
  detail: { fontFamily: fonts.monoMedium, fontSize: 11, lineHeight: 16 },
})

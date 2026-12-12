import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { TextLink } from './Button'
import { Check, Icon, X } from './Icon'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/** Données en colonnes, libellé gris au-dessus (LICENCE 6100003 · E-MAIL … · MOBILE …). */
export function Facts({ items }: { items: readonly { label: string; value: string }[] }) {
  const c = useTheme()
  return (
    <View style={styles.facts}>
      {items.map((f) => (
        <View key={f.label} style={styles.fact}>
          <Text style={[styles.factLabel, { color: c.grisTexte }]}>{f.label.toUpperCase()}</Text>
          <Text style={[styles.factValue, { color: c.encre }]} numberOfLines={1}>
            {f.value || '—'}
          </Text>
        </View>
      ))}
    </View>
  )
}

/**
 * Carte joueur PJ-Carte-Joueur : rang dans la paire, nom en Anton, classement à droite, lien d'action,
 * données (licence, contact) et réglages en pied. `active` : carte en cours de saisie, cadre bleu.
 */
export function PersonCard({
  kicker,
  name,
  aside,
  action,
  onAction,
  facts,
  detail,
  check,
  active,
  children,
}: {
  kicker: string
  name?: string
  /** À droite du nom (« H · 1 840 pts »). */
  aside?: string
  action?: string
  onAction?: () => void
  facts?: readonly { label: string; value: string }[]
  /** Ligne de données compacte, à la place des colonnes. */
  detail?: string
  /** Contrôle réussi, en bleu, précédé d'une coche (« Licence valide »). */
  check?: string
  active?: boolean
  children?: ReactNode
}) {
  const c = useTheme()
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.blanc, borderColor: active ? c.piste : c.encre },
        active && styles.cardActive,
      ]}
    >
      <View style={styles.line}>
        <Text style={[styles.kicker, { color: active ? c.piste : c.grisTexte }]}>{kicker}</Text>
        {action && onAction && !name ? <TextLink label={action} onPress={onAction} /> : null}
      </View>
      {name ? (
        <View style={styles.line}>
          <Text style={[styles.name, { color: c.encre }]} numberOfLines={1}>
            {name}
          </Text>
          {action && onAction ? (
            <TextLink label={action} onPress={onAction} />
          ) : aside ? (
            <Text style={[styles.aside, { color: c.encre }]}>{aside}</Text>
          ) : null}
        </View>
      ) : null}
      {name && action && aside ? (
        <Text style={[styles.aside, { color: c.encre }]}>{aside}</Text>
      ) : null}
      {facts ? <Facts items={facts} /> : null}
      {detail ? <Text style={[styles.detail, { color: c.grisTexte }]}>{detail}</Text> : null}
      {check ? (
        <View style={styles.checkRow}>
          <Icon icon={Check} size={14} color={c.piste} strokeWidth={2.75} />
          <Text style={[styles.check, { color: c.piste }]}>{check}</Text>
        </View>
      ) : null}
      {children}
    </View>
  )
}

/** Pied de carte séparé d'un filet : un réglage et son choix (« Nom affiché en public · Affiché / Masqué »). */
export function CardSetting({ label, children }: { label: string; children: ReactNode }) {
  const c = useTheme()
  return (
    <View style={[styles.setting, { borderColor: c.encre }]}>
      <Text style={[styles.settingLabel, { color: c.encre }]}>{label}</Text>
      {children}
    </View>
  )
}

export type PickItem = { key: string; title: string; detail?: string }

/**
 * Résultats d'une recherche à choisir d'un geste (carnet du club) : liste cadrée,
 * une ligne par résultat, et une dernière ligne pour sortir de la liste (« + Saisir à la main »).
 */
export function PickList({
  items,
  onPick,
  extra,
  empty,
}: {
  items: readonly PickItem[]
  onPick: (key: string) => void
  extra?: { label: string; onPress: () => void }
  /** Message quand la recherche ne trouve rien. */
  empty?: string
}) {
  const c = useTheme()
  if (!items.length && !extra && !empty) return null
  const row = (hovered?: boolean) => [
    styles.pick,
    { borderColor: '#DDDDDD' },
    hovered && { backgroundColor: c.papier },
  ]
  return (
    <View style={[styles.picks, { borderColor: c.encre, backgroundColor: c.blanc }]}>
      {items.map((it) => (
        <Pressable
          key={it.key}
          accessibilityRole="button"
          onPress={() => onPick(it.key)}
          style={(s) => row((s as typeof s & { hovered?: boolean }).hovered)}
        >
          <Text style={[styles.pickTitle, { color: c.encre }]} numberOfLines={1}>
            {it.title}
          </Text>
          {it.detail ? (
            <Text style={[styles.pickDetail, { color: c.grisTexte }]}>{it.detail}</Text>
          ) : null}
        </Pressable>
      ))}
      {!items.length && empty ? (
        <Text style={[styles.pickDetail, styles.pickEmpty, { color: c.grisTexte }]}>{empty}</Text>
      ) : null}
      {extra ? (
        <Pressable
          accessibilityRole="button"
          onPress={extra.onPress}
          style={(s) => row((s as typeof s & { hovered?: boolean }).hovered)}
        >
          <Text style={[styles.pickExtra, { color: c.piste }]}>{extra.label}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

/** Pastille cadrée en mono (« 18h-20h » et une croix) ; avec onRemove, un appui la retire. */
export function Chip({
  label,
  onRemove,
  muted,
}: {
  label: string
  onRemove?: () => void
  /** Valeur par défaut, en gris (« Indisponible »). */
  muted?: boolean
}) {
  const c = useTheme()
  const box = [styles.chip, { borderColor: muted ? c.grisClair : c.encre }]
  const text = (
    <Text style={[styles.chipText, { color: muted ? c.grisTexte : c.encre }]}>{label}</Text>
  )
  const remove = onRemove ? (
    <Icon icon={X} size={13} color={muted ? c.grisTexte : c.encre} strokeWidth={2.5} />
  ) : null
  if (!onRemove) return <View style={box}>{text}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Retirer ${label}`}
      onPress={onRemove}
      hitSlop={6}
      style={(s) => [
        ...box,
        (s as typeof s & { hovered?: boolean }).hovered && { backgroundColor: c.papier },
      ]}
    >
      {text}
      {remove}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: rules.ligne, padding: 14, gap: 10 },
  cardActive: { borderWidth: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.5 },
  name: {
    flexShrink: 1,
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 28,
    textTransform: 'uppercase',
  },
  aside: { fontFamily: fonts.monoBold, fontSize: 12 },
  detail: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17 },
  check: { fontFamily: fonts.monoBold, fontSize: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fact: { flex: 1, minWidth: 120, gap: 3 },
  factLabel: { fontFamily: fonts.monoBold, fontSize: 11 },
  factValue: { fontFamily: fonts.monoBold, fontSize: 13 },
  setting: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: rules.ligne,
  },
  settingLabel: { fontFamily: fonts.monoBold, fontSize: 12 },
  picks: { borderWidth: rules.ligne },
  pick: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: rules.ligne,
  },
  pickTitle: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 13 },
  pickDetail: { fontFamily: fonts.monoMedium, fontSize: 12 },
  pickEmpty: { padding: 12 },
  pickExtra: { fontFamily: fonts.monoBold, fontSize: 13, textDecorationLine: 'underline' },
  chip: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderWidth: rules.ligne,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { fontFamily: fonts.monoBold, fontSize: 12 },
})

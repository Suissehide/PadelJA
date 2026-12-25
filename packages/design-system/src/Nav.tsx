import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Check, Icon, X } from './Icon'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

type Hover = { hovered?: boolean }

/** Navigation mobile PJ-Nav-Mobile : barre du bas, filet 4 px, onglet actif à l'encre. */
export function BottomNav({
  items,
  active,
  onSelect,
}: {
  items: readonly string[]
  active: string
  onSelect: (label: string) => void
}) {
  const c = useTheme()
  return (
    <View
      style={[styles.nav, { borderColor: c.encre, backgroundColor: c.papier }]}
      accessibilityRole="tablist"
    >
      {items.map((label, i) => {
        const on = label === active
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(label)}
            style={(state) => [
              styles.navItem,
              i > 0 && { borderLeftWidth: rules.ligne, borderColor: c.encre },
              (state as Hover).hovered && !on && { backgroundColor: c.blanc },
              on && { backgroundColor: c.encre },
            ]}
          >
            <Text style={[styles.navText, { color: on ? c.blanc : c.encre }]}>
              {label.toUpperCase()}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Étapes PJ-Etapes : 01 02 03…, l'étape en cours à l'encre. */
export function Steps({
  items,
  active,
  onSelect,
}: {
  items: readonly string[]
  /** Index de l'étape en cours, à partir de 0. */
  active: number
  onSelect?: (index: number) => void
}) {
  const c = useTheme()
  return (
    <View style={[styles.steps, { borderColor: c.encre }]}>
      {items.map((label, i) => {
        const on = i === active
        return (
          <Pressable
            key={label}
            disabled={!onSelect}
            onPress={() => onSelect?.(i)}
            accessibilityState={{ selected: on }}
            style={[styles.step, on && { backgroundColor: c.encre }]}
          >
            <Text
              style={[styles.stepText, { color: on ? c.blanc : c.grisTexte }]}
              numberOfLines={1}
            >
              {String(i + 1).padStart(2, '0')} {label.toUpperCase()}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * Bandeau PJ-Bandeau : message plein largeur (alerte orange, info bleue, encre), action à droite.
 * `onClose` ajoute une croix qui le ferme (bandeau d'installation de l'app).
 */
export function Banner({
  text,
  action,
  tone = 'info',
  onPress,
  onClose,
}: {
  text: string
  action?: string
  tone?: 'alerte' | 'info' | 'encre'
  onPress?: () => void
  onClose?: () => void
}) {
  const c = useTheme()
  const texts = useUiTexts()
  const bg = { alerte: c.alerte, info: c.piste, encre: '#111111' }[tone]
  return (
    <View style={[styles.bannerRow, { backgroundColor: bg }]}>
      <Pressable disabled={!onPress} onPress={onPress} style={[styles.banner, styles.grow]}>
        <Text style={[styles.bannerText, styles.grow]}>{text}</Text>
        {action ? <Text style={styles.bannerText}>{action}</Text> : null}
      </Pressable>
      {onClose ? (
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={texts.close}
          hitSlop={8}
          style={styles.bannerClose}
        >
          <Icon icon={X} size={16} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  )
}

/** Liste de choix PJ-Choix : titre en Anton et explication, le choix retenu à l'encre. */
export function ChoiceList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; title: string; detail?: string }[]
  value: T | null
  onChange: (value: T) => void
}) {
  const c = useTheme()
  return (
    <View style={[styles.choices, { borderColor: c.encre }]} accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={(state) => [
              styles.choice,
              i > 0 && !on && { borderTopWidth: rules.ligne, borderColor: c.encre },
              (state as Hover).hovered && !on && { backgroundColor: c.blanc },
              on && { backgroundColor: c.encre },
            ]}
          >
            <Text style={[styles.choiceTitle, { color: on ? c.blanc : c.encre }]}>{o.title}</Text>
            {o.detail ? (
              <Text style={[styles.choiceDetail, { color: on ? c.blanc : c.encre }]}>
                {o.detail}
              </Text>
            ) : null}
          </Pressable>
        )
      })}
    </View>
  )
}

/** Chiffres clés PJ-Chiffres : cases cadrées, libellé au-dessus, valeur en Anton. */
export function KeyFigures({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  const c = useTheme()
  return (
    <View style={[styles.figures, { borderColor: c.encre }]}>
      {items.map((f, i) => (
        <View
          key={f.label}
          style={[styles.figure, i > 0 && { borderLeftWidth: rules.ligne, borderColor: c.encre }]}
        >
          <Text style={[styles.figureLabel, { color: c.grisTexte }]}>{f.label.toUpperCase()}</Text>
          <Text style={[styles.figureValue, { color: c.encre }]}>{f.value}</Text>
        </View>
      ))}
    </View>
  )
}

/**
 * Onglets de section PJ-Onglets-Section (Joueurs · Disponibilités · Notes) : Anton en capitales,
 * l'onglet ouvert sur fond papier avec un trait de 3 px dessous.
 */
export function Tabs<K extends string>({
  items,
  active,
  onSelect,
}: {
  items: readonly { key: K; label: string }[]
  active: K
  onSelect: (key: K) => void
}) {
  const c = useTheme()
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.tabs, { backgroundColor: c.blanc, borderColor: c.encre }]}
    >
      {items.map((t) => {
        const on = t.key === active
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(t.key)}
            style={(state) => [
              styles.tab,
              ((state as Hover).hovered || on) && { backgroundColor: c.papier },
              on && { borderBottomColor: c.encre },
            ]}
          >
            <Text style={[styles.tabText, { color: c.encre }]}>{t.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 4, paddingHorizontal: 24, borderBottomWidth: rules.ligne },
  tab: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabText: { fontFamily: fonts.display, fontSize: 17, textTransform: 'uppercase' },
  timeline: { flexDirection: 'row' },
  tlStep: { flex: 1, minWidth: 0, gap: 10 },
  tlTrack: { flexDirection: 'row', alignItems: 'center' },
  tlBox: { width: 40, height: 40, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tlMark: { fontFamily: fonts.display, fontSize: 20 },
  tlLine: { flex: 1, height: 4 },
  tlLabel: { fontFamily: fonts.display, fontSize: 20, lineHeight: 22, textTransform: 'uppercase' },
  tlDetail: { fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 17 },
  nav: { flexDirection: 'row', borderTopWidth: rules.section },
  navItem: { flex: 1, paddingTop: 18, paddingBottom: 24, alignItems: 'center' },
  navText: { fontFamily: fonts.monoBold, fontSize: 12 },
  steps: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    borderWidth: rules.ligne,
  },
  step: { paddingVertical: 14, paddingHorizontal: 18 },
  stepText: { fontFamily: fonts.monoBold, fontSize: 13 },
  bannerRow: { flexDirection: 'row', alignItems: 'center' },
  banner: { flexDirection: 'row', gap: 12, paddingVertical: 10, paddingHorizontal: 20 },
  bannerClose: { paddingVertical: 10, paddingLeft: 4, paddingRight: 16 },
  bannerText: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  choices: { borderWidth: rules.ligne },
  choice: { paddingVertical: 14, paddingHorizontal: 20, gap: 4 },
  choiceTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  choiceDetail: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17 },
  figures: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    borderWidth: rules.ligne,
  },
  figure: { paddingVertical: 12, paddingHorizontal: 18, gap: 6 },
  figureLabel: { fontFamily: fonts.monoBold, fontSize: 11 },
  figureValue: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44 },
})

/**
 * Frise d'avancement (vue d'ensemble du tournoi) : une case par étape, coche si faite,
 * point bleu pour l'étape en cours, numéro sinon ; le trait reste noir tant que c'est fait.
 */
export function Timeline({
  items,
}: {
  items: readonly { label: string; detail: string; state: 'done' | 'current' | 'todo' }[]
}) {
  const c = useTheme()
  return (
    <View style={styles.timeline}>
      {items.map((s, i) => {
        const done = s.state === 'done'
        const current = s.state === 'current'
        const bg = done ? c.encre : current ? c.piste : c.blanc
        return (
          <View key={s.label} style={styles.tlStep}>
            <View style={styles.tlTrack}>
              <View
                style={[
                  styles.tlBox,
                  { backgroundColor: bg, borderColor: current ? c.piste : c.encre },
                ]}
              >
                {done ? (
                  <Icon icon={Check} size={14} color={c.blanc} strokeWidth={3} />
                ) : (
                  <Text style={[styles.tlMark, { color: current ? c.blanc : c.encre }]}>
                    {current ? '●' : i + 1}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.tlLine,
                  { backgroundColor: done && i < items.length - 1 ? c.encre : '#BBBBBB' },
                ]}
              />
            </View>
            <Text style={[styles.tlLabel, { color: c.encre }]}>{s.label}</Text>
            <Text style={[styles.tlDetail, { color: current ? c.piste : '#333333' }]}>
              {s.detail}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

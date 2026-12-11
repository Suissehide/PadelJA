import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

type Hover = { hovered?: boolean }

/**
 * Bandeau du tournoi côté joueur (maquettes « Web · Joueur ») : logo du club, surtitre, nom du
 * tournoi, avancement en direct, action (partager) et onglets des sections.
 */
export function TournamentHero<K extends string>({
  logo,
  kicker,
  title,
  live,
  action,
  tabs,
  color,
}: {
  logo?: ReactNode
  kicker: string
  title: string
  /** « EN DIRECT · 18/42 » : pastille verte. */
  live?: string | null
  action?: ReactNode
  tabs?: { items: { key: K; label: string }[]; active: K; onSelect: (key: K) => void }
  color?: string | null
}) {
  const c = useTheme()
  return (
    <View style={[styles.hero, { backgroundColor: color ?? c.piste }]}>
      <View style={styles.heroRow}>
        {logo}
        <View style={styles.heroText}>
          <Text style={[styles.kicker, { color: c.blanc }]}>{kicker.toUpperCase()}</Text>
          <Text style={[styles.title, { color: c.blanc }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {live ? (
          <View style={[styles.live, { borderColor: c.blanc }]}>
            <View style={styles.dot} />
            <Text style={[styles.liveText, { color: c.blanc }]}>{live.toUpperCase()}</Text>
          </View>
        ) : null}
        {action ? <View style={{ backgroundColor: c.blanc }}>{action}</View> : null}
      </View>
      {tabs ? (
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.items.map((t) => {
            const on = t.key === tabs.active
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => tabs.onSelect(t.key)}
                style={(state) => [
                  styles.tab,
                  on && { backgroundColor: c.papier },
                  !on && (state as Hover).hovered && styles.tabHover,
                ]}
              >
                <Text style={[styles.tabText, { color: on ? c.encre : c.blanc }]}>{t.label}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </View>
  )
}

/** Carte bleue du prochain match de ma paire : heure en très grand, piste à droite, adversaires. */
export function NextMatchCard({
  kicker,
  time,
  court,
  opponent,
  note,
  compact,
}: {
  kicker: string
  time: string
  court?: string | null
  opponent: string
  note?: string | null
  /** Version colonne latérale (heure plus petite). */
  compact?: boolean
}) {
  const c = useTheme()
  const white = { color: c.blanc }
  return (
    <View style={[styles.next, compact && styles.nextCompact, { backgroundColor: c.piste }]}>
      <Text style={[styles.kicker, white]}>{kicker.toUpperCase()}</Text>
      <View style={styles.nextRow}>
        <View style={styles.nextText}>
          <Text style={[styles.nextTime, compact && styles.nextTimeCompact, white]}>{time}</Text>
          <Text style={[styles.nextOpp, compact && styles.nextOppCompact, white]}>{opponent}</Text>
          {note ? <Text style={[styles.note, white]}>{note}</Text> : null}
        </View>
        {court ? (
          <Text style={[styles.nextCourt, compact && styles.nextCourtCompact, white]}>{court}</Text>
        ) : null}
      </View>
    </View>
  )
}

/**
 * Ligne de résultat : marque à gauche (V, D, rang), titre en Anton, précision grise, valeur à droite
 * (score, points gagnés).
 */
export function ResultRow({
  mark,
  win,
  title,
  meta,
  value,
  points,
}: {
  mark?: string
  /** Marque en bleu (victoire, podium). */
  win?: boolean
  title: string
  meta?: string
  value?: string
  /** Valeur en grand bleu (« +100 »). */
  points?: boolean
}) {
  const c = useTheme()
  return (
    <View style={[styles.result, { borderColor: c.encre }]}>
      {mark ? (
        <Text style={[styles.mark, { color: win ? c.pisteHover : c.grisTexte }]}>{mark}</Text>
      ) : null}
      <View style={styles.resultText}>
        <Text style={[styles.resultTitle, { color: c.encre }]} numberOfLines={1}>
          {title}
        </Text>
        {meta ? <Text style={[styles.resultMeta, { color: c.grisTexte }]}>{meta}</Text> : null}
      </View>
      {value ? (
        <Text
          style={[
            points ? styles.points : styles.value,
            { color: points ? c.pisteHover : c.encre },
          ]}
        >
          {value}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 32, paddingTop: 20, gap: 18 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  heroText: { flex: 1, minWidth: 0, gap: 4 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
  title: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, textTransform: 'uppercase' },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: rules.ligne,
    paddingHorizontal: 12,
    height: 32,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#2ECC71' },
  liveText: { fontFamily: fonts.monoBold, fontSize: 13 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap' },
  tab: { paddingHorizontal: 18, paddingVertical: 12 },
  tabHover: { backgroundColor: 'rgba(255,255,255,0.12)' },
  tabText: { fontFamily: fonts.display, fontSize: 20, textTransform: 'uppercase' },
  next: { padding: 22, gap: 4 },
  nextCompact: { padding: 16 },
  nextRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 16 },
  nextText: { flex: 1, minWidth: 0, gap: 4 },
  nextTime: { fontFamily: fonts.display, fontSize: 96, lineHeight: 100 },
  nextTimeCompact: { fontSize: 64, lineHeight: 68 },
  nextOpp: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, textTransform: 'uppercase' },
  nextOppCompact: { fontSize: 20, lineHeight: 24 },
  nextCourt: { fontFamily: fonts.display, fontSize: 120, lineHeight: 124 },
  nextCourtCompact: { fontSize: 48, lineHeight: 52 },
  note: { fontFamily: fonts.monoBold, fontSize: 13 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderBottomWidth: rules.ligne,
    paddingVertical: 14,
  },
  mark: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, minWidth: 36 },
  resultText: { flex: 1, minWidth: 0, gap: 2 },
  resultTitle: { fontFamily: fonts.display, fontSize: 22, textTransform: 'uppercase' },
  resultMeta: { fontFamily: fonts.mono, fontSize: 13 },
  value: { fontFamily: fonts.monoBold, fontSize: 14 },
  points: { fontFamily: fonts.display, fontSize: 28 },
})

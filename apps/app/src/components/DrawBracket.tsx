import { BracketMatch, colors, fonts, rules } from '@padelja/design-system'
import { type DrawMatch, drawTrees } from '@padelja/shared'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { hourMinute, type T, useT } from '@/lib/i18n'

/** Ligne d'info d'un match de tableau (« Match 3 · à jouer », « ● En jeu »). */
function info(t: T, m: DrawMatch) {
  const slot =
    m.scheduledAt && (m.status === 'PENDING' || m.status === 'READY' || m.status === 'CALLED')
      ? hourMinute(t, m.scheduledAt)
      : null
  return [
    m.status === 'IN_PROGRESS'
      ? `● ${t('pair.playing')}`
      : (slot ?? t('public.matchN', { n: m.order + 1 })),
    slot || m.status === 'IN_PROGRESS' ? m.court && t.label(m.court) : null,
    m.status === 'WALKOVER'
      ? t.label(m.walkover) || 'W.O.'
      : m.status === 'READY' && !slot
        ? t('public.toPlay')
        : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Tableau d'une épreuve en arbres (PJ-Match-Tableau) : le principal, puis les séries de classement, un
 * tour par colonne et un trait de chaque match vers le suivant. Espace JA et page publique ; `onPress`
 * et `below` servent à la saisie du score côté JA.
 */
export function DrawBracket({
  matches,
  onPress,
  below,
}: {
  matches: DrawMatch[]
  onPress?: (m: DrawMatch) => void
  below?: (m: DrawMatch) => ReactNode
}) {
  const t = useT()

  const match = (m: DrawMatch) => {
    const playable = !!m.teamAId && !!m.teamBId
    const empty = m.status === 'NOT_PLAYED' ? t('public.bye') : t('pair.tbd')
    return (
      <>
        <BracketMatch
          info={info(t, m)}
          a={{ team: m.teamA ?? empty, score: m.score?.map((x) => x.a).join(' ') }}
          b={{ team: m.teamB ?? empty, score: m.score?.map((x) => x.b).join(' ') }}
          winner={m.winnerId ? (m.winnerId === m.teamAId ? 'a' : 'b') : null}
          onPress={playable && onPress ? () => onPress(m) : undefined}
        />
        {below?.(m)}
      </>
    )
  }

  /** Match `k` du tour `r`, précédé des deux matchs qui l'alimentent : il se centre entre eux. */
  const node = (tree: DrawMatch[][], r: number, k: number): ReactNode => {
    const m = tree[r]?.[k]
    if (!m) return null
    return (
      <View key={m.id} style={styles.node}>
        {r > 0 ? (
          <View>
            {[2 * k, 2 * k + 1].map((i) => (
              <View key={i}>
                {node(tree, r - 1, i)}
                <View style={[styles.link, styles.join, i % 2 ? styles.up : styles.down]} />
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.cell}>
          {r > 0 ? <View style={[styles.link, styles.stub, { left: 0 }]} /> : null}
          {r < tree.length - 1 ? <View style={[styles.link, styles.stub, { right: 0 }]} /> : null}
          {match(m)}
        </View>
      </View>
    )
  }

  return (
    <View style={styles.trees}>
      {drawTrees(matches).map((tree) => {
        const last = tree.length - 1
        return (
          <ScrollView
            key={tree[0]?.[0]?.section}
            horizontal
            style={[styles.tree, { width: tree.length * COLUMN }]}
          >
            <View>
              <View style={styles.titles}>
                {tree.map((list) => (
                  <Text key={list[0]?.id} style={styles.title}>
                    {t.label(list[0]?.label ?? '')}
                  </Text>
                ))}
              </View>
              <View style={styles.body}>{tree[last]?.map((_, k) => node(tree, last, k))}</View>
            </View>
          </ScrollView>
        )
      })}
    </View>
  )
}

const COLUMN = 380
const GUTTER = 28

const styles = StyleSheet.create({
  trees: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GUTTER },
  tree: { flexGrow: 0, flexShrink: 0, maxWidth: '100%' },
  titles: { flexDirection: 'row', borderBottomWidth: rules.ligne, borderColor: colors.encre },
  title: {
    width: COLUMN,
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingHorizontal: GUTTER,
    paddingVertical: 10,
  },
  body: { paddingVertical: 14 },
  node: { flexDirection: 'row', alignItems: 'center' },
  cell: { width: COLUMN, paddingHorizontal: GUTTER, paddingVertical: 14 },
  link: { position: 'absolute', backgroundColor: colors.encre },
  stub: { top: '50%', width: GUTTER, height: rules.ligne, marginTop: -rules.ligne / 2 },
  join: { right: -rules.ligne / 2, width: rules.ligne },
  down: { top: '50%', bottom: 0 },
  up: { top: 0, bottom: '50%' },
})

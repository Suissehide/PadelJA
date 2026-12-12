import { colors, fonts } from '@padelja/design-system'
import type { TrashItem } from '@padelja/shared'
import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { confirm } from '@/lib/confirm'

const short = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })

export const daysLeft = (t: TrashItem) =>
  Math.max(0, Math.ceil((new Date(t.purgeAt).getTime() - Date.now()) / 86_400_000))

/** « Supprimé le 20.11 par Claire Vidal · 9 paires remboursées » */
export function deletedLine(t: TrashItem) {
  const who = t.deletedBy ? ` par ${t.deletedBy}` : ''
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`
  const what =
    t.status === 'DRAFT'
      ? 'brouillon'
      : t.pairs
        ? `${plural(t.pairs, 'paire')} désistée${t.pairs > 1 ? 's' : ''}${t.refunded ? `, ${plural(t.refunded, 'paiement')} remboursé${t.refunded > 1 ? 's' : ''}` : ''}`
        : 'aucun inscrit'
  return { when: `Supprimé le ${short(t.deletedAt)}${who}`, what, until: short(t.purgeAt) }
}

/** Restaurer : même lien, même code ; on rouvre le tournoi. */
export async function restore(t: TrashItem, onError: (m: string) => void) {
  const { error } = await api.POST('/tournaments/{tournamentId}/restore', {
    params: { path: { tournamentId: t.id } },
  })
  if (error) return onError(errorMessage(error))
  router.replace({ pathname: '/vue/[id]', params: { id: t.id } })
}

export async function erase(t: TrashItem, onError: (m: string) => void, done: () => void) {
  const ok = await confirm(
    `Supprimer définitivement ${t.name} ?`,
    'Le tournoi, ses paires et son journal sont effacés. Impossible de revenir en arrière.',
  )
  if (!ok) return
  const { error } = await api.DELETE('/tournaments/{tournamentId}/erase', {
    params: { path: { tournamentId: t.id } },
  })
  if (error) return onError(errorMessage(error))
  done()
}

/** Bandeau orange du tournoi supprimé (corbeille, lecture seule) : explication et « Restaurer ». */
export function TrashBanner({
  kicker,
  title,
  text,
  onRestore,
  link,
}: {
  kicker?: string
  title?: string
  text: string
  onRestore?: () => void
  link?: { label: string; onPress: () => void }
}) {
  return (
    <View style={styles.banner}>
      <View style={styles.grow}>
        {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={styles.text}>{text}</Text>
      </View>
      {onRestore ? (
        <Pressable accessibilityRole="button" onPress={onRestore} style={styles.restore}>
          <Text style={styles.restoreText}>RESTAURER</Text>
        </Pressable>
      ) : null}
      {link ? (
        <Pressable accessibilityRole="link" onPress={link.onPress}>
          <Text style={styles.link}>{link.label}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.alerte,
    paddingVertical: 20,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
  },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 320, gap: 6 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  text: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20, color: colors.blanc },
  restore: {
    height: 52,
    paddingHorizontal: 22,
    justifyContent: 'center',
    backgroundColor: colors.blanc,
  },
  restoreText: { fontFamily: fonts.display, fontSize: 20, color: colors.alerte },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.blanc,
    textDecorationLine: 'underline',
  },
})

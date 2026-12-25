import { colors, fonts } from '@padelja/design-system'
import type { TrashItem } from '@padelja/shared'
import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { confirm } from '@/lib/confirm'
import { localeTag, tr } from '@/lib/i18n'

const short = (iso: string) =>
  new Date(iso).toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit' })

export const daysLeft = (t: TrashItem) =>
  Math.max(0, Math.ceil((new Date(t.purgeAt).getTime() - Date.now()) / 86_400_000))

/** « Supprimé le 20.11 par Claire Vidal · 9 paires remboursées » */
export function deletedLine(t: TrashItem) {
  const who = t.deletedBy ? tr('trash.par', { deletedBy: t.deletedBy }) : ''
  const what =
    t.status === 'DRAFT'
      ? tr('trash.brouillon')
      : t.pairs
        ? tr.n('trash.desistee', t.pairs, {
            paire: tr.n('ja.paires', t.pairs),
            text: t.refunded
              ? tr.n('trash.rembourse', t.refunded, { payments: tr.n('ja.paiements', t.refunded) })
              : '',
          })
        : tr('trash.aucunInscrit')
  return {
    when: tr('trash.supprime', { deletedAt: short(t.deletedAt), who }),
    what,
    until: short(t.purgeAt),
  }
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
    tr('trash.supprimerDefinitivement', { name: t.name }),
    tr('trash.tournoiSesPairesSon'),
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
          <Text style={styles.restoreText}>{tr('trash.restaurer')}</Text>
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

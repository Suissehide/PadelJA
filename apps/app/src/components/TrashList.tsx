import { colors, fonts, Meta, useToastError } from '@padelja/design-system'
import type { TrashItem } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { daysLeft, deletedLine, erase, restore, TrashBanner } from '@/components/Trash'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'

/** Tournois supprimés des clubs où l'on est admin ou JAP (les autres répondent 403, ignorés). */
export function useTrash() {
  const [items, setItems] = useState<TrashItem[] | null>(null)
  const load = useCallback(async () => {
    const clubs = await api.GET('/clubs')
    if (!clubs.data) return setItems([])
    const lists = await Promise.all(
      clubs.data.map((c) =>
        api.GET('/clubs/{clubId}/trash', { params: { path: { clubId: c.id } } }),
      ),
    )
    setItems(
      lists.flatMap((r) => r.data ?? []).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)),
    )
  }, [])
  useEffect(() => {
    load()
  }, [load])
  return { items, load }
}

/**
 * Onglet « Corbeille » de la page Tournois (maquette Web 03b) : tournois supprimés depuis moins de
 * 30 jours. Le lien d'un tournoi supprimé ouvert par le JA ou un admin arrive ici (`id`), avec le
 * bandeau « Restaurer ».
 */
export function TrashList({
  items,
  reload,
  openedId,
  desktop,
}: {
  items: TrashItem[] | null
  reload: () => void
  openedId?: string
  desktop: boolean
}) {
  const [, setError] = useToastError()
  const opened = items?.find((t) => t.id === openedId)
  const others = items?.filter((t) => t !== opened) ?? []
  const line = opened && deletedLine(opened)

  return (
    <View style={styles.box}>
      {opened && line ? (
        <TrashBanner
          kicker={tr('trashList.lienQueTuAs')}
          title={tr('trashList.eteSupprime', { name: opened.name })}
          text={tr('trashList.tuPeuxRestaurerJusqu', {
            when: line.when,
            name: line.what[0]?.toUpperCase(),
            date: line.what.slice(1),
            reason: opened.reason ? tr('trashList.motif', { reason: opened.reason }) : '',
            until: line.until,
          })}
          onRestore={() => restore(opened, setError)}
          link={{
            label: tr('trashList.voirJournal'),
            onPress: () => router.push({ pathname: '/supprime/[id]', params: { id: opened.id } }),
          }}
        />
      ) : null}
      {items ? null : <Meta>{tr('common.loading')}</Meta>}
      {items && !items.length ? <Meta>{tr('trashList.corbeilleEstVide')}</Meta> : null}
      {others.length ? (
        <View>
          <Text style={styles.h2}>
            {opened ? tr('trashList.aussiDansCorbeille') : tr('trashList.supprimesDepuisMoins30')}
          </Text>
          <View style={styles.list}>
            {others.map((t) => {
              const l = deletedLine(t)
              return (
                <View key={t.id} style={[styles.row, !desktop && styles.rowMobile]}>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() =>
                      router.push({ pathname: '/supprime/[id]', params: { id: t.id } })
                    }
                    style={styles.grow}
                  >
                    <Text style={styles.name}>{t.name}</Text>
                    <Text style={styles.meta}>
                      {l.when} · {l.what}
                    </Text>
                  </Pressable>
                  <Text style={styles.days}>
                    {tr('trashList.encoreJours', { days: daysLeft(t) })}
                  </Text>
                  <Pressable accessibilityRole="button" onPress={() => restore(t, setError)}>
                    <Text style={styles.action}>{tr('trashList.restaurer')}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => erase(t, setError, reload)}>
                    <Text style={[styles.action, styles.danger]}>
                      {tr('trashList.supprimerDefinitivement')}
                    </Text>
                  </Pressable>
                </View>
              )
            })}
          </View>
        </View>
      ) : null}
      <Text style={styles.note}>{tr('trashList.tournoiSupprimeDisparaitPages')}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 24 },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 4 },
  h2: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingBottom: 10,
  },
  list: { borderTopWidth: 1.5, borderColor: colors.encre },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  rowMobile: { flexDirection: 'column', alignItems: 'flex-start', gap: 8 },
  name: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 20, color: colors.grisTexte },
  days: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre, width: 200 },
  action: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  danger: { color: colors.alerte },
  note: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: colors.grisTexte,
    maxWidth: 760,
  },
})

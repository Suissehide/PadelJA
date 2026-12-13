import { colors, fonts, Meta, useToastError } from '@padelja/design-system'
import type { TrashItem } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { daysLeft, deletedLine, erase, restore, TrashBanner } from '@/components/Trash'
import { api } from '@/lib/api'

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
          kicker="LE LIEN QUE TU AS OUVERT"
          title={`${opened.name} a été supprimé`}
          text={`${line.when}. ${line.what[0]?.toUpperCase()}${line.what.slice(1)}.${opened.reason ? ` Motif : ${opened.reason}.` : ''} Tu peux le restaurer jusqu'au ${line.until}.`}
          onRestore={() => restore(opened, setError)}
          link={{
            label: 'Voir le journal',
            onPress: () => router.push({ pathname: '/supprime/[id]', params: { id: opened.id } }),
          }}
        />
      ) : null}
      {items ? null : <Meta>Chargement…</Meta>}
      {items && !items.length ? <Meta>La corbeille est vide.</Meta> : null}
      {others.length ? (
        <View>
          <Text style={styles.h2}>
            {opened ? 'Aussi dans la corbeille' : 'Supprimés depuis moins de 30 jours'}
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
                  <Text style={styles.days}>Encore {daysLeft(t)} jours</Text>
                  <Pressable accessibilityRole="button" onPress={() => restore(t, setError)}>
                    <Text style={styles.action}>Restaurer</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => erase(t, setError, reload)}>
                    <Text style={[styles.action, styles.danger]}>Supprimer définitivement</Text>
                  </Pressable>
                </View>
              )
            })}
          </View>
        </View>
      ) : null}
      <Text style={styles.note}>
        Un tournoi supprimé disparaît des pages publiques tout de suite. Les joueurs qui ouvrent son
        lien voient la page « tournoi annulé ». Après 30 jours, il est effacé pour de bon ; le
        classement déjà envoyé à MOJA y reste.
      </Text>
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

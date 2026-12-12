import { colors, fonts, Header, Kicker, Meta, Title, useToastError } from '@padelja/design-system'
import type { TrashItem } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { daysLeft, deletedLine, erase, restore, TrashBanner } from '@/components/Trash'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

/**
 * Corbeille du club (maquette Web 03) : tournois supprimés depuis moins de 30 jours. Le lien d'un
 * tournoi supprimé ouvert par le JA ou un admin arrive ici (`?id=`), avec le bandeau « Restaurer ».
 */
export default function TrashScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const desktop = useDesktop()
  const [items, setItems] = useState<TrashItem[] | null>(null)
  const [, setError] = useToastError()

  const load = useCallback(async () => {
    // Clubs où l'on est admin ou JAP : les autres répondent 403 et sont ignorés
    const clubs = await api.GET('/clubs')
    if (!clubs.data) return setError(errorMessage(clubs.error))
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

  const opened = items?.find((t) => t.id === id)
  const others = items?.filter((t) => t !== opened) ?? []
  const line = opened && deletedLine(opened)

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView>
        {desktop ? (
          <PageHeader kicker="Tournois · supprimés depuis moins de 30 jours" title="Corbeille" />
        ) : (
          <Header style={styles.mHead}>
            <Kicker>SUPPRIMÉS DEPUIS MOINS DE 30 JOURS</Kicker>
            <Title>CORBEILLE</Title>
          </Header>
        )}
        <View style={[styles.body, desktop && styles.bodyDesk]}>
          {opened && line ? (
            <TrashBanner
              kicker="LE LIEN QUE TU AS OUVERT"
              title={`${opened.name} a été supprimé`}
              text={`${line.when}. ${line.what[0]?.toUpperCase()}${line.what.slice(1)}.${opened.reason ? ` Motif : ${opened.reason}.` : ''} Tu peux le restaurer jusqu'au ${line.until}.`}
              onRestore={() => restore(opened, setError)}
              link={{
                label: 'Voir le journal',
                onPress: () =>
                  router.push({ pathname: '/supprime/[id]', params: { id: opened.id } }),
              }}
            />
          ) : null}
          {items && !items.length ? <Meta>La corbeille est vide.</Meta> : null}
          {others.length ? (
            <View>
              <Text style={styles.h2}>
                {opened ? 'Aussi dans la corbeille' : 'Tournois supprimés'}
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
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => erase(t, setError, load)}
                      >
                        <Text style={[styles.action, styles.danger]}>Supprimer définitivement</Text>
                      </Pressable>
                    </View>
                  )
                })}
              </View>
            </View>
          ) : null}
          <Text style={styles.note}>
            Un tournoi supprimé disparaît des pages publiques tout de suite. Les joueurs qui ouvrent
            son lien voient la page « tournoi annulé ». Après 30 jours, il est effacé pour de bon ;
            le classement déjà envoyé à MOJA y reste.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  mHead: { paddingHorizontal: 20, paddingTop: 16 },
  page: { flex: 1, backgroundColor: colors.papier },
  body: { padding: 20, gap: 24 },
  bodyDesk: { paddingHorizontal: 32, paddingTop: 24 },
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

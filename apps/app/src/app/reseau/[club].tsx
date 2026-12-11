import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import type { Organization } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`

/** Réseau de clubs (PJA-77) : club principal, sites rattachés, statistiques consolidées. */
export default function NetworkScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [org, setOrg] = useState<Organization | null>(null)
  const [network, setNetwork] = useState<{
    name: string
    mainClubId: string
    admin: boolean
  } | null>(null)
  const [name, setName] = useState('')
  const [siteName, setSiteName] = useState('')
  const [siteCity, setSiteCity] = useState('')
  const [existing, setExisting] = useState('')
  const [error, setError] = useState<string | null>(null)
  const path = { clubId: club }

  const load = useCallback(async () => {
    const n = await api.GET('/clubs/{clubId}/organization/network', {
      params: { path: { clubId: club } },
    })
    setNetwork(n.data ?? null)
    if (n.data?.mainClubId === club) {
      const o = await api.GET('/clubs/{clubId}/organization', {
        params: { path: { clubId: club } },
      })
      if (o.data) setOrg(o.data)
      else setError(errorMessage(o.error))
    }
  }, [club])
  useEffect(() => {
    load()
  }, [load])

  const apply = (res: { data?: Organization; error?: unknown }) => {
    if (res.data) {
      setOrg(res.data)
      setError(null)
    } else setError(errorMessage(res.error as never))
  }
  async function create() {
    apply(await api.POST('/clubs/{clubId}/organization', { params: { path }, body: { name } }))
    load()
  }
  async function addNew() {
    apply(
      await api.POST('/clubs/{clubId}/organization/sites', {
        params: { path },
        body: { name: siteName, city: siteCity || null },
      }),
    )
    setSiteName('')
    setSiteCity('')
  }
  async function attach() {
    apply(
      await api.POST('/clubs/{clubId}/organization/sites', {
        params: { path },
        body: { clubId: existing.trim() },
      }),
    )
    setExisting('')
  }
  async function detach(siteId: string) {
    apply(
      await api.DELETE('/clubs/{clubId}/organization/sites/{siteId}', {
        params: { path: { clubId: club, siteId } },
      }),
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>MULTI-SITES</Text>
          <Text style={styles.title}>{org?.name ?? network?.name ?? 'Réseau de clubs'}</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {network && network.mainClubId !== club ? (
          <>
            <Text style={styles.label}>Ce club est un site du réseau « {network.name} ».</Text>
            {network.admin ? (
              <Button
                label="Ouvrir le club principal"
                variant="contour"
                onPress={() =>
                  router.push({ pathname: '/reseau/[club]', params: { club: network.mainClubId } })
                }
              />
            ) : (
              <Text style={styles.meta}>
                Les statistiques consolidées sont réservées aux admins du club principal.
              </Text>
            )}
          </>
        ) : null}
        {!network ? (
          <>
            <Text style={styles.meta}>
              Ce club devient le club principal : ses admins et JAP agissent sur tous les sites,
              chaque site garde ses pistes, son calendrier et sa page publique. Aucune donnée n’est
              déplacée.
            </Text>
            <Field
              label="Nom du réseau"
              value={name}
              onChangeText={setName}
              placeholder="Padel Bordeaux Métropole"
            />
            <Button label="Créer le réseau" onPress={create} />
          </>
        ) : null}
        {org ? (
          <>
            <View style={styles.tiles}>
              <View style={styles.tile}>
                <Text style={styles.meta}>TOURNOIS</Text>
                <Text style={styles.big}>{org.totals.tournaments}</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.meta}>PAIRES</Text>
                <Text style={styles.big}>{org.totals.teams}</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.meta}>ENCAISSÉ</Text>
                <Text style={styles.big}>
                  {euros(org.totals.onlineCents + org.totals.onSiteCents)}
                </Text>
              </View>
            </View>
            <Text style={styles.h2}>SITES ({org.sites.length})</Text>
            {org.sites.map((s) => (
              <View key={s.id} style={styles.card}>
                <Text style={styles.name}>
                  {s.name}
                  {s.main ? ' · principal' : ''}
                </Text>
                <Text style={styles.meta}>
                  {s.city ? `${s.city} · ` : ''}
                  {s.tournaments} tournois · {s.teams} paires ·{' '}
                  {euros(s.onlineCents + s.onSiteCents)}
                </Text>
                <View style={styles.inline}>
                  <Button
                    label="Espace du site"
                    variant="contour"
                    onPress={() =>
                      router.push({ pathname: '/espace-club/[id]', params: { id: s.id } })
                    }
                  />
                  {s.main ? null : (
                    <Button label="Détacher" variant="discret" onPress={() => detach(s.id)} />
                  )}
                </View>
              </View>
            ))}
            <Text style={styles.h2}>AJOUTER UN SITE</Text>
            <View style={styles.inline}>
              <View style={styles.grow}>
                <Field label="Nom du site" value={siteName} onChangeText={setSiteName} />
              </View>
              <View style={styles.grow}>
                <Field label="Ville" value={siteCity} onChangeText={setSiteCity} />
              </View>
            </View>
            <Button label="Créer le site" onPress={addNew} disabled={!siteName.trim()} />
            <Field
              label="Ou rattacher un club existant (identifiant du club, vous devez en être admin)"
              value={existing}
              autoCapitalize="none"
              onChangeText={setExisting}
            />
            <Button
              label="Rattacher"
              variant="contour"
              onPress={attach}
              disabled={!existing.trim()}
            />
            <Text style={styles.meta}>
              Facturation unique sur le club principal : avec l’abonnement Club Pro (à venir).
            </Text>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, minWidth: 180, gap: 4 },
  big: { fontFamily: fonts.display, fontSize: 32, color: colors.encre },
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1, minWidth: 160 },
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

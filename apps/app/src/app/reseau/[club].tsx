import {
  Button,
  ConfirmDialog,
  colors,
  Dialog,
  Field,
  fonts,
  KeyFigures,
  Meta,
  rules,
  useToastError,
} from '@padelja/design-system'
import type { Organization } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage, ToolTable } from '@/components/ToolPage'
import { useDesktop } from '@/components/WebShell'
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
  const [adding, setAdding] = useState(false)
  const [detaching, setDetaching] = useState<string | null>(null)
  const desktop = useDesktop()
  const [, setError] = useToastError()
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

  const siteForm = (
    <Dialog
      open={adding}
      title="Ajouter un site"
      onClose={() => setAdding(false)}
      width={560}
      actions={<Button label="Fermer" variant="contour" onPress={() => setAdding(false)} />}
    >
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field label="Nom du site" value={siteName} onChangeText={setSiteName} />
        </View>
        <View style={styles.grow}>
          <Field label="Ville" value={siteCity} onChangeText={setSiteCity} />
        </View>
      </View>
      <Button
        label="Créer le site"
        onPress={async () => {
          await addNew()
          setAdding(false)
        }}
        disabled={!siteName.trim()}
      />
      <View style={styles.or}>
        <View style={styles.orLine} />
        <Text style={styles.orText}>OU</Text>
        <View style={styles.orLine} />
      </View>
      <Field
        label="Rattacher un club existant (son identifiant)"
        value={existing}
        autoCapitalize="none"
        onChangeText={setExisting}
        hint="Tu dois en être admin."
      />
      <Button
        label="Rattacher"
        variant="contour"
        onPress={async () => {
          await attach()
          setAdding(false)
        }}
        disabled={!existing.trim()}
      />
    </Dialog>
  )

  const totals = org ? (
    <KeyFigures
      items={[
        { label: 'Sites', value: org.sites.length },
        { label: 'Tournois', value: org.totals.tournaments },
        { label: 'Paires', value: org.totals.teams },
        { label: 'Encaissé', value: euros(org.totals.onlineCents + org.totals.onSiteCents) },
      ]}
    />
  ) : null

  return (
    <ToolPage
      back={{ label: 'Club', onPress: () => router.push('/club') }}
      kicker={
        org
          ? 'Admins et JAP du club principal valent sur tous les sites'
          : 'Plusieurs sites sous un même compte'
      }
      title={org?.name ?? network?.name ?? 'Réseau de clubs'}
      actions={
        org ? (
          <>
            {desktop ? totals : null}
            <Button label="+ Ajouter un site" variant="bleu" onPress={() => setAdding(true)} />
          </>
        ) : undefined
      }
    >
      {network && network.mainClubId !== club ? (
        <View style={styles.box}>
          <Text style={styles.text}>Ce club est un site du réseau « {network.name} ».</Text>
          {network.admin ? (
            <View style={styles.start}>
              <Button
                label="Ouvrir le club principal"
                variant="contour"
                onPress={() =>
                  router.push({ pathname: '/reseau/[club]', params: { club: network.mainClubId } })
                }
              />
            </View>
          ) : (
            <Meta>Les statistiques consolidées sont réservées aux admins du club principal.</Meta>
          )}
        </View>
      ) : null}
      {!network ? (
        <View style={[styles.box, desktop && styles.boxDesk]}>
          <Text style={styles.h2}>Créer le réseau</Text>
          <Text style={styles.text}>
            Ce club devient le club principal : ses admins et JAP agissent sur tous les sites.
            Chaque site garde ses pistes, son calendrier et sa page publique. Aucune donnée n’est
            déplacée.
          </Text>
          <Field
            label="Nom du réseau"
            value={name}
            onChangeText={setName}
            placeholder="Padel Bordeaux Métropole"
          />
          <View style={styles.start}>
            <Button label="Créer le réseau" arrow onPress={create} disabled={!name.trim()} />
          </View>
        </View>
      ) : null}
      {org ? (
        <>
          {desktop ? null : totals}
          <ToolTable
            columns={[
              { label: 'Site' },
              { label: '', width: 150 },
              { label: 'Ville', width: 120 },
              { label: 'Activité', width: 220 },
              { label: 'Encaissé', width: 110 },
              { label: '', width: 120 },
            ]}
            rows={org.sites.map((s) => ({
              key: s.id,
              onPress: () => router.push({ pathname: '/statistiques/[id]', params: { id: s.id } }),
              cells: [
                <Text key="n" style={cell.name}>
                  {s.name}
                </Text>,
                <View key="m" style={styles.start}>
                  {s.main ? <Tag label="Club principal" tone="called" /> : null}
                </View>,
                <Text key="c" style={cell.data}>
                  {s.city ?? '—'}
                </Text>,
                <Text key="a" style={cell.data}>
                  {s.tournaments} tournois · {s.teams} paires
                </Text>,
                <Text key="e" style={cell.data}>
                  {euros(s.onlineCents + s.onSiteCents)}
                </Text>,
                s.main ? (
                  <Text key="x" style={cell.data}>
                    Statistiques →
                  </Text>
                ) : (
                  <Text
                    key="x"
                    style={[cell.data, styles.danger]}
                    accessibilityRole="button"
                    onPress={() => setDetaching(s.id)}
                  >
                    Détacher
                  </Text>
                ),
              ],
            }))}
          />
          <View style={styles.note}>
            <Meta>
              Un clic sur un site ouvre ses statistiques. Facturation unique sur le club principal.
            </Meta>
          </View>
        </>
      ) : null}
      {siteForm}
      <ConfirmDialog
        open={detaching !== null}
        title="Détacher ce site ?"
        message="Le site redevient un club indépendant : il garde ses tournois, ses pistes et sa page publique, mais les admins du réseau n’y ont plus accès."
        confirmLabel="Détacher le site"
        onClose={() => setDetaching(null)}
        onConfirm={async () => {
          if (detaching) await detach(detaching)
          setDetaching(null)
        }}
      />
    </ToolPage>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  grow: { flex: 1, minWidth: 160 },
  start: { alignItems: 'flex-start' },
  box: { gap: 12, padding: 20 },
  boxDesk: { maxWidth: 720, padding: 32 },
  h2: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.encre },
  text: { fontFamily: fonts.mono, fontSize: 14, lineHeight: 21, color: colors.encre },
  danger: { color: colors.alerte, textDecorationLine: 'underline' },
  note: { paddingHorizontal: 32, paddingVertical: 14 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orLine: { flex: 1, height: rules.ligne, backgroundColor: colors.encre },
  orText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
})

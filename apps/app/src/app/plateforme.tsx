import { Button, colors, Field, fonts, rules as lines } from '@padelja/design-system'
import { currentRulesVersion, getRules } from '@padelja/fft-rules'
import type { PlatformClub } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { setImpersonation } from '@/lib/impersonation'

type Search = {
  clubs: { id: string; name: string; city: string | null; pro: boolean }[]
  users: { id: string; email: string; name: string }[]
}
type Audit = { id: string; actorId: string; action: string; target: string; createdAt: string }
const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`
const TEMPLATE_EXAMPLE = JSON.stringify(
  {
    id: 'moja-paires-v2',
    layout: 'pair-per-row',
    active: true,
    columns: {
      lastName1: ['nom j1'],
      firstName1: ['prenom j1'],
      licence1: ['licence j1'],
      lastName2: ['nom j2'],
      firstName2: ['prenom j2'],
      licence2: ['licence j2'],
    },
  },
  null,
  2,
)

/** Back-office plateforme (PJA-78) : équipe Padel JA uniquement (l'API refuse tout autre compte). */
export default function PlatformScreen() {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Search | null>(null)
  const [club, setClub] = useState<PlatformClub | null>(null)
  const [template, setTemplate] = useState(TEMPLATE_EXAMPLE)
  const [version, setVersion] = useState(currentRulesVersion)
  const [activatesOn, setActivatesOn] = useState('')
  const [rulesJson, setRulesJson] = useState(() => JSON.stringify(getRules(), null, 2))
  const [audit, setAudit] = useState<Audit[]>([])
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadAudit = useCallback(
    () =>
      api
        .GET('/platform/audit')
        .then(({ data, error: e }) => (data ? setAudit(data) : setError(errorMessage(e)))),
    [],
  )
  useEffect(() => {
    loadAudit()
  }, [loadAudit])
  useEffect(() => {
    if (q.trim().length < 2) return setFound(null)
    const t = setTimeout(async () => {
      const { data } = await api.GET('/platform/search', { params: { query: { q } } })
      if (data) setFound(data)
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  const done = (message: string, e?: unknown) => {
    if (e) return setError(errorMessage(e as never))
    setError(null)
    setInfo(message)
    loadAudit()
  }
  async function openClub(id: string) {
    const { data, error: e } = await api.GET('/platform/clubs/{id}', { params: { path: { id } } })
    if (data) setClub(data)
    else setError(errorMessage(e))
  }
  async function togglePro() {
    if (!club) return
    const { data, error: e } = await api.PATCH('/platform/clubs/{id}', {
      params: { path: { id: club.id } },
      body: { pro: !club.pro },
    })
    if (data) setClub(data)
    done(`Club Pro ${data?.pro ? 'activé' : 'retiré'}`, e)
  }
  async function impersonate(userId: string) {
    const { data, error: e } = await api.POST('/platform/impersonate/{userId}', {
      params: { path: { userId } },
    })
    if (!data) return done('', e)
    await setImpersonation(data)
    router.replace('/')
  }
  async function saveTemplate() {
    try {
      const { error: e } = await api.PUT('/platform/moja-templates', { body: JSON.parse(template) })
      done('Gabarit enregistré : utilisé dès le prochain import', e)
    } catch {
      setError('JSON invalide')
    }
  }
  async function saveRules() {
    try {
      const { error: e } = await api.PUT('/platform/rules', {
        body: { version, rules: JSON.parse(rulesJson), activatesOn: activatesOn.trim() || null },
      })
      done(
        `Référentiel ${version} enregistré${activatesOn.trim() ? `, activé le ${activatesOn.trim()} à 00:00 (Paris)` : ''}`,
        e,
      )
    } catch {
      setError('JSON invalide')
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>ÉQUIPE PADEL JA</Text>
          <Text style={styles.title}>Back-office</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {info ? <Text style={styles.label}>{info}</Text> : null}

        <Field
          label="Rechercher un club ou un compte (nom, ville, e-mail, licence, n° FFT)"
          value={q}
          onChangeText={setQ}
          autoCapitalize="none"
        />
        {found ? (
          <View style={styles.cols}>
            <View style={styles.grow}>
              <Text style={styles.h2}>CLUBS</Text>
              {found.clubs.map((c) => (
                <Button
                  key={c.id}
                  label={`${c.name}${c.city ? ` · ${c.city}` : ''}${c.pro ? ' · Pro' : ''}`}
                  variant="discret"
                  onPress={() => openClub(c.id)}
                />
              ))}
            </View>
            <View style={styles.grow}>
              <Text style={styles.h2}>COMPTES</Text>
              {found.users.map((u) => (
                <View key={u.id} style={styles.row}>
                  <Text style={[styles.meta, styles.grow]}>
                    {u.name ? `${u.name} · ` : ''}
                    {u.email}
                  </Text>
                  <Button label="En tant que" variant="contour" onPress={() => impersonate(u.id)} />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {club ? (
          <View style={styles.card}>
            <Text style={styles.name}>{club.name}</Text>
            <Text style={styles.meta}>
              {club.city ?? 'ville inconnue'} · créé le {club.createdAt.slice(0, 10)} ·{' '}
              {club.tournaments} tournois
              {club.organization ? ` · réseau ${club.organization}` : ''}
            </Text>
            <Text style={styles.meta}>
              Encaissé en ligne {euros(club.onlineCents)} · commissions{' '}
              {euros(club.commissionCents)}
            </Text>
            <Button
              label={club.pro ? 'Retirer Club Pro' : 'Activer Club Pro'}
              variant="contour"
              onPress={togglePro}
            />
            <Text style={styles.h2}>MEMBRES</Text>
            {club.members.map((m) => (
              <View key={`${m.userId}-${m.role}`} style={styles.row}>
                <Text style={[styles.meta, styles.grow]}>
                  {m.role} · {m.name || m.email}
                </Text>
                <Button
                  label="En tant que"
                  variant="discret"
                  onPress={() => impersonate(m.userId)}
                />
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.h2}>GABARIT D’IMPORT MOJA</Text>
        <Text style={styles.meta}>
          Même identifiant = nouvelle version. Les clubs l’utilisent au prochain import, sans mise
          en production.
        </Text>
        <TextInput
          style={styles.code}
          multiline
          value={template}
          onChangeText={setTemplate}
          autoCapitalize="none"
        />
        <Button label="Enregistrer le gabarit" onPress={saveTemplate} />

        <Text style={styles.h2}>RÉFÉRENTIEL FFT PAR SAISON</Text>
        <Field label="Saison (ex. 2027-2028)" value={version} onChangeText={setVersion} />
        <Field
          label="Activation pour les nouveaux tournois (AAAA-MM-JJ, à 00:00 heure de Paris ; vide = préparée)"
          value={activatesOn}
          onChangeText={setActivatesOn}
          placeholder="2027-01-01"
        />
        <TextInput
          style={[styles.code, styles.tall]}
          multiline
          value={rulesJson}
          onChangeText={setRulesJson}
          autoCapitalize="none"
        />
        <Button label="Enregistrer le référentiel" onPress={saveRules} />

        <Text style={styles.h2}>JOURNAL D’AUDIT</Text>
        {audit.map((a) => (
          <Text key={a.id} style={styles.meta}>
            {a.createdAt.slice(0, 16).replace('T', ' ')} · {a.actorId} · {a.action} · {a.target}
          </Text>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 960, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: lines.section,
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
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  grow: { flex: 1, minWidth: 240 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { borderWidth: lines.ligne, borderColor: colors.encre, padding: 12, gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.encre },
  code: {
    borderWidth: lines.ligne,
    borderColor: colors.encre,
    padding: 10,
    minHeight: 180,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.encre,
  },
  tall: { minHeight: 320 },
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

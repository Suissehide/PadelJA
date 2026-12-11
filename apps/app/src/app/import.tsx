import { Button, Choices, colors, fonts, rules } from '@padelja/design-system'
import { mojaFileSource, PRISMA_SOURCE } from '@padelja/fft-connectors'
import { type MojaImport, type Template, UnknownTemplateError } from '@padelja/moja'
import {
  type ImportDiff,
  type MyClub,
  REGISTRATION_STATUS_LABEL,
  type Tournament,
  type TournamentDetail,
} from '@padelja/shared'
import * as DocumentPicker from 'expo-document-picker'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, MOJA_TEMPLATES, storage } from '@/lib/storage'

const FIELDS = [
  ['lastName1', 'Nom J1'],
  ['firstName1', 'Prénom J1'],
  ['licence1', 'Licence J1'],
  ['ranking1', 'Classement J1'],
  ['lastName2', 'Nom J2'],
  ['firstName2', 'Prénom J2'],
  ['licence2', 'Licence J2'],
  ['ranking2', 'Classement J2'],
  ['status', 'Statut'],
] as const
const STATUS_LABEL = {
  MAIN: 'titulaires',
  QUALIFYING: 'qualifs',
  WAITLIST: 'en attente',
  WILDCARD: 'WC',
} as const
const GENDER = { MEN: 'Messieurs', WOMEN: 'Dames', MIXED: 'Mixte' } as const

/** Gabarits du club (serveur, PJA-112), de l'appareil, puis du back-office (PJA-78), essayés avant ceux du code. */
async function savedTemplates(clubId: string | undefined): Promise<Template[]> {
  const local: Template[] = JSON.parse((await storage.get(MOJA_TEMPLATES)) ?? '[]')
  const [{ data }, club] = await Promise.all([
    api.GET('/referential/moja-templates').catch(() => ({ data: undefined })),
    clubId
      ? api
          .GET('/clubs/{clubId}/import-templates', { params: { path: { clubId } } })
          .catch(() => ({ data: undefined }))
      : { data: undefined },
  ])
  return [...(club.data ?? []), ...local, ...(data ?? [])]
}

/** Base joueurs du club (PJA-112) : licence retrouvée par le nom pour les tableurs qui n'en ont pas. */
async function knownPlayers(clubId: string | undefined) {
  if (!clubId) return []
  const { data } = await api
    .GET('/clubs/{clubId}/players', { params: { path: { clubId } } })
    .catch(() => ({ data: undefined }))
  return data ?? []
}

/**
 * Import MOJA : fichier lu sur l'appareil, gabarit inconnu → correspondance des colonnes,
 * tournoi et épreuve choisis ou créés, aperçu des différences, validation ligne par ligne.
 */
export default function ImportScreen() {
  const desktop = useDesktop()
  const params = useLocalSearchParams<{ tournamentId?: string }>()
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null)
  const [parsed, setParsed] = useState<MojaImport | null>(null)
  const [header, setHeader] = useState<string[] | null>(null)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [club, setClub] = useState<MyClub | null>(null)
  const [candidates, setCandidates] = useState<Tournament[]>([])
  const [tournament, setTournament] = useState<TournamentDetail | null>(null)
  const [eventId, setEventId] = useState<string | null>(null)
  const [diff, setDiff] = useState<ImportDiff | null>(null)
  const [rejected, setRejected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [known, setKnown] = useState<Awaited<ReturnType<typeof knownPlayers>>>([])
  const clubId = club?.id ?? tournament?.clubId

  const loadTournament = useCallback(async (id: string) => {
    const { data, error: failure } = await api.GET('/tournaments/{tournamentId}', {
      params: { path: { tournamentId: id } },
    })
    if (!data) return setError(errorMessage(failure))
    setTournament(data)
  }, [])

  useEffect(() => {
    ;(async () => {
      if (params.tournamentId) return loadTournament(params.tournamentId)
      const { data } = await api.GET('/clubs')
      const saved = await storage.get(CURRENT_CLUB)
      const mine = (data ?? []).filter((c) => c.roles.some((r) => r !== 'ASSISTANT'))
      setClub(mine.find((c) => c.id === saved) ?? mine[0] ?? null)
    })()
  }, [params.tournamentId, loadTournament])

  async function pick() {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true })
    const asset = res.assets?.[0]
    if (!asset) return
    const buffer = asset.file
      ? await asset.file.arrayBuffer()
      : await (await fetch(asset.uri)).arrayBuffer()
    const bytes = new Uint8Array(buffer)
    setFile({ name: asset.name, bytes })
    setKnown(await knownPlayers(clubId))
    read(bytes, await savedTemplates(clubId))
  }

  function read(bytes: Uint8Array, templates: Template[], players = known) {
    setDiff(null)
    setError(null)
    try {
      // Passe par l'interface commune des sources (PJA-83) : origine et date de lecture tracées
      setParsed(
        mojaFileSource({ name: 'import', bytes }, { templates, knownPlayers: players }).read(),
      )
      setHeader(null)
    } catch (e) {
      if (e instanceof UnknownTemplateError) return setHeader(e.header.filter(Boolean))
      setError(e instanceof Error ? e.message : 'Fichier illisible')
    }
  }

  async function saveMapping() {
    if (!file) return
    const template: Template = {
      id: `perso-${Date.now()}`,
      layout: 'pair-per-row',
      columns: Object.fromEntries(Object.entries(mapping).map(([field, h]) => [field, [h]])),
      // Colonnes choisies par le JAP : toutes requises, licence comprise seulement si le fichier en a
      required: Object.keys(mapping),
    }
    if (clubId) {
      // Mémorisée pour le club : les imports suivants, sur n'importe quel appareil, la reconnaissent
      const { data } = await api.GET('/clubs/{clubId}/import-templates', {
        params: { path: { clubId } },
      })
      await api.PUT('/clubs/{clubId}/import-templates', {
        params: { path: { clubId } },
        body: [template, ...(data ?? [])].slice(0, 20),
      })
    } else {
      const local: Template[] = JSON.parse((await storage.get(MOJA_TEMPLATES)) ?? '[]')
      await storage.set(MOJA_TEMPLATES, JSON.stringify([template, ...local]))
    }
    read(file.bytes, await savedTemplates(clubId))
  }

  // Tournois du club qui ressemblent au fichier : même n° d'homologation ou même date
  useEffect(() => {
    if (!parsed || tournament || !club) return
    api
      .GET('/clubs/{clubId}/tournaments', { params: { path: { clubId: club.id } } })
      .then(({ data }) => {
        const m = parsed.metadata
        setCandidates(
          (data ?? []).filter(
            (t) =>
              (m.mojaId && t.homologationNumber === m.mojaId) ||
              (m.startsOn && t.startsOn === m.startsOn),
          ),
        )
      })
  }, [parsed, tournament, club])

  // Épreuve qui correspond au fichier (catégorie et genre)
  useEffect(() => {
    if (!tournament || !parsed) return
    const m = parsed.metadata
    const match = tournament.events.find(
      (e) => (!m.category || e.category === m.category) && (!m.gender || e.gender === m.gender),
    )
    setEventId(match?.id ?? tournament.events[0]?.id ?? null)
  }, [tournament, parsed])

  const mainCount =
    parsed?.pairs.filter((p) => p.status === 'MAIN' || p.status === 'WILDCARD').length ?? 0
  const event = () => ({
    category: parsed?.metadata.category ?? 'P100',
    gender: parsed?.metadata.gender ?? ('MEN' as const),
    matchFormat: 'B2' as const,
    maxTeams: Math.max(8, mainCount),
  })

  async function createTournament() {
    if (!club || !parsed || !file) return
    const m = parsed.metadata
    const today = new Date().toISOString().slice(0, 10)
    const { data, error: failure } = await api.POST('/clubs/{clubId}/tournaments', {
      params: { path: { clubId: club.id } },
      body: {
        name: m.name ?? file.name.replace(/\.\w+$/, ''),
        startsOn: m.startsOn ?? today,
        endsOn: m.endsOn ?? m.startsOn ?? today,
        homologationNumber: m.mojaId,
        origin: { source: PRISMA_SOURCE.moja_file, sourceUrl: file.name },
        courtIds: [],
        events: [event()],
      },
    })
    if (!data) return setError(errorMessage(failure))
    setTournament(data)
  }

  async function addEvent() {
    if (!tournament) return
    const { error: failure } = await api.POST('/tournaments/{tournamentId}/events', {
      params: { path: { tournamentId: tournament.id } },
      body: event(),
    })
    if (failure) return setError(errorMessage(failure))
    loadTournament(tournament.id)
  }

  const body = (accept?: string[]) => ({
    fileName: file?.name ?? 'export',
    template: parsed?.template ?? '',
    pairs: (parsed?.pairs ?? []).map(({ key, status, players }) => ({ key, status, players })),
    accept,
  })

  async function preview() {
    if (!tournament || !eventId) return
    const { data, error: failure } = await api.POST(
      '/tournaments/{tournamentId}/events/{eventId}/imports/preview',
      {
        params: { path: { tournamentId: tournament.id, eventId } },
        body: body(),
      },
    )
    if (!data) return setError(errorMessage(failure))
    setDiff(data)
    setRejected([])
  }

  async function apply() {
    if (!tournament || !eventId || !diff) return
    const keys = [...diff.added, ...diff.changed, ...diff.removed]
      .map((l) => l.key)
      .filter((k) => !rejected.includes(k))
    const { error: failure } = await api.POST(
      '/tournaments/{tournamentId}/events/{eventId}/imports',
      {
        params: { path: { tournamentId: tournament.id, eventId } },
        body: body(keys),
      },
    )
    if (failure) return setError(errorMessage(failure))
    router.replace({
      pathname: '/epreuve/[id]',
      params: { id: eventId, tournamentId: tournament.id },
    })
  }

  const toggle = (key: string) =>
    setRejected(rejected.includes(key) ? rejected.filter((k) => k !== key) : [...rejected, key])

  const line = (l: { key: string; label: string }, detail: string) => (
    <Pressable
      key={l.key}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !rejected.includes(l.key) }}
      onPress={() => toggle(l.key)}
      style={styles.row}
    >
      <View style={[styles.box, !rejected.includes(l.key) && styles.boxOn]} />
      <View style={styles.grow}>
        <Text style={styles.name}>{l.label}</Text>
        <Text style={styles.meta}>{detail}</Text>
      </View>
    </Pressable>
  )
  const total = diff
    ? diff.added.length + diff.changed.length + diff.removed.length - rejected.length
    : 0

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {tournament?.name.toUpperCase() ?? club?.name.toUpperCase() ?? ' '}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>IMPORT MOJA</Text>
        </View>
        <DeskBody desktop={desktop}>
          <Text style={styles.meta}>
            Le fichier est lu sur ton appareil ; seules les paires sont envoyées.
          </Text>
          <Button
            label={file ? `Changer de fichier (${file.name})` : 'Choisir l’export MOJA'}
            arrow={!file}
            variant={file ? 'contour' : 'noir'}
            onPress={pick}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {header ? (
            <>
              <Text style={styles.section}>
                FORMAT INCONNU : À QUOI CORRESPOND CHAQUE COLONNE ?
              </Text>
              {FIELDS.map(([field, label]) => (
                <View key={field} style={styles.mapRow}>
                  <Text style={styles.meta}>{label.toUpperCase()}</Text>
                  <Choices
                    options={header.map((h) => ({ value: h, label: h }))}
                    value={mapping[field] ?? ''}
                    onChange={(h) => setMapping({ ...mapping, [field]: h })}
                  />
                </View>
              ))}
              <Button label="Enregistrer ce format et relire" arrow onPress={saveMapping} />
            </>
          ) : null}

          {parsed ? (
            <>
              <Text style={styles.section}>FICHIER</Text>
              <Text style={styles.text}>
                {parsed.metadata.name ?? file?.name}
                {parsed.metadata.category ? ` · ${parsed.metadata.category}` : ''}
                {parsed.metadata.gender ? ` ${GENDER[parsed.metadata.gender]}` : ''}
                {parsed.metadata.startsOn ? ` · ${parsed.metadata.startsOn}` : ''}
              </Text>
              <Text style={styles.meta}>
                {parsed.pairs.length} paires ·{' '}
                {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[])
                  .map(
                    (s) =>
                      `${parsed.pairs.filter((p) => p.status === s).length} ${STATUS_LABEL[s]}`,
                  )
                  .join(' · ')}{' '}
                · format {parsed.template}
              </Text>
              {parsed.warnings.map((w) => (
                <Text key={`${w.code}-${w.row}-${w.message}`} style={styles.warning}>
                  ⚠ {w.message}
                </Text>
              ))}
            </>
          ) : null}

          {parsed && !tournament ? (
            <>
              <Text style={styles.section}>TOURNOI</Text>
              {candidates.map((t) => (
                <Button
                  key={t.id}
                  label={`Lier à « ${t.name} » (${t.startsOn})`}
                  variant="contour"
                  onPress={() => loadTournament(t.id)}
                />
              ))}
              <Button
                label="Créer le tournoi depuis le fichier"
                arrow
                onPress={createTournament}
                disabled={!club}
              />
            </>
          ) : null}

          {parsed && tournament ? (
            <>
              <Text style={styles.section}>ÉPREUVE</Text>
              {tournament.events.length ? (
                <Choices
                  options={tournament.events.map((e) => ({
                    value: e.id,
                    label: `${e.category} ${GENDER[e.gender]}`,
                  }))}
                  value={eventId ?? ''}
                  onChange={(id) => {
                    setEventId(id)
                    setDiff(null)
                  }}
                />
              ) : null}
              <Button
                label={`Ajouter l’épreuve ${event().category} ${GENDER[event().gender]}`}
                variant="discret"
                onPress={addEvent}
              />
              {!diff ? (
                <Button label="Voir les différences" arrow onPress={preview} disabled={!eventId} />
              ) : null}
            </>
          ) : null}

          {diff ? (
            <>
              <Text style={styles.section}>
                {diff.added.length} AJOUTS · {diff.removed.length} RETRAITS · {diff.changed.length}{' '}
                MODIFICATIONS · {diff.conflicts.length} CONFLITS · {diff.unchanged} INCHANGÉES
              </Text>
              {diff.added.map((l) => line(l, `Ajout · ${REGISTRATION_STATUS_LABEL[l.status]}`))}
              {diff.changed.map((l) => line(l, l.changes.join(' · ')))}
              {diff.removed.map((l) => line(l, 'Absente du fichier : sera désistée'))}
              {diff.conflicts.map((c) => (
                <View key={c.key} style={styles.row}>
                  <Text style={styles.conflict}>!</Text>
                  <View style={styles.grow}>
                    <Text style={styles.name}>{c.label}</Text>
                    <Text style={styles.warning}>{c.reason} : rien n’est écrasé</Text>
                  </View>
                </View>
              ))}
              <Button
                label={
                  total ? `Valider ${total} changement${total > 1 ? 's' : ''}` : 'Rien à changer'
                }
                arrow
                onPress={apply}
                disabled={!total}
              />
            </>
          ) : null}
          <Button label="Retour" variant="discret" onPress={() => router.back()} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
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
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  mapRow: { gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  box: { width: 24, height: 24, borderWidth: 2, borderColor: colors.encre },
  boxOn: { backgroundColor: colors.encre },
  conflict: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.alerte,
    width: 24,
    textAlign: 'center',
  },
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  grow: { flex: 1 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  warning: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

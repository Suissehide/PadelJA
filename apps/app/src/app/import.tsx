import {
  Button,
  Checkbox,
  Choices,
  colors,
  FileDrop,
  fonts,
  Header,
  Icon,
  Kicker,
  ListRow,
  Meta,
  SectionTitle,
  Title,
  TriangleAlert,
  useToastError,
} from '@padelja/design-system'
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
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { type Column, DeskButton, desk, TableHead, TableRow, Tag } from '@/components/Desk'
import { Stat } from '@/components/LiveBoard'
import { MojaHelpButton } from '@/components/MojaGuide'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { CURRENT_CLUB, MOJA_TEMPLATES, storage } from '@/lib/storage'

const fields = () =>
  [
    ['lastName1', tr('import.nomJ1')],
    ['firstName1', tr('import.prenomJ1')],
    ['licence1', tr('import.licenceJ1')],
    ['ranking1', tr('import.classementJ1')],
    ['lastName2', tr('import.nomJ2')],
    ['firstName2', tr('import.prenomJ2')],
    ['licence2', tr('import.licenceJ2')],
    ['ranking2', tr('import.classementJ2')],
    ['status', tr('ja.statut')],
  ] as const
const STATUS_LABEL = {
  MAIN: 'titulaires',
  QUALIFYING: 'qualifs',
  get WAITLIST() {
    return tr('import.attente')
  },
  WILDCARD: 'WC',
} as const
const GENDER = {
  get MEN() {
    return tr('gender.MEN')
  },
  get WOMEN() {
    return tr('gender.WOMEN')
  },
  get MIXED() {
    return tr('gender.MIXED')
  },
} as const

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
  const [, setError] = useToastError()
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
      setError(e instanceof Error ? e.message : tr('import.fichierIllisible'))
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
    // Club provisoire : ses pistes n'existent que pour ce tournoi, on les prend toutes
    const courts = club.provisional
      ? (await api.GET('/clubs/{clubId}/courts', { params: { path: { clubId: club.id } } })).data
      : []
    const { data, error: failure } = await api.POST('/clubs/{clubId}/tournaments', {
      params: { path: { clubId: club.id } },
      body: {
        name: m.name ?? file.name.replace(/\.\w+$/, ''),
        startsOn: m.startsOn ?? today,
        endsOn: m.endsOn ?? m.startsOn ?? today,
        homologationNumber: m.mojaId,
        origin: { source: PRISMA_SOURCE.moja_file, sourceUrl: file.name },
        courtIds: (courts ?? []).filter((c) => c.active).map((c) => c.id),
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
    <Checkbox
      key={l.key}
      checked={!rejected.includes(l.key)}
      onChange={() => toggle(l.key)}
      label={l.label}
      detail={detail}
    />
  )
  const total = diff
    ? diff.added.length + diff.changed.length + diff.removed.length - rejected.length
    : 0

  if (desktop && diff && tournament) {
    const rows = [
      ...diff.added.map((l) => ({
        ...l,
        kind: tr('import.ajout'),
        tone: 'piste' as const,
        detail: tr('import.nouvellePaire', { status: REGISTRATION_STATUS_LABEL[l.status] }),
      })),
      ...diff.changed.map((l) => ({
        ...l,
        kind: tr('import.modifiee'),
        tone: 'done' as const,
        detail: l.changes.join(' · '),
      })),
      ...diff.removed.map((l) => ({
        ...l,
        kind: tr('import.retrait'),
        tone: 'late' as const,
        detail: tr('import.absenteFichierSeraDesistee'),
      })),
    ]
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('import.lu', {
            file: file?.name ?? tr('import.export'),
            date: new Date().toLocaleTimeString(localeTag(), {
              hour: '2-digit',
              minute: '2-digit',
            }),
          })}
          title={tr('ja.importMoja')}
        >
          <MojaHelpButton tournamentId={tournament.id} header />
          <View style={styles.stats}>
            <Stat label={tr('import.ajouts')} value={String(diff.added.length)} filled="piste" />
            <Stat label={tr('import.modifiees')} value={String(diff.changed.length)} />
            <Stat
              label={tr('import.retraits')}
              value={String(diff.removed.length)}
              filled={!!diff.removed.length}
            />
            <Stat label={tr('import.inchangees')} value={String(diff.unchanged)} />
          </View>
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            <TableHead columns={DIFF_COLUMNS} />
            {rows.map((r) => (
              <TableRow key={r.key} columns={DIFF_COLUMNS} onPress={() => toggle(r.key)}>
                <View style={styles.start}>
                  <Tag label={r.kind} tone={r.tone} />
                </View>
                <Text style={desk.pair} numberOfLines={2}>
                  {r.label}
                </Text>
                <Text style={desk.body}>{r.detail}</Text>
                <Checkbox checked={!rejected.includes(r.key)} onChange={() => toggle(r.key)} />
              </TableRow>
            ))}
            {diff.conflicts.map((c) => (
              <TableRow key={c.key} columns={DIFF_COLUMNS}>
                <View style={styles.start}>
                  <Tag label={tr('import.conflit')} tone="late" />
                </View>
                <Text style={desk.pair} numberOfLines={2}>
                  {tr.label(c.label)}
                </Text>
                <Text style={desk.body}>
                  {tr('import.votreSaisieEstGardee', { reason: c.reason })}
                </Text>
                <Text style={desk.small}>—</Text>
              </TableRow>
            ))}
            {!rows.length && !diff.conflicts.length ? (
              <Text style={[desk.body, styles.empty]}>
                {tr('import.fichierCorrespondDejaInscriptions')}
              </Text>
            ) : null}
          </ScrollView>
          <View style={desk.side}>
            <Text style={desk.h2}>{tr('import.avantAppliquer')}</Text>
            <Text style={desk.body}>{tr('import.decochezLignePourLaisser')}</Text>
            <Text style={desk.body}>{tr('import.saisiesFaitesMainWild')}</Text>
            {parsed?.warnings.map((w) => (
              <View key={`${w.code}-${w.row}-${w.message}`} style={styles.warningRow}>
                <Icon icon={TriangleAlert} size={15} color={colors.alerte} />
                <Text style={styles.warning}>{tr.label(w.message)}</Text>
              </View>
            ))}
            <View style={styles.grow} />
            <DeskButton
              label={total ? tr.n('import.appliquerChangement', total) : tr('import.rienChanger')}
              tone="piste"
              onPress={apply}
              disabled={!total}
            />
            <DeskButton label={tr('import.reimporterFichier')} tone="contour" onPress={pick} />
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        {desktop ? (
          <PageHeader kicker={tournament?.name ?? club?.name ?? ' '} title={tr('ja.importMoja')}>
            <MojaHelpButton tournamentId={params.tournamentId} header />
          </PageHeader>
        ) : (
          <Header>
            <Kicker>{tournament?.name.toUpperCase() ?? club?.name.toUpperCase() ?? ' '}</Kicker>
            <Title>{tr('import.importMoja')}</Title>
          </Header>
        )}
        <DeskBody desktop={desktop}>
          {desktop ? null : <MojaHelpButton tournamentId={params.tournamentId} />}
          <Meta>{tr('import.fichierEstLuSur')}</Meta>
          {desktop ? (
            <FileDrop
              label={tr('import.exportMojaExcelOu')}
              help={tr('import.luSurVotreOrdinateur')}
              fileName={file?.name}
              onPick={pick}
            />
          ) : (
            <Button
              label={
                file
                  ? tr('import.changerFichier', { name: file.name })
                  : tr('import.choisirExportMoja')
              }
              arrow={!file}
              variant={file ? 'contour' : 'noir'}
              onPress={pick}
            />
          )}

          {header ? (
            <>
              <SectionTitle>{tr('import.formatInconnuQuoiCorrespond')}</SectionTitle>
              {fields().map(([field, label]) => (
                <View key={field} style={styles.mapRow}>
                  <Meta>{label.toUpperCase()}</Meta>
                  <Choices
                    options={header.map((h) => ({ value: h, label: h }))}
                    value={mapping[field] ?? ''}
                    onChange={(h) => setMapping({ ...mapping, [field]: h })}
                  />
                </View>
              ))}
              <Button label={tr('import.enregistrerCeFormatRelire')} arrow onPress={saveMapping} />
            </>
          ) : null}

          {parsed ? (
            <>
              <SectionTitle>{tr('import.fichier')}</SectionTitle>
              <Text style={styles.text}>
                {parsed.metadata.name ?? file?.name}
                {parsed.metadata.category ? ` · ${parsed.metadata.category}` : ''}
                {parsed.metadata.gender ? ` ${GENDER[parsed.metadata.gender]}` : ''}
                {parsed.metadata.startsOn ? ` · ${parsed.metadata.startsOn}` : ''}
              </Text>
              <Meta>
                {tr('import.pairesFormat', {
                  n: parsed.pairs.length,
                  names: (Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[])
                    .map(
                      (s) =>
                        `${parsed.pairs.filter((p) => p.status === s).length} ${tr.label(STATUS_LABEL[s])}`,
                    )
                    .join(' · '),
                  template: parsed.template,
                })}
              </Meta>
              {parsed.warnings.map((w) => (
                <View key={`${w.code}-${w.row}-${w.message}`} style={styles.warningRow}>
                  <Icon icon={TriangleAlert} size={15} color={colors.alerte} />
                  <Text style={styles.warning}>{tr.label(w.message)}</Text>
                </View>
              ))}
            </>
          ) : null}

          {parsed && !tournament ? (
            <>
              <SectionTitle>{tr('import.tournoi')}</SectionTitle>
              {candidates.map((t) => (
                <Button
                  key={t.id}
                  label={tr('import.lier', { name: t.name, startsOn: t.startsOn })}
                  variant="contour"
                  onPress={() => loadTournament(t.id)}
                />
              ))}
              <Button
                label={tr('import.creerTournoiDepuisFichier')}
                arrow
                onPress={createTournament}
                disabled={!club}
              />
            </>
          ) : null}

          {parsed && tournament ? (
            <>
              <SectionTitle>{tr('import.epreuve')}</SectionTitle>
              {tournament.events.length ? (
                <Choices
                  options={tournament.events.map((e) => ({
                    value: e.id,
                    label: tr.label(`${e.category} ${GENDER[e.gender]}`),
                  }))}
                  value={eventId ?? ''}
                  onChange={(id) => {
                    setEventId(id)
                    setDiff(null)
                  }}
                />
              ) : null}
              <Button
                label={tr('import.ajouterEpreuve', {
                  category: event().category,
                  gender: GENDER[event().gender],
                })}
                variant="discret"
                onPress={addEvent}
              />
              {!diff ? (
                <Button
                  label={tr('import.voirDifferences')}
                  arrow
                  onPress={preview}
                  disabled={!eventId}
                />
              ) : null}
            </>
          ) : null}

          {diff ? (
            <>
              <SectionTitle>
                {tr('import.ajoutsRetraitsModificationsConflits', {
                  n: diff.added.length,
                  n2: diff.removed.length,
                  n3: diff.changed.length,
                  n4: diff.conflicts.length,
                  unchanged: diff.unchanged,
                })}
              </SectionTitle>
              {diff.added.map((l) =>
                line(l, tr('import.ajout2', { status: REGISTRATION_STATUS_LABEL[l.status] })),
              )}
              {diff.changed.map((l) => line(l, l.changes.join(' · ')))}
              {diff.removed.map((l) => line(l, tr('import.absenteFichierSeraDesistee')))}
              {diff.conflicts.map((c) => (
                <ListRow key={c.key}>
                  <Text style={styles.conflict}>!</Text>
                  <View style={styles.grow}>
                    <Text style={styles.name}>{tr.label(c.label)}</Text>
                    <Text style={styles.warning}>
                      {tr('import.rienEstEcrase', { reason: c.reason })}
                    </Text>
                  </View>
                </ListRow>
              ))}
              <Button
                label={total ? tr.n('import.validerChangement', total) : tr('import.rienChanger')}
                arrow
                onPress={apply}
                disabled={!total}
              />
            </>
          ) : null}
          <BackButton onPress={() => router.back()} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const DIFF_COLUMNS: Column[] = [
  {
    get label() {
      return tr('import.changement')
    },
    width: 150,
  },
  {
    get label() {
      return tr('ja.paire')
    },
    width: 220,
  },
  {
    get label() {
      return tr('import.detail')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('import.appliquer')
    },
    width: 90,
  },
]

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', borderWidth: 1.5, borderColor: colors.encre },
  start: { alignItems: 'flex-start' },
  empty: { padding: 32 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  mapRow: { gap: 6 },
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
  warning: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  warningRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})

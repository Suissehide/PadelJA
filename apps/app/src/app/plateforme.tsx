import {
  Button,
  colors,
  Field,
  fonts,
  H2,
  Kicker,
  rules as lines,
  Meta,
  StatRow,
  Status,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import { currentRulesVersion, getRules } from '@padelja/fft-rules'
import type { PlatformClub, TenupConnector } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { setImpersonation } from '@/lib/impersonation'

type Search = {
  clubs: { id: string; name: string; city: string | null; pro: boolean }[]
  users: { id: string; email: string; name: string }[]
}
type Audit = { id: string; actorId: string; action: string; target: string; createdAt: string }
const when = (iso: string) =>
  new Date(iso).toLocaleString(localeTag(), {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
const euros = (c: number) => tr.money(c, { cents: true })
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
  const [tenup, setTenup] = useState<TenupConnector | null>(null)
  const [, setInfo] = useToastSuccess()
  const [, setError] = useToastError()

  const loadAudit = useCallback(
    () =>
      api
        .GET('/platform/audit')
        .then(({ data, error: e }) => (data ? setAudit(data) : setError(errorMessage(e)))),
    [],
  )
  useEffect(() => {
    loadAudit()
    api.GET('/platform/tenup').then(({ data }) => data && setTenup(data))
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
    done(
      tr('plateforme.clubPro', {
        state: data?.pro ? tr('plateforme.active') : tr('plateforme.retire'),
      }),
      e,
    )
  }
  async function impersonate(userId: string) {
    const { data, error: e } = await api.POST('/platform/impersonate/{userId}', {
      params: { path: { userId } },
    })
    if (!data) return done('', e)
    await setImpersonation(data)
    router.replace('/')
  }
  async function toggleTenup() {
    if (!tenup) return
    const { data, error: e } = await api.PUT('/platform/tenup', {
      body: { active: !tenup.active },
    })
    if (data) setTenup(data)
    done(
      data?.active ? tr('plateforme.connecteurTenUpRemis') : tr('plateforme.connecteurTenUpCoupe'),
      e,
    )
  }
  async function saveTemplate() {
    try {
      const { error: e } = await api.PUT('/platform/moja-templates', { body: JSON.parse(template) })
      done(tr('plateforme.gabaritEnregistreUtiliseProchain'), e)
    } catch {
      setError(tr('plateforme.jsonInvalide'))
    }
  }
  async function saveRules() {
    try {
      const { error: e } = await api.PUT('/platform/rules', {
        body: { version, rules: JSON.parse(rulesJson), activatesOn: activatesOn.trim() || null },
      })
      done(
        tr('plateforme.referentielEnregistre', {
          version,
          activation: activatesOn.trim()
            ? tr('plateforme.active0000Paris', { trim: activatesOn.trim() })
            : '',
        }),
        e,
      )
    } catch {
      setError(tr('plateforme.jsonInvalide'))
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Kicker>{tr('plateforme.equipePadelJa')}</Kicker>
          <Title>{tr('plateforme.backOffice')}</Title>
        </View>

        <Field
          label={tr('plateforme.rechercherClubOuCompte')}
          value={q}
          onChangeText={setQ}
          autoCapitalize="none"
        />
        {found ? (
          <View style={styles.cols}>
            <View style={styles.grow}>
              <H2>{tr('plateforme.clubs')}</H2>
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
              <H2>{tr('plateforme.comptes')}</H2>
              {found.users.map((u) => (
                <View key={u.id} style={styles.row}>
                  <Meta style={styles.grow}>
                    {u.name ? `${u.name} · ` : ''}
                    {u.email}
                  </Meta>
                  <Button
                    label={tr('plateforme.tantQue')}
                    variant="contour"
                    onPress={() => impersonate(u.id)}
                  />
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {club ? (
          <View style={styles.card}>
            <Text style={styles.name}>{club.name}</Text>
            <Meta>
              {tr('plateforme.creeTournois', {
                city: club.city ?? tr('plateforme.villeInconnue'),
                date: club.createdAt.slice(0, 10),
                tournaments: club.tournaments,
                organization: club.organization
                  ? tr('plateforme.reseau', { organization: club.organization })
                  : '',
              })}
            </Meta>
            <Meta>
              {tr('plateforme.encaisseLigneCommissions', {
                onlineCents: euros(club.onlineCents),
                value: euros(club.commissionCents),
              })}
            </Meta>
            <Button
              label={club.pro ? tr('plateforme.retirerClubPro') : tr('plateforme.activerClubPro')}
              variant="contour"
              onPress={togglePro}
            />
            <H2>{tr('plateforme.membres')}</H2>
            {club.members.map((m) => (
              <View key={`${m.userId}-${m.role}`} style={styles.row}>
                <Meta style={styles.grow}>
                  {m.role} · {m.name || m.email}
                </Meta>
                <Button
                  label={tr('plateforme.tantQue')}
                  variant="discret"
                  onPress={() => impersonate(m.userId)}
                />
              </View>
            ))}
          </View>
        ) : null}

        {tenup ? <TenupSection state={tenup} onToggle={toggleTenup} /> : null}

        <H2>{tr('plateforme.gabaritImportMoja')}</H2>
        <Meta>{tr('plateforme.memeIdentifiantNouvelleVersion')}</Meta>
        <Field
          label={tr('plateforme.gabaritJson')}
          style={styles.code}
          multiline
          value={template}
          onChangeText={setTemplate}
          autoCapitalize="none"
        />
        <Button label={tr('plateforme.enregistrerGabarit')} onPress={saveTemplate} />

        <H2>{tr('plateforme.referentielFftParSaison')}</H2>
        <Field
          label={tr('plateforme.saisonEx20272028')}
          value={version}
          onChangeText={setVersion}
        />
        <Field
          label={tr('plateforme.activationPourNouveauxTournois')}
          value={activatesOn}
          onChangeText={setActivatesOn}
          placeholder="2027-01-01"
        />
        <Field
          label={tr('plateforme.referentielJson')}
          style={[styles.code, styles.tall]}
          multiline
          value={rulesJson}
          onChangeText={setRulesJson}
          autoCapitalize="none"
        />
        <Button label={tr('plateforme.enregistrerReferentiel')} onPress={saveRules} />

        <H2>{tr('plateforme.journalAudit')}</H2>
        {audit.map((a) => (
          <Meta key={a.id}>
            {a.createdAt.slice(0, 16).replace('T', ' ')} · {a.actorId} · {a.action} · {a.target}
          </Meta>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

/** Connecteur Ten'Up (PJA-86) : état, dernier passage, pages en échec, coupure manuelle. */
function TenupSection({ state, onToggle }: { state: TenupConnector; onToggle: () => void }) {
  const run = state.lastRun
  const label = !state.configured
    ? tr('plateforme.nonConfigure')
    : state.cut?.reason === 'AUTO'
      ? tr('plateforme.coupeAutomatiquement')
      : state.cut
        ? tr('plateforme.coupeMain')
        : tr('plateforme.actif')
  return (
    <>
      <H2>{tr('plateforme.connecteurTenUp')}</H2>
      <View style={styles.row}>
        <Status status={state.active ? 'attente' : 'retard'} label={label} />
        {state.cut ? (
          <Meta style={styles.grow}>
            {tr('plateforme.depuis', {
              at: when(state.cut.at),
              by: state.cut.by && state.cut.by !== 'system' ? ` · ${state.cut.by}` : '',
            })}
          </Meta>
        ) : null}
      </View>
      <Meta>
        {state.configured
          ? tr('plateforme.coupureAutomatiqueDelaFiches', {
              threshold: Math.round(state.threshold * 100),
            })
          : tr('plateforme.tenupConnectorEnabledEst')}
      </Meta>
      {run ? (
        <View>
          <StatRow
            title={tr('plateforme.dernierPassage')}
            value={when(run.startedAt)}
            detail={
              run.endedAt ? tr('plateforme.requetes', { requests: run.requests }) : tr('ja.cours')
            }
          />
          <StatRow
            title={tr('plateforme.fichesLues')}
            value={String(run.checked)}
            detail={tr('plateforme.enregistrees', { saved: run.saved })}
          />
          <StatRow
            title={tr('plateforme.tauxEchec')}
            value={`${Math.round(run.failureRate * 100)} %`}
            detail={tr('plateforme.fichesEchec', { failed: run.failed })}
            bar={{ value: Math.round(run.failureRate * 100), max: 100 }}
          />
        </View>
      ) : state.configured ? (
        <Meta>{tr('plateforme.aucunPassagePourInstant')}</Meta>
      ) : null}
      {state.failures.length ? (
        <View>
          <Meta>{tr('plateforme.pagesEchecDernierPassage')}</Meta>
          {state.failures.map((f) => (
            <Meta key={f.url}>
              {f.url} · {f.reason}
            </Meta>
          ))}
        </View>
      ) : null}
      {state.configured ? (
        <Button
          label={state.active ? tr('plateforme.couperConnecteur') : tr('plateforme.remettreMarche')}
          variant="contour"
          onPress={onToggle}
        />
      ) : null}
    </>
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
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  grow: { flex: 1, minWidth: 240 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { borderWidth: lines.ligne, borderColor: colors.encre, padding: 12, gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.encre },
  code: { minHeight: 180, fontFamily: fonts.mono, fontSize: 12, textAlignVertical: 'top' },
  tall: { minHeight: 320 },
})

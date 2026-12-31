import {
  ArrowLeft,
  Button,
  colors,
  Field,
  fonts,
  Header,
  Icon,
  Kicker,
  LinkRow,
  Meta,
  rules,
  Status,
  Title,
  useToastError,
} from '@padelja/design-system'
import {
  canEditEvents,
  STATUS_LABEL,
  TOURNAMENT_TRANSITIONS,
  type TournamentDetail,
  type TournamentLog,
  type TournamentStatus,
} from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { CancelOrPostpone } from '@/components/CancelOrPostpone'
import { FftRulesSettings } from '@/components/FftRulesSettings'
import { MatchCallSettings } from '@/components/MatchCallSettings'
import { ShareTournament } from '@/components/ShareTournament'
import { DeskBody, deskScreen, tournamentMenu, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { confirm } from '@/lib/confirm'
import { localeTag, tr } from '@/lib/i18n'
import { logLine } from '@/lib/tournamentLog'

const GENDER_LABEL = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const
const ORDER = Object.keys(STATUS_LABEL) as TournamentStatus[]

/** Fiche du tournoi : statut et prochaines étapes, épreuves, duplication, journal. */
export default function TournamentScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [t, setT] = useState<TournamentDetail | null>(null)
  const [log, setLog] = useState<TournamentLog[]>([])
  const [copyDate, setCopyDate] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useToastError()
  const params = { path: { tournamentId: id } }

  const load = useCallback(async () => {
    const [detail, journal] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId: id } } }),
      api.GET('/tournaments/{tournamentId}/log', { params: { path: { tournamentId: id } } }),
    ])
    if (!detail.data) return setError(errorMessage(detail.error))
    setT(detail.data)
    setLog(journal.data ?? [])
    const next = new Date(`${detail.data.startsOn}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 7)
    setCopyDate(next.toISOString().slice(0, 10))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function go(status: TournamentStatus) {
    const { error: failure } = await api.POST('/tournaments/{tournamentId}/status', {
      params,
      body: { status },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function removeEvent(eventId: string) {
    const { error: failure } = await api.DELETE('/tournaments/{tournamentId}/events/{eventId}', {
      params: { path: { tournamentId: id, eventId } },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function duplicate() {
    const { data, error: failure } = await api.POST('/tournaments/{tournamentId}/duplicate', {
      params,
      body: { startsOn: copyDate },
    })
    if (!data) return setError(errorMessage(failure))
    router.replace({ pathname: '/tournoi/[id]', params: { id: data.id } })
  }

  async function trash() {
    if (!t) return
    const players = t.status === 'DRAFT' ? '' : tr('tournoi.pairesInscritesSontDesistees')
    const ok = await confirm(
      tr('tournoi.supprimer', { name: t.name }),
      tr('tournoi.ilDisparaitToutSuite', { players }),
    )
    if (!ok) return
    const { error: failure } = await api.POST('/tournaments/{tournamentId}/trash', {
      params,
      body: { reason: reason.trim() },
    })
    if (failure) return setError(errorMessage(failure))
    router.replace({ pathname: '/tournois', params: { vue: 'corbeille', id } })
  }

  if (!t)
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.content}>
          <Meta>{error ?? tr('common.loading')}</Meta>
        </View>
      </SafeAreaView>
    )

  const transitions = TOURNAMENT_TRANSITIONS[t.status]
  const forward = transitions.filter((s) => ORDER.indexOf(s) > ORDER.indexOf(t.status))
  const back = transitions.filter((s) => ORDER.indexOf(s) < ORDER.indexOf(t.status))

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        {desktop ? null : (
          <View style={styles.mHead}>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace('/')}
              style={styles.mBackRow}
            >
              <Icon icon={ArrowLeft} size={15} color={colors.blanc} />
              <Text style={styles.mBack}>{tr('ja.tousTournois')}</Text>
            </Pressable>
            <Text style={styles.mTitle}>{t.name}</Text>
            <Text style={styles.mBack}>
              {tr('ja.code2', {
                name: tr.label(STATUS_LABEL[t.status]).toUpperCase(),
                code: t.code,
              })}
            </Text>
            <View style={styles.mShare}>
              <ShareTournament code={t.code} />
            </View>
          </View>
        )}
        {desktop ? null : (
          <View>
            <Text style={styles.mMenuTitle}>{tr('tournoi.menuTournoi')}</Text>
            {tournamentMenu(t.id, t.events[0]?.id, t.clubId, 'tournoi').map((g) => (
              <View key={g.label}>
                {g.label ? <Text style={styles.mGroup}>{g.label}</Text> : null}
                {g.items
                  .filter((i) => !i.selected)
                  .map((i) => (
                    <Pressable
                      key={i.label}
                      accessibilityRole="link"
                      onPress={() => router.push(i.href)}
                      style={styles.mItem}
                    >
                      <Text style={styles.mItemLabel}>{i.label}</Text>
                      <Text style={styles.mItemLabel}>→</Text>
                    </Pressable>
                  ))}
              </View>
            ))}
          </View>
        )}
        {desktop ? (
          <Header style={desktop && deskScreen.header}>
            <Kicker style={desktop && deskScreen.kicker}>
              {tr('tournoi.codeRegles', {
                endsOn: t.startsOn === t.endsOn ? t.startsOn : `${t.startsOn} → ${t.endsOn}`,
                code: t.code,
                rulesVersion: t.rulesVersion,
              })}
            </Kicker>
            <Title style={desktop && deskScreen.title}>{t.name.toUpperCase()}</Title>
          </Header>
        ) : null}
        <DeskBody desktop={desktop}>
          <Status
            status={
              t.status === 'IN_PROGRESS'
                ? 'direct'
                : t.status === 'CANCELLED'
                  ? 'forfait'
                  : 'appele'
            }
            label={tr.label(STATUS_LABEL[t.status]).toUpperCase()}
          />
          {forward.map((s) => (
            <Button key={s} label={tr.label(STATUS_LABEL[s])} arrow onPress={() => go(s)} />
          ))}
          {back.map((s) => (
            <Button
              key={s}
              label={tr('tournoi.revenir', { text: tr.label(STATUS_LABEL[s]) })}
              variant="discret"
              onPress={() => go(s)}
            />
          ))}

          <Text style={styles.section}>
            {tr('tournoi.epreuvesPairesMaxPistes', {
              maxTeams: t.events.reduce((n, e) => n + e.maxTeams, 0),
              n: t.courtIds.length,
              dayStartsAt: t.dayStartsAt,
              dayEndsAt: t.dayEndsAt,
            })}
          </Text>
          {t.events.map((e) => (
            <Pressable
              key={e.id}
              accessibilityRole="link"
              onPress={() =>
                router.push({ pathname: '/epreuve/[id]', params: { id: e.id, tournamentId: t.id } })
              }
              style={styles.row}
            >
              <Text style={styles.eventCode}>
                {tr.label(`${e.category} ${GENDER_LABEL[e.gender]}`)}
              </Text>
              <Meta style={styles.grow}>
                {e.cancelledAt ? `${tr('cancel.eventCancelled')} · ` : ''}
                {tr('tournoi.formatPairesPaires', {
                  ageGroup: e.ageGroup === 'SENIOR' ? '' : `${e.ageGroup} · `,
                  matchFormat: e.matchFormat,
                  maxTeams: e.maxTeams,
                  price: e.priceCents
                    ? ` · ${tr('ja.parJoueur', { price: tr.money(e.priceCents) })}`
                    : '',
                  suffix2: e.blockedSpots
                    ? tr('tournoi.bloquees', { blockedSpots: e.blockedSpots })
                    : '',
                })}
              </Meta>
              {canEditEvents(t.status) && t.events.length > 1 ? (
                <Button
                  label={tr('ja.retirer')}
                  variant="discret"
                  onPress={() => removeEvent(e.id)}
                />
              ) : null}
            </Pressable>
          ))}
          {!canEditEvents(t.status) && t.status !== 'CANCELLED' ? (
            <Meta>{tr('tournoi.tableauxPubliesEpreuvesNe')}</Meta>
          ) : null}

          <Text style={styles.section}>{tr('tournoi.moja')}</Text>
          <LinkRow
            title={tr('ja.tutoMoja')}
            detail={tr('tournoi.recupererInscritsTenUp')}
            onPress={() => router.push({ pathname: '/aide/moja', params: { tournamentId: t.id } })}
          />

          {/* Page publique, écran TV et affiche : « Partager » ; le reste est dans le menu du tournoi */}
          {t.status === 'CANCELLED' ? null : (
            <>
              <Text style={styles.section}>{tr('tournoi.appelMatchs')}</Text>
              <MatchCallSettings tournamentId={t.id} />
            </>
          )}

          <Text style={styles.section}>{tr('tournoi.reglesFft')}</Text>
          <FftRulesSettings tournamentId={t.id} />

          <Text style={styles.section}>{tr('tournoi.partager')}</Text>
          <View style={styles.inline}>
            <ShareTournament code={t.code} label={tr('tournoi.lienQrEcranTv')} />
          </View>

          <Text style={styles.section}>{tr('tournoi.dupliquer')}</Text>
          <Meta>{tr('tournoi.memesEpreuvesPistesHoraires')}</Meta>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label={tr('tournoi.nouvelleDateDebut')}
                value={copyDate}
                onChangeText={setCopyDate}
                placeholder={tr('ja.aaaaMmJj')}
              />
            </View>
            <Button label={tr('tournoi.dupliquer2')} variant="contour" onPress={duplicate} />
          </View>

          <CancelOrPostpone t={t} onChange={load} />

          <Text style={styles.section}>{tr('tournoi.supprimerTournoi')}</Text>
          <Meta>{tr('tournoi.ilDisparaitPagesPubliques')}</Meta>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label={tr('tournoi.motifMontreJoueurs')}
                value={reason}
                onChangeText={setReason}
                placeholder={tr('tournoi.travauxSurPistes3')}
              />
            </View>
            <Button
              label={tr('ja.supprimer')}
              variant="contour"
              disabled={reason.trim().length < 3}
              onPress={trash}
            />
          </View>

          <Text style={styles.section}>{tr('tournoi.journalActions')}</Text>
          {log.map((l) => (
            <View key={l.id} style={styles.logRow}>
              <Text style={styles.logTime}>
                {new Date(l.createdAt).toLocaleString(localeTag(), {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
              <Text style={styles.logText}>{logLine(l)}</Text>
            </View>
          ))}
          <BackButton label={tr('ja.accueil')} onPress={() => router.replace('/')} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  mHead: {
    backgroundColor: colors.piste,
    marginHorizontal: -20,
    marginTop: -20,
    padding: 16,
    gap: 4,
  },
  mShare: { alignItems: 'flex-start', marginTop: 8 },
  mBack: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  mBackRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mTitle: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 38,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  mMenuTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mGroup: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    marginTop: 12,
    marginBottom: 4,
  },
  mItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
  },
  mItemLabel: { fontFamily: fonts.monoMedium, fontSize: 15, color: colors.encre },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 16,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  eventCode: { fontFamily: fonts.display, fontSize: 28, color: colors.piste, minWidth: 96 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  logRow: {
    flexDirection: 'row',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
  logTime: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre, width: 100 },
  logText: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
})

import {
  Button,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import { type Convocations, type ConvocationTeam, convocationText } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import {
  type Column,
  CourtLabel,
  DeskButton,
  desk,
  TableHead,
  TableRow,
  Tag,
} from '@/components/Desk'
import { NotificationLogList } from '@/components/NotificationLog'
import { PageHeader, useDesktop, useTournamentDetail } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { useLive } from '@/lib/live'
import { openWhatsApp } from '@/lib/whatsapp'

const STATUS = {
  get NONE() {
    return tr('convocations.pasMatchProgramme')
  },
  get TODO() {
    return tr('convocations.convoquer')
  },
  get SENT() {
    return tr('convocations.envoyee')
  },
  get READ() {
    return tr('convocations.lue')
  },
  get STALE() {
    return tr('convocations.horaireChangeReConvoquer')
  },
  get CONFIRMED() {
    return tr('convocations.confirmee')
  },
  get DECLINED() {
    return tr('convocations.refusee')
  },
} as const
const CHANNELS = [
  { value: 'EMAIL', label: 'E-mail' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  {
    value: 'ONSITE',
    get label() {
      return tr('ja.direct')
    },
  },
  {
    value: 'PHONE',
    get label() {
      return tr('convocations.telephone')
    },
  },
] as const
type Edit = {
  status: 'PENDING' | 'CONFIRMED' | 'DECLINED'
  channel: (typeof CHANNELS)[number]['value']
  comment: string
}
/** Filtres (PJA-120) : sans réponse = envoyée ou lue sans confirmation. */
const FILTERS = {
  ALL: () => true,
  WAITING: (t: ConvocationTeam) => t.status === 'SENT' || t.status === 'READ',
  CONFIRMED: (t: ConvocationTeam) => t.status === 'CONFIRMED',
  DECLINED: (t: ConvocationTeam) => t.status === 'DECLINED',
  TODO: (t: ConvocationTeam) => t.status === 'TODO' || t.status === 'STALE',
}
const TAG = {
  get NONE() {
    return tr('convocations.sansMatch')
  },
  get TODO() {
    return tr('ja.envoyer')
  },
  get SENT() {
    return tr('convocations.envoyee')
  },
  get READ() {
    return tr('convocations.lue')
  },
  get STALE() {
    return tr('convocations.renvoyer')
  },
  get CONFIRMED() {
    return tr('convocations.confirmee')
  },
  get DECLINED() {
    return tr('convocations.refusee')
  },
} as const
const CONVOCATION_COLUMNS: Column[] = [
  {
    get label() {
      return tr('ja.paire')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('convocations.rdv')
    },
    width: 100,
  },
  {
    get label() {
      return tr('ja.piste2')
    },
    width: 90,
  },
  {
    get label() {
      return tr('convocations.message')
    },
    width: 140,
  },
]
const time = (iso: string) =>
  new Date(iso).toLocaleString(localeTag(), {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Convocations des paires à leur prochain match : e-mail groupé, WhatsApp par paire, accusé de lecture (id = tournoi). */
export default function ConvocationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [teams, setTeams] = useState<ConvocationTeam[]>([])
  const [sms, setSms] = useState<Convocations['sms'] | null>(null)
  const [, setError] = useToastError()
  const [, setInfo] = useToastSuccess()
  const [filter, setFilter] = useState<keyof typeof FILTERS>('ALL')
  const [edit, setEdit] = useState<(Edit & { teamId: string }) | null>(null)
  const desktop = useDesktop()
  const tournament = useTournamentDetail(desktop ? id : undefined)

  async function saveEdit() {
    if (!edit) return
    const { teamId, ...body } = edit
    const res = await api.PUT('/tournaments/{tournamentId}/convocations/teams/{teamId}', {
      params: { path: { tournamentId: id, teamId } },
      body,
    })
    if (res.data) {
      setTeams(res.data.teams)
      setEdit(null)
    } else setError(errorMessage(res.error))
  }

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setTeams(res.data.teams)
    setSms(res.data.sms)
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useLive(id, 'ja', load)

  async function send(teamIds: string[], channel: 'EMAIL' | 'SMS' | 'WHATSAPP') {
    const res = await api.POST('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
      body: { teamIds, channel },
    })
    if (!res.data) return setError(errorMessage(res.error))
    const first = res.data.sent[0]
    if (channel === 'WHATSAPP' && first) await openWhatsApp(first.phone, first.text)
    else if (channel === 'SMS')
      setInfo(
        tr('convocations.smsEnvoye', {
          sms: res.data.sent.reduce((n, s) => n + s.sms, 0),
          suffix:
            res.data.smsIssue === 'NO_CREDITS' ? tr('convocations.creditsSmsEpuisesReste') : '',
        }),
      )
    else
      setInfo(
        tr('convocations.eMailEnvoye', { emails: res.data.sent.reduce((n, s) => n + s.emails, 0) }),
      )
    load()
  }

  const pending = teams.filter((t) => t.status === 'TODO' || t.status === 'STALE')
  const todo = pending.filter((t) => t.emails.length)
  const todoSms = pending.filter((t) => t.phone)

  async function toggleCalls() {
    const res = await api.PUT('/tournaments/{tournamentId}/convocations/sms', {
      params: { path: { tournamentId: id } },
      body: { matchCalls: !sms?.matchCalls },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setSms(res.data.sms)
  }
  const declined = teams.filter((t) => t.status === 'DECLINED')
  const sorted = [...teams]
    .filter(FILTERS[filter])
    .sort((a, b) => (a.match?.scheduledAt ?? 'z').localeCompare(b.match?.scheduledAt ?? 'z'))

  const editForm = edit ? (
    <View style={styles.edit}>
      <Choices
        options={[
          { value: 'PENDING', label: tr('convocations.nonConfirmee') },
          { value: 'CONFIRMED', label: tr('convocations.confirmee') },
          { value: 'DECLINED', label: tr('convocations.refusee') },
        ]}
        value={edit.status}
        onChange={(status) => setEdit({ ...edit, status })}
      />
      <Choices
        options={[...CHANNELS]}
        value={edit.channel}
        onChange={(channel) => setEdit({ ...edit, channel })}
      />
      <Field
        label={tr('convocations.commentaire')}
        value={edit.comment}
        onChangeText={(comment) => setEdit({ ...edit, comment })}
      />
      <Button label={tr('common.save')} onPress={saveEdit} />
    </View>
  ) : null
  const startEdit = (t: ConvocationTeam) =>
    setEdit({
      teamId: t.teamId,
      status: t.status === 'CONFIRMED' || t.status === 'DECLINED' ? t.status : 'PENDING',
      channel: (t.channel === 'PUSH' ? 'EMAIL' : t.channel) ?? 'PHONE',
      comment: t.comment ?? '',
    })

  if (desktop) {
    const next = sorted.find((t) => t.match)?.match
    // Aperçu : la paire ouverte, sinon la prochaine à convoquer
    const sample =
      (edit && teams.find((t) => t.teamId === edit.teamId)) ??
      pending.find((t) => t.match) ??
      sorted.find((t) => t.match)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('convocations.confirmeesSansReponseEnvoyer', {
            n: teams.filter((t) => t.status === 'CONFIRMED').length,
            n2: teams.filter(FILTERS.WAITING).length,
            n3: pending.length,
            scheduledAt: next
              ? tr('convocations.prochainRdv', { scheduledAt: time(next.scheduledAt) })
              : '',
          })}
          title={tr('public.step.convocations')}
        />
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            <TableHead columns={CONVOCATION_COLUMNS} />
            {sorted.map((t) => (
              <View key={t.teamId}>
                <TableRow
                  columns={CONVOCATION_COLUMNS}
                  onPress={() =>
                    t.match ? (edit?.teamId === t.teamId ? setEdit(null) : startEdit(t)) : undefined
                  }
                >
                  <View>
                    <Text style={desk.pair} numberOfLines={1}>
                      {t.team}
                    </Text>
                    <Text style={desk.small}>
                      {tr.label(t.eventLabel)}
                      {t.match ? ` · ${tr.label(t.match.label)}` : ''}
                      {t.comment ? ` · ${t.comment}` : ''}
                    </Text>
                  </View>
                  <Text style={desk.score}>
                    {t.match
                      ? new Date(t.match.scheduledAt).toLocaleTimeString(localeTag(), {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </Text>
                  {t.match?.court ? (
                    <CourtLabel name={t.match.court} />
                  ) : (
                    <Text style={desk.small}>—</Text>
                  )}
                  <Tag
                    label={TAG[t.status]}
                    tone={
                      t.status === 'TODO' || t.status === 'STALE' || t.status === 'DECLINED'
                        ? 'late'
                        : t.status === 'READ' || t.status === 'CONFIRMED'
                          ? 'piste'
                          : 'ok'
                    }
                  />
                </TableRow>
                {edit?.teamId === t.teamId ? (
                  <View style={styles.deskEdit}>
                    <View style={styles.start}>
                      <DeskButton
                        label={tr('convocations.envoyerParWhatsapp')}
                        tone="contour"
                        onPress={() => send([t.teamId], 'WHATSAPP')}
                      />
                    </View>
                    {editForm}
                  </View>
                ) : null}
              </View>
            ))}
          </ScrollView>
          <View style={[desk.side, styles.sideBox]}>
            <ScrollView contentContainerStyle={[styles.sideContent, { padding: 28 }]}>
              <Text style={desk.h2}>{tr('convocations.message')}</Text>
              {sample?.match ? (
                <Text style={styles.message}>
                  {convocationText({
                    tournament: tournament?.name ?? '',
                    eventLabel: tr.label(sample.eventLabel),
                    ...sample.match,
                    url: `{${tr('ja.lien')}}`,
                  })}
                </Text>
              ) : (
                <Text style={desk.body}>{tr('convocations.aucunMatchPlanifieConvoquer')}</Text>
              )}
              <Text style={desk.body}>
                {tr('convocations.exemplePourChaquePaire', {
                  paire: sample?.team ?? tr('convocations.paire'),
                })}
              </Text>
              <Text style={[desk.h2, styles.gapTop]}>{tr('convocations.filtrer')}</Text>
              <Choices
                options={[
                  { value: 'ALL', label: tr('ja.toutes') },
                  { value: 'WAITING', label: tr('convocations.sansReponse') },
                  { value: 'CONFIRMED', label: tr('convocations.confirmees') },
                  { value: 'DECLINED', label: tr('convocations.refusees') },
                  { value: 'TODO', label: tr('convocations.convoquer') },
                ]}
                value={filter}
                onChange={setFilter}
              />
              {declined.map((t) => (
                <View key={`refus-${t.teamId}`} style={styles.alert}>
                  <ErrorText style={styles.grow}>
                    {tr('convocations.nePeutPasJouer', {
                      team: t.team,
                      scheduledAt: t.match ? time(t.match.scheduledAt) : '',
                      comment: t.comment ? ` · ${t.comment}` : '',
                    })}
                  </ErrorText>
                  <DeskButton
                    label={tr('convocations.reprogrammer')}
                    tone="contour"
                    onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
                  />
                </View>
              ))}
              {sms ? (
                <Text style={desk.body}>
                  {`${tr.n('convocations.smsCredit', sms.credits)} · ${tr.n('convocations.envoye', sms.sent)} (${tr.n('convocations.recu', sms.delivered)}${sms.failed ? tr('convocations.echec', { failed: sms.failed }) : ''})`}
                </Text>
              ) : null}
              {sms ? (
                <Text style={[desk.label, styles.link]} onPress={toggleCalls}>
                  {tr('convocations.appelSmsLancement', {
                    state: sms.matchCalls ? tr('ja.oui') : tr('ja.non'),
                  })}
                </Text>
              ) : null}
              <View style={styles.sideActions}>
                <DeskButton
                  label={tr('convocations.envoyerParEMail', { n: todo.length })}
                  tone="piste"
                  disabled={!todo.length}
                  onPress={() =>
                    send(
                      todo.map((t) => t.teamId),
                      'EMAIL',
                    )
                  }
                />
                <DeskButton
                  label={tr('convocations.envoyerParSms', { n: todoSms.length })}
                  tone="contour"
                  disabled={!todoSms.length || !sms?.credits}
                  onPress={() =>
                    send(
                      todoSms.map((t) => t.teamId),
                      'SMS',
                    )
                  }
                />
              </View>
              <NotificationLogList tournamentId={id} refresh={teams} />
            </ScrollView>
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>
            {tr('convocations.confirmeesSansReponseRefusees', {
              n: teams.filter((t) => t.status === 'CONFIRMED').length,
              n2: teams.filter(FILTERS.WAITING).length,
              n3: declined.length,
              n4: teams.filter((t) => t.status === 'READ').length,
              n5: teams.filter((t) => t.status === 'SENT').length,
              n6: teams.filter((t) => t.status === 'TODO' || t.status === 'STALE').length,
            })}
          </Kicker>
          <Title>{tr('public.step.convocations')}</Title>
        </Header>
        <Button
          label={tr.n('convocations.convoquerParEMail', todo.length)}
          onPress={() =>
            send(
              todo.map((t) => t.teamId),
              'EMAIL',
            )
          }
          disabled={!todo.length}
        />
        <Button
          label={tr.n('convocations.convoquerParSmsPaire', todoSms.length)}
          variant="contour"
          onPress={() =>
            send(
              todoSms.map((t) => t.teamId),
              'SMS',
            )
          }
          disabled={!todoSms.length || !sms?.credits}
        />
        {sms ? (
          <View style={styles.smsRow}>
            <Meta style={styles.grow}>
              {`${tr.n('convocations.smsCreditRestant', sms.credits)} · ${tr.n('convocations.envoyePourCeTournoi', sms.sent)} (${tr.n('convocations.recu', sms.delivered)}${sms.failed ? tr('convocations.echec', { failed: sms.failed }) : ''})`}
            </Meta>
            <Button
              label={
                sms.matchCalls
                  ? tr('convocations.appelSmsLancementOui')
                  : tr('convocations.appelSmsLancementNon')
              }
              variant="discret"
              onPress={toggleCalls}
            />
          </View>
        ) : null}
        {declined.map((t) => (
          <View key={`refus-${t.teamId}`} style={styles.alert}>
            <ErrorText style={styles.grow}>
              {tr('convocations.nePeutPasJouer', {
                team: t.team,
                scheduledAt: t.match ? time(t.match.scheduledAt) : '',
                comment: t.comment ? ` · ${t.comment}` : '',
              })}
            </ErrorText>
            <Button
              label={tr('convocations.reprogrammer')}
              variant="contour"
              onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
            />
          </View>
        ))}
        <Choices
          options={[
            { value: 'ALL', label: tr('ja.toutes') },
            { value: 'WAITING', label: tr('convocations.sansReponse') },
            { value: 'CONFIRMED', label: tr('convocations.confirmees') },
            { value: 'DECLINED', label: tr('convocations.refusees') },
            { value: 'TODO', label: tr('convocations.convoquer') },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {sorted.map((t) => (
          <View key={t.teamId} style={styles.row}>
            <View style={styles.grow}>
              <Text style={styles.label}>
                {tr.label(t.eventLabel)} · {t.team}
              </Text>
              {t.match ? (
                <Meta>
                  {time(t.match.scheduledAt)} · {tr.label(t.match.court) || tr('public.courtTbd')} ·{' '}
                  {tr.label(t.match.label)}
                  {t.match.opponent
                    ? tr('convocations.contre', { opponent: t.match.opponent })
                    : ''}
                </Meta>
              ) : null}
              <Text
                style={t.status === 'STALE' || t.status === 'TODO' ? styles.error : styles.meta}
              >
                {STATUS[t.status]}
                {t.channel
                  ? ` · ${CHANNELS.find((c) => c.value === t.channel)?.label ?? t.channel}`
                  : ''}
                {t.comment ? ` · ${t.comment}` : ''}
                {t.status === 'TODO' && !t.emails.length ? tr('convocations.pasEMail') : ''}
              </Text>
              {edit?.teamId === t.teamId ? editForm : null}
            </View>
            {t.match && edit?.teamId !== t.teamId ? (
              <Button
                label={tr('ja.statut')}
                variant="discret"
                onPress={() =>
                  setEdit({
                    teamId: t.teamId,
                    status:
                      t.status === 'CONFIRMED' || t.status === 'DECLINED' ? t.status : 'PENDING',
                    channel: (t.channel === 'PUSH' ? 'EMAIL' : t.channel) ?? 'PHONE',
                    comment: t.comment ?? '',
                  })
                }
              />
            ) : null}
            {t.match ? (
              <Button
                label={tr('share.whatsapp')}
                variant="contour"
                onPress={() => send([t.teamId], 'WHATSAPP')}
              />
            ) : null}
          </View>
        ))}
        <NotificationLogList tournamentId={id} refresh={teams} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  message: {
    fontFamily: fonts.mono,
    fontSize: 14,
    lineHeight: 22,
    color: colors.encre,
    backgroundColor: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.encre,
    padding: 16,
  },
  gapTop: { marginTop: 16 },
  start: { alignItems: 'flex-start' },
  deskEdit: {
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: colors.encre,
  },
  sideContent: { gap: 16 },
  sideBox: { padding: 0, overflow: 'hidden' },
  sideActions: { gap: 10, marginTop: 12 },
  link: { textDecorationLine: 'underline' },
  alert: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.alerte,
    padding: 8,
  },
  edit: { gap: 8, paddingTop: 8 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  grow: { flex: 1, gap: 2 },
  smsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.grisFond,
    paddingVertical: 8,
  },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

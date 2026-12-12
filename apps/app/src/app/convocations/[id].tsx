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
import { PageHeader, useDesktop, useTournamentDetail } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'
import { openWhatsApp } from '@/lib/whatsapp'

const STATUS = {
  NONE: 'Pas de match programmé',
  TODO: 'À convoquer',
  SENT: 'Envoyée',
  READ: 'Lue',
  STALE: 'Horaire changé : à re-convoquer',
  CONFIRMED: 'Confirmée',
  DECLINED: 'Refusée',
} as const
const CHANNELS = [
  { value: 'EMAIL', label: 'E-mail' },
  { value: 'SMS', label: 'SMS' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'ONSITE', label: 'En direct' },
  { value: 'PHONE', label: 'Téléphone' },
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
  NONE: 'Sans match',
  TODO: 'À envoyer',
  SENT: 'Envoyée',
  READ: 'Lue',
  STALE: 'À renvoyer',
  CONFIRMED: 'Confirmée',
  DECLINED: 'Refusée',
} as const
const CONVOCATION_COLUMNS: Column[] = [
  { label: 'Paire', flex: 1 },
  { label: 'Rdv', width: 100 },
  { label: 'Piste', width: 90 },
  { label: 'Message', width: 140 },
]
const time = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** Convocations des paires à leur prochain match : e-mail groupé, WhatsApp par paire, accusé de lecture (id = tournoi). */
export default function ConvocationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [teams, setTeams] = useState<ConvocationTeam[]>([])
  const [sms, setSms] = useState<Convocations['sms'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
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
        `${res.data.sent.reduce((n, s) => n + s.sms, 0)} SMS envoyé(s)${res.data.smsIssue === 'NO_CREDITS' ? ' · crédits SMS épuisés, le reste n’est pas parti' : ''}`,
      )
    else setInfo(`${res.data.sent.reduce((n, s) => n + s.emails, 0)} e-mail(s) envoyé(s)`)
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
          { value: 'PENDING', label: 'Non confirmée' },
          { value: 'CONFIRMED', label: 'Confirmée' },
          { value: 'DECLINED', label: 'Refusée' },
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
        label="Commentaire"
        value={edit.comment}
        onChangeText={(comment) => setEdit({ ...edit, comment })}
      />
      <Button label="Enregistrer" onPress={saveEdit} />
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
          kicker={`${teams.filter((t) => t.status === 'CONFIRMED').length} confirmées · ${
            teams.filter(FILTERS.WAITING).length
          } sans réponse · ${pending.length} à envoyer${next ? ` · prochain rdv ${time(next.scheduledAt)}` : ''}`}
          title="Convocations"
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
                      {t.eventLabel}
                      {t.match ? ` · ${t.match.label}` : ''}
                      {t.comment ? ` · ${t.comment}` : ''}
                    </Text>
                  </View>
                  <Text style={desk.score}>
                    {t.match
                      ? new Date(t.match.scheduledAt).toLocaleTimeString('fr-FR', {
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
                        label="Envoyer par WhatsApp"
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
              <Text style={desk.h2}>Message</Text>
              {sample?.match ? (
                <Text style={styles.message}>
                  {convocationText({
                    tournament: tournament?.name ?? '',
                    eventLabel: sample.eventLabel,
                    ...sample.match,
                    url: '{lien}',
                  })}
                </Text>
              ) : (
                <Text style={desk.body}>Aucun match planifié à convoquer.</Text>
              )}
              <Text style={desk.body}>
                Exemple pour {sample?.team ?? 'une paire'}. Chaque paire reçoit son heure, sa piste
                et son adversaire, avec un lien pour confirmer.
              </Text>
              <Text style={[desk.h2, styles.gapTop]}>Filtrer</Text>
              <Choices
                options={[
                  { value: 'ALL', label: 'Toutes' },
                  { value: 'WAITING', label: 'Sans réponse' },
                  { value: 'CONFIRMED', label: 'Confirmées' },
                  { value: 'DECLINED', label: 'Refusées' },
                  { value: 'TODO', label: 'À convoquer' },
                ]}
                value={filter}
                onChange={setFilter}
              />
              {declined.map((t) => (
                <View key={`refus-${t.teamId}`} style={styles.alert}>
                  <ErrorText style={styles.grow}>
                    {t.team} ne peut pas jouer {t.match ? time(t.match.scheduledAt) : ''}
                    {t.comment ? ` · ${t.comment}` : ''}
                  </ErrorText>
                  <DeskButton
                    label="Reprogrammer"
                    tone="contour"
                    onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
                  />
                </View>
              ))}
              {sms ? (
                <Text style={desk.body}>
                  SMS : {sms.credits} crédit{sms.credits > 1 ? 's' : ''} · {sms.sent} envoyé
                  {sms.sent > 1 ? 's' : ''} ({sms.delivered} reçu{sms.delivered > 1 ? 's' : ''}
                  {sms.failed ? `, ${sms.failed} en échec` : ''})
                </Text>
              ) : null}
              {sms ? (
                <Text style={[desk.label, styles.link]} onPress={toggleCalls}>
                  Appel SMS au lancement : {sms.matchCalls ? 'oui' : 'non'}
                </Text>
              ) : null}
              {error ? <ErrorText>{error}</ErrorText> : null}
              {info ? <Text style={desk.body}>{info}</Text> : null}
              <View style={styles.sideActions}>
                <DeskButton
                  label={`Envoyer par e-mail (${todo.length}) →`}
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
                  label={`Envoyer par SMS (${todoSms.length})`}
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
            {teams.filter((t) => t.status === 'CONFIRMED').length} CONFIRMÉES ·{' '}
            {teams.filter(FILTERS.WAITING).length} SANS RÉPONSE · {declined.length} REFUSÉES ·{' '}
            {teams.filter((t) => t.status === 'READ').length} LUES ·{' '}
            {teams.filter((t) => t.status === 'SENT').length} ENVOYÉES ·{' '}
            {teams.filter((t) => t.status === 'TODO' || t.status === 'STALE').length} À FAIRE
          </Kicker>
          <Title>Convocations</Title>
        </Header>
        <Button
          label={`Convoquer par e-mail (${todo.length} paire${todo.length > 1 ? 's' : ''})`}
          onPress={() =>
            send(
              todo.map((t) => t.teamId),
              'EMAIL',
            )
          }
          disabled={!todo.length}
        />
        <Button
          label={`Convoquer par SMS (${todoSms.length} paire${todoSms.length > 1 ? 's' : ''})`}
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
              SMS : {sms.credits} crédit{sms.credits > 1 ? 's' : ''} restant
              {sms.credits > 1 ? 's' : ''} · {sms.sent} envoyé{sms.sent > 1 ? 's' : ''} pour ce
              tournoi ({sms.delivered} reçu{sms.delivered > 1 ? 's' : ''}
              {sms.failed ? `, ${sms.failed} en échec` : ''})
            </Meta>
            <Button
              label={
                sms.matchCalls ? 'Appel SMS au lancement : oui' : 'Appel SMS au lancement : non'
              }
              variant="discret"
              onPress={toggleCalls}
            />
          </View>
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
        {info ? <Meta>{info}</Meta> : null}
        {declined.map((t) => (
          <View key={`refus-${t.teamId}`} style={styles.alert}>
            <ErrorText style={styles.grow}>
              {t.team} ne peut pas jouer {t.match ? time(t.match.scheduledAt) : ''}
              {t.comment ? ` · ${t.comment}` : ''}
            </ErrorText>
            <Button
              label="Reprogrammer"
              variant="contour"
              onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
            />
          </View>
        ))}
        <Choices
          options={[
            { value: 'ALL', label: 'Toutes' },
            { value: 'WAITING', label: 'Sans réponse' },
            { value: 'CONFIRMED', label: 'Confirmées' },
            { value: 'DECLINED', label: 'Refusées' },
            { value: 'TODO', label: 'À convoquer' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {sorted.map((t) => (
          <View key={t.teamId} style={styles.row}>
            <View style={styles.grow}>
              <Text style={styles.label}>
                {t.eventLabel} · {t.team}
              </Text>
              {t.match ? (
                <Meta>
                  {time(t.match.scheduledAt)} · {t.match.court ?? 'piste à définir'} ·{' '}
                  {t.match.label}
                  {t.match.opponent ? ` contre ${t.match.opponent}` : ''}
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
                {t.status === 'TODO' && !t.emails.length ? ' · pas d’e-mail' : ''}
              </Text>
              {edit?.teamId === t.teamId ? editForm : null}
            </View>
            {t.match && edit?.teamId !== t.teamId ? (
              <Button
                label="Statut"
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
                label="WhatsApp"
                variant="contour"
                onPress={() => send([t.teamId], 'WHATSAPP')}
              />
            ) : null}
          </View>
        ))}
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

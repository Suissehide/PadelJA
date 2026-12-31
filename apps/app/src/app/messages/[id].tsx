import {
  Button,
  Checkbox,
  Choices,
  colors,
  ErrorText,
  Field,
  FieldLabel,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import {
  type BannerDuration,
  type MessageChannel,
  type MessageKind,
  type MessagesView,
  messageComplete,
  messageScope,
  messageSmsLength,
  messageText,
  messageTitle,
  type PublicMessage,
  SMS_MAX,
  type TournamentMessage,
} from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskSide, desk } from '@/components/Desk'
import { MessageBanner } from '@/components/MessageBanner'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { getLocale, hourMinute, localeTag, tr, useT } from '@/lib/i18n'
import { useLive } from '@/lib/live'

type Audience = MessagesView['audiences'][number]
const KINDS: MessageKind[] = ['DELAY', 'RAIN', 'VENUE', 'FREE']
const DELAYS = [15, 30, 45, 60, 90, 120]
/** Durée proposée du bandeau : un retard se résorbe, un changement de lieu vaut jusqu'au bout. */
const BANNER_FOR: Record<MessageKind, BannerDuration> = {
  DELAY: 'HOURS',
  RAIN: 'DAY',
  VENUE: 'TOURNAMENT',
  FREE: 'DAY',
}
/** Les SMS coûtent des crédits : à cocher à chaque envoi. */
const DEFAULT_CHANNELS: MessageChannel[] = ['EMAIL', 'PUSH', 'BANNER']
const newRef = () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
const keyOf = (a: Audience) => `${a.audience}:${a.eventId ?? a.slotAt ?? ''}`
const when = (iso: string) =>
  new Date(iso).toLocaleString(localeTag(), {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Prévenir les joueurs (PJA-124) : retard, pluie, changement de lieu ou texte libre, à tout ou partie du tournoi. */
export default function MessagesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const desktop = useDesktop()
  const [view, setView] = useState<MessagesView | null>(null)
  const [kind, setKind] = useState<MessageKind | null>(null)
  const [minutes, setMinutes] = useState(30)
  const [place, setPlace] = useState('')
  const [text, setText] = useState('')
  const [target, setTarget] = useState('ALL:')
  const [channels, setChannels] = useState(DEFAULT_CHANNELS)
  const [bannerFor, setBannerFor] = useState<BannerDuration>('DAY')
  const [clientRef, setClientRef] = useState(newRef)
  const [sending, setSending] = useState(false)
  const [, setError] = useToastError()
  const [, setInfo] = useToastSuccess()

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/messages', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setView(res.data)
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useLive(id, 'ja', load)

  const to = view?.audiences.find((a) => keyOf(a) === target) ?? view?.audiences[0]
  const draft = kind
    ? {
        kind,
        minutes: kind === 'DELAY' ? minutes : null,
        place: kind === 'VENUE' ? place : null,
        text,
      }
    : null
  const smsLength = view && draft ? messageSmsLength(view.tournament, draft) : 0
  const tooLong = smsLength > SMS_MAX
  // Ce qui partira vraiment : un moyen coché sans destinataire ne compte pas
  const reach = {
    EMAIL: to?.emails ?? 0,
    SMS: to?.sms ?? 0,
    PUSH: to?.devices ?? 0,
    BANNER: view?.published ? 1 : 0,
  }
  const active = channels.filter((c) => reach[c] > 0)
  const ready =
    !!draft && messageComplete(draft) && active.length > 0 && !(active.includes('SMS') && tooLong)

  const toggle = (c: MessageChannel) =>
    setChannels((list) => (list.includes(c) ? list.filter((x) => x !== c) : [...list, c]))
  const choose = (k: MessageKind) => {
    setKind(k)
    setBannerFor(BANNER_FOR[k])
  }

  async function send() {
    if (!draft || !to || sending) return
    setSending(true)
    const res = await api
      .POST('/tournaments/{tournamentId}/messages', {
        params: { path: { tournamentId: id } },
        body: {
          ...draft,
          audience: to.audience,
          eventId: to.eventId,
          slotAt: to.slotAt,
          channels: active,
          bannerFor,
          clientRef,
        },
      })
      // Réseau coupé : la même référence est gardée, un nouvel essai n'enverra pas deux fois
      .catch(() => ({ data: undefined, error: undefined }))
    setSending(false)
    if (!res.data) return setError(errorMessage(res.error))
    setView(res.data)
    setInfo(tr.n('messages.parti', to.pairs))
    setKind(null)
    setText('')
    setPlace('')
    setTarget('ALL:')
    setChannels(DEFAULT_CHANNELS)
    setClientRef(newRef())
  }

  async function removeBanner(messageId: string) {
    const res = await api.DELETE('/tournaments/{tournamentId}/messages/{messageId}/banner', {
      params: { path: { tournamentId: id, messageId } },
    })
    if (res.data) setView(res.data)
    else setError(errorMessage(res.error))
  }

  const audienceLabel = (a: Audience) =>
    `${a.audience === 'ALL' ? tr('messages.toutTournoi') : (messageScope(a, getLocale()) ?? '')} (${a.pairs})`
  const groups = view?.audiences.filter((a) => a.audience !== 'SLOT') ?? []
  const slots = view?.audiences.filter((a) => a.audience === 'SLOT') ?? []

  const form = (
    <View style={styles.form}>
      <View style={styles.group}>
        <FieldLabel>{tr('messages.quoi')}</FieldLabel>
        <Choices
          size="petit"
          options={KINDS.map((k) => ({
            value: k,
            label: k === 'FREE' ? tr('messages.texteLibre') : messageTitle(k, getLocale()),
          }))}
          value={kind}
          onChange={choose}
        />
      </View>
      {kind === 'DELAY' ? (
        <View style={styles.group}>
          <FieldLabel>{tr('messages.dureeRetard')}</FieldLabel>
          <Choices
            size="petit"
            options={DELAYS.map((n) => ({ value: String(n), label: `${n} min` }))}
            value={String(minutes)}
            onChange={(v) => setMinutes(Number(v))}
          />
        </View>
      ) : null}
      {kind === 'VENUE' ? (
        <Field
          label={tr('messages.nouveauLieu')}
          value={place}
          onChangeText={setPlace}
          maxLength={80}
          placeholder={tr('messages.exempleLieu')}
        />
      ) : null}
      {kind ? (
        <Field
          label={kind === 'FREE' ? tr('messages.tonMessage') : tr('messages.precision')}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={500}
          hint={kind === 'FREE' ? tr('messages.nonTraduit') : tr('messages.modeleTraduit')}
        />
      ) : null}

      <View style={styles.group}>
        <FieldLabel>{tr('messages.aQui')}</FieldLabel>
        <Choices
          size="petit"
          options={groups.map((a) => ({ value: keyOf(a), label: audienceLabel(a) }))}
          value={to ? keyOf(to) : null}
          onChange={setTarget}
        />
      </View>
      {slots.length ? (
        <View style={styles.group}>
          <FieldLabel>{tr('messages.ouCreneau')}</FieldLabel>
          <Choices
            size="petit"
            options={slots.map((a) => ({
              value: keyOf(a),
              label: `${when(a.slotAt ?? '')} (${a.pairs})`,
            }))}
            value={to ? keyOf(to) : null}
            onChange={setTarget}
          />
        </View>
      ) : null}

      <View style={styles.group}>
        <FieldLabel>{tr('messages.comment')}</FieldLabel>
        <Checkbox
          checked={channels.includes('EMAIL')}
          onChange={() => toggle('EMAIL')}
          label={tr('messages.eMail')}
          detail={tr.n('messages.adresse', reach.EMAIL)}
        />
        <Checkbox
          checked={channels.includes('PUSH')}
          onChange={() => toggle('PUSH')}
          label={tr('messages.notification')}
          detail={tr.n('messages.telephone', reach.PUSH)}
        />
        <Checkbox
          checked={channels.includes('SMS')}
          onChange={() => toggle('SMS')}
          label={tr('messages.sms')}
          detail={`${tr.n('messages.coutSms', reach.SMS)} · ${tr.n('messages.solde', view?.credits ?? 0)}`}
        />
        {channels.includes('SMS') && view && reach.SMS > view.credits ? (
          <ErrorText>{tr.n('messages.creditsManquants', reach.SMS - view.credits)}</ErrorText>
        ) : null}
        {channels.includes('SMS') && tooLong ? (
          <ErrorText>{tr('messages.smsTropLong', { n: smsLength, max: SMS_MAX })}</ErrorText>
        ) : null}
        <Checkbox
          checked={channels.includes('BANNER')}
          onChange={() => toggle('BANNER')}
          label={tr('messages.bandeau')}
          detail={view?.published ? tr('messages.bandeauDetail') : tr('messages.brouillon')}
        />
        {active.includes('BANNER') ? (
          <Choices
            size="petit"
            options={[
              { value: 'HOURS', label: tr('messages.deuxHeures') },
              { value: 'DAY', label: tr('messages.finJournee') },
              { value: 'TOURNAMENT', label: tr('messages.finTournoi') },
            ]}
            value={bannerFor}
            onChange={setBannerFor}
          />
        ) : null}
      </View>
    </View>
  )

  const preview: PublicMessage | null =
    draft && to
      ? {
          ...draft,
          id: 'apercu',
          audience: to.audience,
          eventLabel: to.eventLabel,
          slotAt: to.slotAt,
          createdAt: new Date().toISOString(),
        }
      : null
  const summary = (
    <View style={styles.group}>
      <Text style={desk.h2}>{tr('messages.apercu')}</Text>
      {preview ? <MessageBanner message={preview} /> : <Meta>{tr('messages.choisis')}</Meta>}
      {draft && active.includes('SMS') ? (
        <Text style={styles.cost}>
          {tr.n('messages.credits', Math.min(reach.SMS, view?.credits ?? 0))}
        </Text>
      ) : null}
      <Button
        label={
          sending
            ? tr('messages.envoiEnCours')
            : active.some((c) => c !== 'BANNER')
              ? tr.n('messages.prevenir', to?.pairs ?? 0)
              : tr('messages.afficherBandeau')
        }
        onPress={send}
        disabled={!ready || sending}
      />
    </View>
  )
  const history = (
    <View style={styles.group}>
      <Text style={desk.h2}>{tr('messages.dejaEnvoyes')}</Text>
      {view && !view.messages.length ? <Meta>{tr('messages.aucun')}</Meta> : null}
      {view?.messages.map((m) => (
        <Sent key={m.id} message={m} onRemove={() => removeBanner(m.id)} />
      ))}
    </View>
  )

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={tr('messages.surtitre')} title={tr('ja.prevenirJoueurs')} />
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskForm}>
            {form}
          </ScrollView>
          <DeskSide>
            {summary}
            {history}
          </DeskSide>
        </View>
      </View>
    )
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('messages.surtitre')}</Kicker>
          <Title>{tr('ja.prevenirJoueurs')}</Title>
        </Header>
        {form}
        {summary}
        {history}
      </ScrollView>
    </SafeAreaView>
  )
}

/** Message déjà envoyé : à qui, par quels moyens, et retrait du bandeau tant qu'il est affiché. */
function Sent({ message: m, onRemove }: { message: TournamentMessage; onRemove: () => void }) {
  const t = useT()
  const counts = [
    m.channels.includes('EMAIL') && tr.n('messages.nEmails', m.emails),
    m.channels.includes('SMS') && tr.n('messages.nSms', m.sms),
    m.channels.includes('PUSH') && tr.n('messages.nNotifications', m.pushes),
    m.failures > 0 && tr.n('messages.nEchecs', m.failures),
  ].filter(Boolean)
  return (
    <View style={styles.sent}>
      <Meta>
        {[
          `${new Date(m.createdAt).toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit' })} ${hourMinute(t, m.createdAt)}`,
          m.author,
          messageScope(m, t.locale) ?? tr('messages.toutTournoi'),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Meta>
      <Text style={styles.sentText}>{messageText(m, t.locale)}</Text>
      <Meta>
        {[m.sentAt ? null : tr('messages.envoiEnCours'), ...counts].filter(Boolean).join(' · ')}
      </Meta>
      {m.smsIssue ? <ErrorText>{tr('messages.creditsEpuises')}</ErrorText> : null}
      {m.bannerOn ? (
        <View style={styles.start}>
          <Button label={tr('messages.retirerBandeau')} variant="contour" onPress={onRemove} />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 24, maxWidth: 820, width: '100%', alignSelf: 'center' },
  deskForm: { padding: 32, maxWidth: 880 },
  form: { gap: 24 },
  group: { gap: 10 },
  start: { alignItems: 'flex-start' },
  cost: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  sent: { gap: 6, borderTopWidth: rules.ligne, borderColor: colors.encre, paddingVertical: 12 },
  sentText: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20, color: colors.encre },
})

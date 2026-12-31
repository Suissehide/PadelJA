import { Button, colors, Meta, rules, SectionTitle } from '@padelja/design-system'
import type { NotificationLog } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { desk } from '@/components/Desk'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'

const SHOWN = 6
type Entry = NotificationLog[number]
type Delivery = Entry['deliveries'][number]
const CHANNEL = { PUSH: 'notifLog.push', EMAIL: 'notifLog.email', SMS: 'notifLog.sms' } as const

function outcome(d: Delivery) {
  if (d.channel === 'NONE')
    return tr(
      d.status === 'OPTED_OUT'
        ? 'notifLog.coupe'
        : d.status === 'NO_DEVICE'
          ? 'notifLog.sansAppareil'
          : 'notifLog.injoignable',
    )
  const canal = tr(CHANNEL[d.channel])
  return d.status === 'SENT' ? canal : tr('notifLog.echec', { canal })
}

/** « Julien MARTIN, Marc PETIT : notification, e-mail » : une ligne par issue. */
function lines({ team, deliveries }: Entry) {
  // Joueurs qui suivaient l'épreuve sans y être inscrits : un nombre, pas de noms
  if (!team) {
    const n = new Map<string, number>()
    for (const d of deliveries) n.set(outcome(d), (n.get(outcome(d)) ?? 0) + 1)
    return [...n].map(([how, count]) => `${count} × ${how}`)
  }
  const byPerson = new Map<string, Set<string>>()
  for (const d of deliveries) {
    const who = d.recipient ?? tr(d.channel === 'PUSH' ? 'notifLog.appareil' : 'notifLog.contact')
    byPerson.set(who, (byPerson.get(who) ?? new Set()).add(outcome(d)))
  }
  const byOutcome = new Map<string, string[]>()
  for (const [who, how] of byPerson) {
    const text = [...how].join(', ')
    byOutcome.set(text, [...(byOutcome.get(text) ?? []), who])
  }
  return [...byOutcome].map(([how, who]) => `${who.join(', ')} : ${how}`)
}

/** Journal des envois aux joueurs (PJA-141) : qui a été prévenu, par quel canal. Relu quand `refresh` change. */
export function NotificationLogList({
  tournamentId,
  refresh,
}: {
  tournamentId: string
  refresh?: unknown
}) {
  const [log, setLog] = useState<NotificationLog | null>(null)
  const [all, setAll] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` relit le journal après un envoi
  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}/notifications', { params: { path: { tournamentId } } })
      .then(({ data }) => setLog(data ?? null))
  }, [tournamentId, refresh])

  if (!log) return null
  return (
    <View style={styles.list}>
      <SectionTitle>{tr('notifLog.titre')}</SectionTitle>
      {log.length ? null : <Meta>{tr('notifLog.vide')}</Meta>}
      {(all ? log : log.slice(0, SHOWN)).map((n) => (
        <View key={n.id} style={styles.entry}>
          <Meta>
            {tr.date(n.at, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} ·{' '}
            {tr(`notifLog.kind.${n.kind}`)}
            {n.team ? ` · ${n.team}` : ''}
          </Meta>
          {lines(n).map((line) => (
            <Meta key={line} style={desk.body}>
              {line}
            </Meta>
          ))}
        </View>
      ))}
      {!all && log.length > SHOWN ? (
        <Button
          label={tr('notifLog.toutVoir', { n: log.length })}
          variant="discret"
          onPress={() => setAll(true)}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 8, marginTop: 16 },
  entry: { gap: 2, paddingBottom: 8, borderBottomWidth: rules.ligne, borderColor: colors.encre },
})

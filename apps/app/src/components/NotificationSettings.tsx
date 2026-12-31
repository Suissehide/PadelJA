import {
  Button,
  colors,
  Meta,
  rules,
  Switch,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import {
  DEFAULT_NOTIFICATION_PREFS,
  type MyNotifications,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPES,
  type NotificationPrefs,
  type NotificationType,
} from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'
import {
  accountPushOn,
  pushSupport,
  subscribeAccountPush,
  unsubscribeAccountPush,
} from '@/lib/push'

const NONE = { push: false, email: false, sms: false }

/**
 * Réglages des notifications du joueur (PJA-141) : cet appareil, puis chaque type et ses canaux. Tout
 * s'enregistre au geste. Un type coupé n'envoie plus rien, sur aucun canal.
 */
export function NotificationSettings() {
  const t = useT()
  const [s, setS] = useState<MyNotifications | null>(null)
  const [device, setDevice] = useState(false)
  const [busy, setBusy] = useState(false)
  const [, setError] = useToastError()
  const [, setMessage] = useToastSuccess()
  const support = pushSupport()

  useEffect(() => {
    api.GET('/me/notifications').then(({ data }) => setS(data ?? null))
    accountPushOn().then(setDevice)
  }, [])

  async function toggleDevice(on: boolean) {
    setBusy(true)
    const problem = on ? await subscribeAccountPush() : await unsubscribeAccountPush()
    setBusy(false)
    if (problem) return setError(problem)
    setDevice(on)
    setMessage(t(on ? 'notif.deviceOn' : 'notif.deviceOff'))
  }

  async function save(type: NotificationType, channels: NotificationPrefs[NotificationType]) {
    if (!s) return
    const prefs = { ...s.prefs, [type]: channels }
    setS({ ...s, prefs })
    const { data, error } = await api.PUT('/me/notifications', { body: prefs })
    if (data) return setS(data)
    setS(s)
    setError(errorMessage(error))
  }

  if (!s) return null
  return (
    <View style={styles.list}>
      <Meta>{t('notif.lead')}</Meta>
      <View style={styles.box}>
        {support === 'OK' ? (
          <Switch
            value={device}
            onChange={toggleDevice}
            disabled={busy}
            label={t('notif.device')}
            detail={t('notif.deviceHint')}
          />
        ) : (
          <>
            <Meta>{t(support === 'IOS' ? 'notif.iosHint' : 'notif.unsupported')}</Meta>
            {support === 'IOS' ? (
              <Button
                label={t('notif.iosButton')}
                variant="contour"
                onPress={() => router.push('/installer')}
              />
            ) : null}
          </>
        )}
      </View>
      {NOTIFICATION_TYPES.map((type) => {
        const channels = s.prefs[type]
        const on = Object.values(channels).some(Boolean)
        return (
          <View key={type} style={styles.box}>
            <Switch
              value={on}
              onChange={(v) => save(type, v ? DEFAULT_NOTIFICATION_PREFS[type] : NONE)}
              label={t(`notif.type.${type}`)}
              detail={t(on ? `notif.hint.${type}` : 'notif.off')}
            />
            {on ? (
              <View style={styles.channels}>
                {NOTIFICATION_CHANNELS.map((c) => (
                  <Switch
                    key={c}
                    value={channels[c]}
                    onChange={(v) => save(type, { ...channels, [c]: v })}
                    label={t(`notif.channel.${c}`)}
                    accessibilityLabel={`${t(`notif.type.${type}`)}, ${t(`notif.channel.${c}`)}`}
                  />
                ))}
              </View>
            ) : null}
          </View>
        )
      })}
      <Meta>{t('notif.smsNote')}</Meta>
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  box: {
    gap: 8,
    padding: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  // Aligné sur le texte de l'interrupteur du dessus (rail de 44 px, espace de 12)
  channels: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, paddingLeft: 56 },
})

import { Bell, BellOff, Button, Meta, useToastError } from '@padelja/design-system'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { currentPath } from '@/lib/loginRedirect'
import { accountPushOn, pushSupport, subscribeAccountPush } from '@/lib/push'
import { useAccount } from '@/lib/space'
import { PENDING_RETURN, storage } from '@/lib/storage'

/**
 * « Me prévenir si une place se libère » sur une épreuve complète, sans s'y inscrire. Il faut un compte :
 * sinon on passe par la connexion et on revient ici.
 */
export function SpotWatchButton({ eventId }: { eventId: string }) {
  const t = useT()
  const account = useAccount()
  const [on, setOn] = useState(false)
  const [, setError] = useToastError()

  useEffect(() => {
    if (account)
      api.GET('/me/spot-watches').then(({ data }) => setOn(!!data?.eventIds.includes(eventId)))
  }, [account, eventId])

  async function toggle() {
    if (!account) {
      await storage.set(PENDING_RETURN, currentPath())
      return router.push('/connexion')
    }
    const params = { params: { path: { eventId } } }
    const { data, error } = on
      ? await api.DELETE('/me/spot-watches/{eventId}', params)
      : await api.PUT('/me/spot-watches/{eventId}', params)
    if (!data) return setError(errorMessage(error))
    setOn(data.eventIds.includes(eventId))
    // Premier suivi : c'est le moment d'activer les notifications ; un refus laisse l'e-mail
    if (!on && pushSupport() === 'OK' && !(await accountPushOn())) await subscribeAccountPush()
  }

  return (
    <View style={styles.start}>
      {on ? <Meta>{t('notif.watching')}</Meta> : null}
      <Button
        label={t(on ? 'notif.watchStop' : 'notif.watch')}
        icon={on ? BellOff : Bell}
        variant="discret"
        onPress={toggle}
      />
    </View>
  )
}

const styles = StyleSheet.create({ start: { alignItems: 'flex-start' } })

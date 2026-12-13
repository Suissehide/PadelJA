import {
  type ButtonVariant,
  colors,
  fonts,
  Icon,
  Menu,
  Share2,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { ShareKind, Share as ShareView } from '@padelja/shared'
import { useRef } from 'react'
import { Linking, Platform, Share, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useT } from '@/lib/i18n'
import { openWhatsApp } from '@/lib/whatsapp'

/**
 * Partage en un geste (PJA-91) : « Partager » ouvre une courte liste sous le bouton (WhatsApp,
 * copier le lien, copier le texte, image, autres applis). Le texte vient de la vue publique :
 * mineurs masqués, lien sans compte.
 */
export function ShareButton({
  code,
  tournamentId,
  kind,
  eventId,
  matchId,
  label,
  variant = 'contour',
}: {
  code?: string
  tournamentId?: string
  kind: ShareKind
  eventId?: string
  matchId?: string
  label?: string
  variant?: ButtonVariant
}) {
  const t = useT()
  const [, setMessage] = useToastSuccess()
  const [, setError] = useToastError()
  const cache = useRef<ShareView | null>(null)

  async function fetchShare() {
    if (cache.current) return cache.current
    let c = code
    if (!c && tournamentId) {
      const r = await api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } })
      c = r.data?.code
    }
    if (!c) return null
    const res = await api.GET('/public/tournaments/{code}/share', {
      params: { path: { code: c }, query: { kind, event: eventId, match: matchId } },
    })
    if (!res.data) setError(errorMessage(res.error as never))
    cache.current = res.data ?? null
    return cache.current
  }

  const run = (how: (s: ShareView) => unknown) => async () => {
    const s = await fetchShare()
    if (s) await how(s)
  }
  const copy = async (text: string, done: string) => {
    if (Platform.OS !== 'web') return Share.share({ message: text })
    await navigator.clipboard?.writeText(text)
    setMessage(done)
  }
  const native =
    Platform.OS !== 'web' ||
    (typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  const dark = variant === 'noir'

  return (
    <Menu
      width={260}
      triggerLabel={label ?? t('common.share')}
      triggerStyle={[styles.trigger, dark ? styles.triggerDark : styles.triggerLight]}
      trigger={() => (
        <View style={styles.inner}>
          <Icon icon={Share2} size={18} color={dark ? colors.blanc : colors.encre} />
          <Text style={[styles.label, dark && styles.labelOn]}>{label ?? t('common.share')}</Text>
        </View>
      )}
      items={[
        { label: t('share.whatsapp'), onPress: run((s) => openWhatsApp(null, s.text)) },
        { label: t('share.copyLink'), onPress: run((s) => copy(s.url, t('share.linkCopied'))) },
        { label: t('share.copyText'), onPress: run((s) => copy(s.text, t('share.textCopied'))) },
        {
          label: t('share.image'),
          onPress: run((s) => Linking.openURL(`${API_URL}${s.imagePath}`)),
        },
        ...(native
          ? [
              {
                label: t('share.more'),
                onPress: run((s) =>
                  Platform.OS === 'web'
                    ? navigator.share({ text: s.text, url: s.url }).catch(() => {})
                    : Share.share({ message: s.text }),
                ),
              },
            ]
          : []),
      ]}
    />
  )
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 52,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.encre,
  },
  triggerLight: { backgroundColor: colors.blanc },
  triggerDark: { backgroundColor: colors.encre },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: {
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 0.4,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  labelOn: { color: colors.blanc },
})

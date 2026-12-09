import { Button } from '@padelja/design-system'
import type { ShareKind } from '@padelja/shared'
import { useState } from 'react'
import { Linking, Platform, Share, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useT } from '@/lib/i18n'
import { openWhatsApp } from '@/lib/whatsapp'

/**
 * Partage en un geste (PJA-91) : WhatsApp, feuille de partage du téléphone (Web Share sur le web, sinon copie)
 * ou image PNG. Le texte vient de la vue publique : mineurs masqués, lien sans compte.
 */
export function ShareButton({
  code,
  tournamentId,
  kind,
  eventId,
  matchId,
  label,
}: {
  code?: string
  tournamentId?: string
  kind: ShareKind
  eventId?: string
  matchId?: string
  label?: string
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  async function fetchShare() {
    let c = code
    if (!c && tournamentId) {
      const t = await api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } })
      c = t.data?.code
    }
    if (!c) return null
    const res = await api.GET('/public/tournaments/{code}/share', {
      params: { path: { code: c }, query: { kind, event: eventId, match: matchId } },
    })
    if (!res.data) setNote(errorMessage(res.error as never))
    return res.data ?? null
  }

  async function run(how: 'whatsapp' | 'native' | 'image') {
    const s = await fetchShare()
    if (!s) return
    if (how === 'whatsapp') return openWhatsApp(null, s.text)
    if (how === 'image') return Linking.openURL(`${API_URL}${s.imagePath}`)
    if (Platform.OS !== 'web') return Share.share({ message: s.text })
    if (typeof navigator.share === 'function')
      return navigator.share({ text: s.text }).catch(() => {})
    await navigator.clipboard.writeText(s.text)
    setNote(t('common.copied'))
  }

  if (!open)
    return (
      <Button label={label ?? t('common.share')} variant="contour" onPress={() => setOpen(true)} />
    )
  return (
    <View style={styles.row}>
      <Button label="WhatsApp" onPress={() => run('whatsapp')} />
      <Button
        label={Platform.OS === 'web' ? t('common.shareCopy') : `${t('common.share')}…`}
        variant="contour"
        onPress={() => run('native')}
      />
      <Button label={t('common.image')} variant="contour" onPress={() => run('image')} />
      <Button label={t('common.close')} variant="discret" onPress={() => setOpen(false)} />
      {note ? <Text>{note}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
})

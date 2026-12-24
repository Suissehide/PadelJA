import { colors, fonts } from '@padelja/design-system'
import type { PublicLive } from '@padelja/shared'
import { useEffect } from 'react'
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useT } from '@/lib/i18n'

/**
 * Partenaires du club sur la page en direct (Club Pro) et signal d'audience de la visite (PJA-106) :
 * le serveur compte le visiteur du jour et l'affichage de chaque sponsor, sans cookie.
 */
export function SponsorStrip({ code, tv }: { code: string; tv: PublicLive['tv'] | undefined }) {
  const t = useT()
  useEffect(() => {
    api.POST('/public/tournaments/{code}/audience', {
      params: { path: { code } },
      body: { kind: 'page' },
    })
  }, [code])
  const sponsors = tv?.config.sponsors ?? []
  if (!sponsors.length) return null
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{t('public.sponsors')}</Text>
      <View style={styles.row}>
        {sponsors.map((s, i) => (
          <Pressable
            key={s.name}
            accessibilityRole={s.url ? 'link' : 'image'}
            accessibilityLabel={s.name}
            disabled={!s.url}
            onPress={() =>
              Linking.openURL(`${API_URL}/public/tournaments/${code}/sponsors/${i}/click`)
            }
          >
            <Image source={{ uri: s.logoUrl }} style={styles.logo} resizeMode="contain" />
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 16 },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' },
  logo: { width: 96, height: 48 },
})

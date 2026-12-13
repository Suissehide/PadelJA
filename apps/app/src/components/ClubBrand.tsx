import { clubPalette, colors, fonts } from '@padelja/design-system'
import type { PublicBrand } from '@padelja/shared'
import { Image, Linking, StyleSheet, Text, View } from 'react-native'
import { useT } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'

/** Bandeau aux couleurs du club Club Pro (PJA-99) ; couleur ajustée pour garder le contraste AA. */
export function ClubBrandBar({ brand }: { brand?: PublicBrand | null }) {
  if (!brand) return null
  const accent = clubPalette(colors, brand.color).piste
  return (
    <View style={[styles.bar, { borderColor: accent }]}>
      {brand.logoUrl ? (
        <Image source={{ uri: brand.logoUrl }} style={styles.logo} resizeMode="contain" />
      ) : (
        <View style={[styles.mark, { backgroundColor: accent }]}>
          <Text style={styles.markText}>{brand.clubName.slice(0, 2).toUpperCase()}</Text>
        </View>
      )}
      <Text style={styles.name}>{brand.clubName}</Text>
    </View>
  )
}

/**
 * Mention « Propulsé par Padel JA » : seulement sous les couleurs d'un club Club Pro (marque
 * blanche), où l'on ne voit pas sinon que c'est Padel JA ; masquable par le club. Sur les pages
 * Padel JA elles-mêmes, elle ferait doublon (demande de Léo, 13/12/2026).
 */
export function PoweredBy({ brand }: { brand?: PublicBrand | null }) {
  const t = useT()
  if (!brand?.poweredBy) return null
  return (
    <Text style={styles.powered} onPress={() => Linking.openURL(SITE_URL)}>
      {t('common.poweredBy')}
    </Text>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 6,
    paddingBottom: 10,
  },
  logo: { width: 56, height: 56 },
  mark: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  markText: { fontFamily: fonts.display, fontSize: 28, color: colors.blanc },
  name: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.encre },
  powered: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte, marginTop: 24 },
})

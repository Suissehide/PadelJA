import {
  ArrowUpRight,
  Button,
  ChevronDown,
  colors,
  Dialog,
  fonts,
  Meta,
  rules,
} from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { Image, Platform, Share, StyleSheet, Text, View } from 'react-native'
import { API_URL } from '@/lib/auth'
import { tr } from '@/lib/i18n'

/** Adresse publique du tournoi (page des joueurs, celle du QR). */
export function publicTournamentUrl(code: string) {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.origin
      : 'https://app.padelja.qwetle.fr'
  return `${origin}/t/${code}`
}

/**
 * « Partager » du tournoi : QR et lien de la page publique (les joueurs qui suivent leur paire
 * reçoivent l'appel de leurs matchs), écran TV et affiche d'annonce. Bouton + fenêtre.
 */
export function ShareTournament({
  code,
  label = tr('common.share'),
  menu,
}: {
  code: string
  label?: string
  /** Chevron après le libellé (bouton qui ouvre la fenêtre de partage). */
  menu?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const url = publicTournamentUrl(code)

  async function copy() {
    if (Platform.OS === 'web') {
      await navigator.clipboard?.writeText(url)
      setCopied(true)
    } else await Share.share({ message: url })
  }

  return (
    <>
      <Button
        label={label}
        iconRight={menu ? ChevronDown : undefined}
        variant="contour"
        onPress={() => setOpen(true)}
      />
      <Dialog
        open={open}
        title={tr('shareTournament.partagerTournoi')}
        onClose={() => setOpen(false)}
        width={520}
      >
        <View style={styles.qrRow}>
          <Image
            source={{ uri: `${API_URL}/public/tournaments/${code}/qr.png` }}
            style={styles.qr}
            accessibilityLabel={tr('shareTournament.qrVersPagePublique')}
          />
          <View style={styles.qrText}>
            <Text selectable style={styles.url}>
              {url.replace(/^https?:\/\//, '')}
            </Text>
            <Meta>{tr('shareTournament.joueursScannentPourSuivre')}</Meta>
          </View>
        </View>
        <Button
          label={
            copied
              ? tr('share.linkCopied')
              : Platform.OS === 'web'
                ? tr('share.copyLink')
                : tr('shareTournament.envoyerLien')
          }
          onPress={copy}
        />
        <View style={styles.row}>
          <View style={styles.grow}>
            <Button
              label={tr('ja.ecranTv')}
              iconRight={ArrowUpRight}
              variant="contour"
              onPress={() => {
                setOpen(false)
                router.push({ pathname: '/tv/[code]', params: { code } })
              }}
            />
          </View>
          <View style={styles.grow}>
            <Button
              label={tr('shareTournament.affiche')}
              iconRight={ArrowUpRight}
              variant="contour"
              onPress={() => {
                setOpen(false)
                router.push({ pathname: '/affiche/[code]', params: { code } })
              }}
            />
          </View>
        </View>
      </Dialog>
    </>
  )
}

const styles = StyleSheet.create({
  qrRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  qr: {
    width: 128,
    height: 128,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  qrText: { flex: 1, gap: 8 },
  url: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.pisteHover },
  row: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
})

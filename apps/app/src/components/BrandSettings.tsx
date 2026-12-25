import {
  Button,
  Checkbox,
  Choices,
  ClubLogo,
  ColorPicker,
  clubPalette,
  colors,
  contrastRatio,
  Field,
  FileDrop,
  fonts,
  useToast,
} from '@padelja/design-system'
import type { MyClub } from '@padelja/shared'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { DeskButton, desk } from '@/components/Desk'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

const LOGO_PX = 256

/** Identité du club : nom et ville, logo envoyé depuis l'appareil, couleur (contraste vérifié), adresse de la page, mention en pied de page. */
export function BrandSettings({
  club,
  desktop,
  onSaved,
}: {
  club: MyClub
  desktop?: boolean
  /** Appelé après l'enregistrement : la page recharge le club (nom affiché dans l'en-tête). */
  onSaved?: () => void
}) {
  const [name, setName] = useState(club.name)
  const [city, setCity] = useState(club.city ?? '')
  const [color, setColor] = useState(club.color ?? '')
  const [logoUrl, setLogoUrl] = useState(club.logoUrl ?? '')
  const [logoName, setLogoName] = useState<string | null>(
    club.logoUrl ? tr('brandSettings.logoActuel') : null,
  )
  const [subdomain, setSubdomain] = useState(club.subdomain ?? '')
  const [customDomain, setCustomDomain] = useState(club.customDomain ?? '')
  const [hide, setHide] = useState(club.hidePoweredBy ?? false)
  const toast = useToast()
  const valid = /^#[0-9a-fA-F]{6}$/.test(color)
  const used = valid ? clubPalette(colors, color).piste : colors.piste
  const adjusted = valid && used.toLowerCase() !== color.toLowerCase()

  async function pickLogo() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    const asset = r.canceled ? null : r.assets[0]
    if (!asset) return
    const resize = asset.width >= asset.height ? { width: LOGO_PX } : { height: LOGO_PX }
    const big = Math.max(asset.width, asset.height) > LOGO_PX
    // PNG pour garder la transparence du logo
    const out = await manipulateAsync(asset.uri, big ? [{ resize }] : [], {
      format: SaveFormat.PNG,
      base64: true,
    })
    const b64 = (out.base64 ?? '').replace(/^data:image\/\w+;base64,/, '')
    setLogoUrl(`data:image/png;base64,${b64}`)
    setLogoName(asset.fileName ?? tr('brandSettings.logo'))
  }

  async function save() {
    if (!name.trim()) return toast.error(tr('brandSettings.indiquezNomClub'))
    const res = await api.PATCH('/clubs/{clubId}', {
      params: { path: { clubId: club.id } },
      body: {
        name: name.trim(),
        city: city.trim() || null,
        color: valid ? color : null,
        logoUrl: logoUrl || null,
        subdomain: subdomain || null,
        customDomain: customDomain || null,
        hidePoweredBy: hide,
      },
    })
    if (!res.data) return toast.error(errorMessage(res.error))
    toast.success(tr('brandSettings.reglagesEnregistres'))
    onSaved?.()
  }

  const nameFields = (
    <>
      <Field
        label={tr('ja.nomClub')}
        value={name}
        onChangeText={setName}
        placeholder="Padel Club de la Plage"
        error={name.trim() ? undefined : tr('brandSettings.nomEstObligatoire')}
      />
      <Field label={tr('ja.ville')} value={city} onChangeText={setCity} placeholder="Biarritz" />
    </>
  )

  const logoBlock = (
    <FileDrop
      label={tr('brandSettings.logoClub')}
      help={tr('brandSettings.pngOuJpgCarre')}
      fileName={logoName}
      preview={
        <ClubLogo name={club.name} image={logoUrl || null} color={valid ? used : null} size={64} />
      }
      onPick={pickLogo}
    />
  )
  const colorBlock = (
    <>
      <ColorPicker label={tr('ja.couleurClub')} value={color || null} onChange={setColor} />
      {valid ? (
        <View style={styles.row}>
          <View style={[styles.swatch, { backgroundColor: used }]} />
          <Text style={styles.note}>
            {adjusted
              ? tr('brandSettings.couleurAssombriePourRester', {
                  used,
                  ratio: contrastRatio(used, colors.papier).toFixed(1),
                })
              : tr('brandSettings.contraste1Lisible', {
                  ratio: contrastRatio(used, colors.papier).toFixed(1),
                })}
          </Text>
        </View>
      ) : null}
    </>
  )
  const addressFields = (
    <>
      <Field
        label={tr('brandSettings.votreAdressePadeljaFr')}
        value={subdomain}
        onChangeText={setSubdomain}
        autoCapitalize="none"
        placeholder="monclub"
      />
      <Text style={styles.note}>
        {tr('brandSettings.vosJoueursRetrouventVos', { slug: subdomain || 'monclub' })}
      </Text>
      <Field
        label={tr('brandSettings.ouVotrePropreDomaine')}
        value={customDomain}
        onChangeText={setCustomDomain}
        autoCapitalize="none"
        placeholder="tournois.monclub.fr"
      />
      <Text style={styles.note}>{tr('brandSettings.creezChezVotreHebergeur')}</Text>
    </>
  )

  if (desktop) {
    const bg = valid ? used : colors.piste
    return (
      <View style={styles.columns}>
        <ScrollView style={styles.left} contentContainerStyle={styles.colContent}>
          <Text style={desk.h2}>{tr('ja.nomClub')}</Text>
          {nameFields}
          <Text style={[desk.h2, styles.spaced]}>{tr('brandSettings.logoCouleursClub')}</Text>
          <View style={styles.tiles}>
            <View style={[styles.tile, styles.tileLight]}>
              <ClubLogo name={club.name} image={logoUrl || null} color={bg} size={80} round />
              <Text style={desk.small}>{tr('brandSettings.surFondClair')}</Text>
            </View>
            <View style={[styles.tile, { backgroundColor: bg }]}>
              <ClubLogo name={club.name} image={logoUrl || null} color={bg} size={80} round />
              <Text style={[desk.small, styles.onColor]}>{tr('brandSettings.surFondCouleur')}</Text>
            </View>
          </View>
          {logoBlock}
          {colorBlock}
        </ScrollView>
        <View style={styles.right}>
          <Text style={desk.h2}>{tr('brandSettings.marqueBlancheClubPro')}</Text>
          {addressFields}
          <Checkbox
            checked={hide}
            onChange={() => setHide(!hide)}
            label={tr('brandSettings.masquerPropulseParPadel')}
          />
          <View style={styles.grow} />
          <Text style={desk.label}>{tr('brandSettings.apercuTeteTv')}</Text>
          <View style={[styles.tvHead, { backgroundColor: bg }]}>
            <ClubLogo name={club.name} image={logoUrl || null} color={bg} size={32} round />
            <View>
              <Text style={styles.tvTitle}>{tr('brandSettings.votreTournoi')}</Text>
              <Text style={styles.tvClub}>{name || club.name}</Text>
            </View>
          </View>
          <DeskButton label={tr('brandSettings.enregistrer')} onPress={save} />
        </View>
      </View>
    )
  }

  return (
    <View style={styles.box}>
      {nameFields}
      {logoBlock}
      {colorBlock}

      <Text style={styles.h2}>{tr('brandSettings.adresseVosPagesClub')}</Text>
      {addressFields}
      <Text style={styles.h2}>{tr('brandSettings.basVosPagesPubliques')}</Text>
      <Choices<'show' | 'hide'>
        options={[
          { value: 'show', label: tr('brandSettings.afficherPropulseParPadel') },
          { value: 'hide', label: tr('brandSettings.masquer') },
        ]}
        value={hide ? 'hide' : 'show'}
        onChange={(v) => setHide(v === 'hide')}
      />

      <Button label={tr('common.save')} onPress={save} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 12, marginTop: 12 },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 32, height: 32 },
  note: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte, flex: 1 },
  columns: { flex: 1, flexDirection: 'row' },
  left: { flex: 1 },
  colContent: { padding: 32, gap: 14 },
  right: { width: 520, padding: 28, gap: 14, borderLeftWidth: 1.5, borderColor: colors.encre },
  tiles: { flexDirection: 'row', gap: 16 },
  tile: { flex: 1, alignItems: 'center', gap: 12, paddingVertical: 24, borderWidth: 1.5 },
  tileLight: { backgroundColor: colors.blanc, borderColor: colors.encre },
  onColor: { color: colors.blanc },
  grow: { flex: 1 },
  spaced: { marginTop: 12 },
  tvHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  tvTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  tvClub: {
    fontFamily: fonts.monoBold,
    fontSize: 9,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
})

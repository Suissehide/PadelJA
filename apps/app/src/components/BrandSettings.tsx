import {
  Button,
  Choices,
  ClubLogo,
  clubPalette,
  colors,
  contrastRatio,
  Field,
  FileDrop,
  fonts,
  Swatches,
} from '@padelja/design-system'
import type { MyClub } from '@padelja/shared'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { createElement, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

const LOGO_PX = 256

/** Identité du club : logo envoyé depuis l'appareil, couleur (contraste vérifié), adresse de la page, mention en pied de page. */
export function BrandSettings({ club }: { club: MyClub }) {
  const [color, setColor] = useState(club.color ?? '')
  const [logoUrl, setLogoUrl] = useState(club.logoUrl ?? '')
  const [logoName, setLogoName] = useState<string | null>(club.logoUrl ? 'Logo actuel' : null)
  const [subdomain, setSubdomain] = useState(club.subdomain ?? '')
  const [customDomain, setCustomDomain] = useState(club.customDomain ?? '')
  const [hide, setHide] = useState(club.hidePoweredBy ?? false)
  const [msg, setMsg] = useState<string | null>(null)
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
    setLogoName(asset.fileName ?? 'Logo')
  }

  async function save() {
    const res = await api.PATCH('/clubs/{clubId}', {
      params: { path: { clubId: club.id } },
      body: {
        color: valid ? color : null,
        logoUrl: logoUrl || null,
        subdomain: subdomain || null,
        customDomain: customDomain || null,
        hidePoweredBy: hide,
      },
    })
    setMsg(res.data ? 'Enregistré.' : errorMessage(res.error))
  }

  return (
    <View style={styles.box}>
      <FileDrop
        label="Logo du club"
        help="PNG ou JPG, carré de préférence"
        fileName={logoName}
        preview={
          <ClubLogo
            name={club.name}
            image={logoUrl || null}
            color={valid ? used : null}
            size={64}
          />
        }
        onPick={pickLogo}
      />

      <Swatches label="Couleur du club" value={color || null} onChange={setColor} />
      {Platform.OS === 'web' ? (
        <View style={styles.row}>
          {/* Sélecteur de couleur natif du navigateur */}
          {createElement('input', {
            type: 'color',
            value: valid ? color : colors.piste,
            onChange: (e: { target: { value: string } }) => setColor(e.target.value),
            'aria-label': 'Choisir une autre couleur',
            style: { width: 44, height: 44, padding: 0, border: 'none', cursor: 'pointer' },
          })}
          <Text style={styles.note}>Ou choisissez une autre couleur.</Text>
        </View>
      ) : (
        <Field
          label="Ou une autre couleur (#RRGGBB)"
          value={color}
          onChangeText={setColor}
          autoCapitalize="none"
        />
      )}
      {valid ? (
        <View style={styles.row}>
          <View style={[styles.swatch, { backgroundColor: used }]} />
          <Text style={styles.note}>
            {adjusted
              ? `Couleur assombrie en ${used} pour rester lisible en plein soleil (contraste ${contrastRatio(used, colors.papier).toFixed(1)}:1).`
              : `Contraste ${contrastRatio(used, colors.papier).toFixed(1)}:1 : lisible.`}
          </Text>
        </View>
      ) : null}

      <Text style={styles.h2}>ADRESSE DE VOS PAGES (CLUB PRO)</Text>
      <Field
        label="Votre adresse en .padelja.fr"
        value={subdomain}
        onChangeText={setSubdomain}
        autoCapitalize="none"
        placeholder="monclub"
      />
      <Text style={styles.note}>
        {`Vos joueurs retrouvent vos tournois sur ${subdomain || 'monclub'}.padelja.fr.`}
      </Text>
      <Field
        label="Ou votre propre domaine (facultatif)"
        value={customDomain}
        onChangeText={setCustomDomain}
        autoCapitalize="none"
        placeholder="tournois.monclub.fr"
      />
      <Text style={styles.note}>
        Créez chez votre hébergeur un enregistrement CNAME vers padelja.fr.
      </Text>

      <Text style={styles.h2}>BAS DE VOS PAGES PUBLIQUES</Text>
      <Choices<'show' | 'hide'>
        options={[
          { value: 'show', label: 'Afficher « Propulsé par Padel JA »' },
          { value: 'hide', label: 'Masquer' },
        ]}
        value={hide ? 'hide' : 'show'}
        onChange={(v) => setHide(v === 'hide')}
      />

      {msg ? <Text style={styles.note}>{msg}</Text> : null}
      <Button label="Enregistrer" onPress={save} />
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
})

import {
  Button,
  Choices,
  ClubLogo,
  clubPalette,
  colors,
  contrastRatio,
  Field,
  fonts,
  Swatches,
} from '@padelja/design-system'
import type { MyClub } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

/** Marque blanche Club Pro (PJA-99) : couleur (contraste vérifié), logo, sous-domaine, domaine, mention. */
export function BrandSettings({ club }: { club: MyClub }) {
  const [color, setColor] = useState(club.color ?? '')
  const [logoUrl, setLogoUrl] = useState(club.logoUrl ?? '')
  const [subdomain, setSubdomain] = useState(club.subdomain ?? '')
  const [customDomain, setCustomDomain] = useState(club.customDomain ?? '')
  const [hide, setHide] = useState(club.hidePoweredBy ?? false)
  const [msg, setMsg] = useState<string | null>(null)
  const valid = /^#[0-9a-fA-F]{6}$/.test(color)
  const used = valid ? clubPalette(colors, color).piste : colors.piste
  const adjusted = valid && used.toLowerCase() !== color.toLowerCase()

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
    setMsg(res.data ? 'Marque enregistrée.' : errorMessage(res.error))
  }

  return (
    <View style={styles.box}>
      <Text style={styles.h2}>MARQUE BLANCHE (CLUB PRO)</Text>
      <View style={styles.row}>
        <ClubLogo name={club.name} image={logoUrl || null} color={valid ? used : null} size={64} />
        <View style={styles.grow}>
          <Swatches label="Couleur du club" value={color || null} onChange={setColor} />
        </View>
      </View>
      <Field
        label="Ou une autre couleur (#RRGGBB)"
        value={color}
        onChangeText={setColor}
        autoCapitalize="none"
      />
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
      <Field
        label="Logo (adresse https)"
        value={logoUrl}
        onChangeText={setLogoUrl}
        autoCapitalize="none"
      />
      <Field
        label="Sous-domaine (monclub.padelja.fr)"
        value={subdomain}
        onChangeText={setSubdomain}
        autoCapitalize="none"
      />
      <Field
        label="Domaine du club (facultatif, ex. tournois.monclub.fr)"
        value={customDomain}
        onChangeText={setCustomDomain}
        autoCapitalize="none"
      />
      <Text style={styles.note}>
        Pour un domaine du club, créez chez votre hébergeur un enregistrement CNAME vers padelja.fr.
      </Text>
      <Choices<'show' | 'hide'>
        options={[
          { value: 'show', label: 'Mention « Propulsé par »' },
          { value: 'hide', label: 'Sans mention' },
        ]}
        value={hide ? 'hide' : 'show'}
        onChange={(v) => setHide(v === 'hide')}
      />
      {msg ? <Text style={styles.note}>{msg}</Text> : null}
      <Button label="Enregistrer la marque" variant="contour" onPress={save} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10, marginTop: 12 },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 32, height: 32 },
  grow: { flex: 1 },
  note: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte, flex: 1 },
})

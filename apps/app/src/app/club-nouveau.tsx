import {
  Button,
  Checkbox,
  ClubLogo,
  ColorPicker,
  colors,
  Field,
  fonts,
  HEX_COLOR,
  Header,
  Kicker,
  Title,
  useToastError,
} from '@padelja/design-system'
import { DPA_VERSION } from '@padelja/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { CURRENT_CLUB, storage } from '@/lib/storage'

const orNull = (s: string) => s.trim() || null

/**
 * Création d'un club (maquette Web · JA sans données, JV-N) : identité, horaires, couleur au
 * nuancier, logo facultatif, aperçu en direct, et acceptation horodatée du contrat de sous-traitance.
 */
export default function NewClub() {
  const desktop = useDesktop()
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [openingHours, setOpeningHours] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState('')
  const [dpa, setDpa] = useState(false)
  const [busy, setBusy] = useState(false)
  const [, setError] = useToastError()

  async function create() {
    if (!dpa) return setError(tr('clubNouveau.accepteContratSousTraitance'))
    setBusy(true)
    const { data, error: failure } = await api.POST('/clubs', {
      body: {
        name,
        address: orNull(address),
        city: orNull(city),
        openingHours: orNull(openingHours),
        color: color && HEX_COLOR.test(color) ? color : null,
        logoUrl: orNull(logoUrl),
        dpaAccepted: true,
      },
    })
    setBusy(false)
    if (!data) return setError(errorMessage(failure))
    await storage.set(CURRENT_CLUB, data.id)
    // Étape suivante : les pistes, sur la page du club
    router.replace('/club')
  }

  const shown = name.trim() || tr('clubNouveau.tonClub')
  const tint = color && HEX_COLOR.test(color) ? color : colors.piste
  const logo = <ClubLogo name={shown} image={orNull(logoUrl)} color={tint} size={56} round />

  const form = (
    <View style={styles.form}>
      <Field label={tr('ja.nomClub')} value={name} onChangeText={setName} />
      <View style={desktop ? styles.row : styles.form}>
        <View style={desktop ? styles.wide : undefined}>
          <Field label={tr('clubNouveau.adresse')} value={address} onChangeText={setAddress} />
        </View>
        <View style={desktop ? styles.narrow : undefined}>
          <Field label={tr('ja.ville')} value={city} onChangeText={setCity} />
        </View>
      </View>
      <Field
        label={tr('clubNouveau.horairesOuverture')}
        value={openingHours}
        onChangeText={setOpeningHours}
        placeholder={tr('clubNouveau.lunVen9h23h')}
      />
      <ColorPicker label={tr('ja.couleurClub')} value={color} onChange={setColor} />
      <View style={styles.logoRow}>
        {logo}
        <View style={styles.grow}>
          <Field
            label={tr('clubNouveau.logoFacultatifAdresseImage')}
            value={logoUrl}
            onChangeText={setLogoUrl}
            placeholder="https://…"
            autoCapitalize="none"
          />
        </View>
      </View>
      <Text style={styles.help}>{tr('clubNouveau.sansLogoInitialesClub')}</Text>
      <Checkbox checked={dpa} onChange={setDpa}>
        <Text style={styles.text}>
          {tr('clubNouveau.accepteNomClubContrat', { version: DPA_VERSION })}
        </Text>
      </Checkbox>
      <View style={styles.buttons}>
        <Button
          label={busy ? tr('ja.creation') : tr('clubNouveau.creerClub')}
          arrow
          onPress={create}
          disabled={!name.trim() || busy}
        />
        <Button
          label={tr('common.cancel')}
          variant="discret"
          onPress={() => router.replace('/club')}
        />
      </View>
    </View>
  )

  const preview = (
    <View style={styles.preview}>
      <Text style={styles.kicker}>{tr('clubNouveau.apercu')}</Text>
      <View style={styles.menu}>
        <Text style={styles.menuLogo}>{tr('ja.padelJa')}</Text>
        <View style={styles.menuClub}>
          <ClubLogo name={shown} image={orNull(logoUrl)} color={tint} size={40} round inverse />
          <View style={styles.grow}>
            <Text style={styles.menuName} numberOfLines={2}>
              {shown}
            </Text>
            {city.trim() ? <Text style={styles.menuCity}>{city.trim()}</Text> : null}
          </View>
        </View>
      </View>
      <Text style={styles.help}>{tr('clubNouveau.dansTonMenu')}</Text>
      <View style={styles.public}>
        <View style={[styles.publicBand, { backgroundColor: tint }]}>
          <Text style={styles.publicKicker} numberOfLines={1}>
            {[city.trim(), address.trim()].filter(Boolean).join(' · ').toUpperCase() || ' '}
          </Text>
          <Text style={styles.publicName}>{shown}</Text>
        </View>
        <Text style={styles.publicText}>{tr('clubNouveau.tournoisVenirInscriptionsLigne')}</Text>
      </View>
      <Text style={styles.help}>{tr('clubNouveau.surPagePubliqueClub')}</Text>
    </View>
  )

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader
          back={{ label: tr('profile.club'), onPress: () => router.replace('/club') }}
          kicker={tr('clubNouveau.nouveauClub')}
          title={tr('clubNouveau.creerTonClub')}
        />
        <View style={styles.desk}>
          <View style={styles.deskForm}>{form}</View>
          {preview}
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('clubNouveau.nouveauClub2')}</Kicker>
          <Title>{tr('clubNouveau.creerTonClub2')}</Title>
        </Header>
        {form}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 16 },
  desk: { flexDirection: 'row', gap: 56, paddingHorizontal: 32, paddingVertical: 28 },
  deskForm: { width: 560, maxWidth: '100%' },
  form: { gap: 16 },
  row: { flexDirection: 'row', gap: 12 },
  wide: { flex: 1.4 },
  narrow: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  logoRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  text: { flex: 1, fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.encre },
  help: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  preview: { gap: 12, width: 340 },
  menu: { width: 240, backgroundColor: colors.menu },
  menuLogo: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.blanc,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.blanc,
  },
  menuClub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderBottomWidth: 4,
    borderColor: colors.encre,
  },
  menuName: {
    fontFamily: fonts.display,
    fontSize: 16,
    lineHeight: 18,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  menuCity: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.blanc, marginTop: 4 },
  public: { backgroundColor: colors.blanc, borderWidth: 1.5, borderColor: colors.encre },
  publicBand: { padding: 16, gap: 6 },
  publicKicker: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.blanc },
  publicName: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 32,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  publicText: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    lineHeight: 19,
    color: colors.grisTexte,
    padding: 16,
  },
})

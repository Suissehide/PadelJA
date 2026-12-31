import {
  Button,
  Check,
  Checkbox,
  colors,
  Field,
  fonts,
  Header,
  Icon,
  Kicker,
  Stepper,
  Title,
  useToastError,
} from '@padelja/design-system'
import { HOSTED_CLUB_TERMS_VERSION } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { chooseClub } from '@/lib/storage'

/**
 * JA sans club (PJA-134) : le club n'est pas sur Padel JA, le JA donne son nom et ses pistes puis passe
 * directement à son tournoi. Le club pourra le reprendre plus tard (voir ProvisionalClub).
 */
export default function ProvisionalClubScreen() {
  const desktop = useDesktop()
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [courts, setCourts] = useState(4)
  const [terms, setTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [, setError] = useToastError()

  async function create(next: Href) {
    if (!terms) return setError(tr('sansClub.accepteConditions'))
    setBusy(true)
    const { data, error } = await api.POST('/clubs/hosted', {
      body: { name: name.trim(), city: city.trim() || null, courts, termsAccepted: true },
    })
    setBusy(false)
    if (!data) return setError(errorMessage(error))
    await chooseClub(data.id)
    router.replace(next)
  }

  const disabled = !name.trim() || busy
  const form = (
    <View style={styles.form}>
      <Text style={styles.text}>{tr('sansClub.intro')}</Text>
      <Field label={tr('ja.nomClub')} value={name} onChangeText={setName} />
      <Field label={tr('ja.ville')} value={city} onChangeText={setCity} />
      <View style={styles.courts}>
        <Stepper
          label={tr('sansClub.nombrePistes')}
          value={courts}
          onChange={setCourts}
          min={1}
          max={30}
          size={44}
        />
        <Text style={styles.help}>{tr('sansClub.pistesAide')}</Text>
      </View>
      <Checkbox checked={terms} onChange={setTerms}>
        <Text style={styles.terms}>
          {tr('sansClub.conditions', { version: HOSTED_CLUB_TERMS_VERSION })}
        </Text>
      </Checkbox>
      <View style={styles.buttons}>
        <Button
          label={busy ? tr('ja.creation') : tr('sansClub.continuer')}
          arrow
          disabled={disabled}
          onPress={() => create('/tournoi-nouveau')}
        />
        <Button
          label={tr('sansClub.importer')}
          variant="contour"
          disabled={disabled}
          onPress={() => create('/import')}
        />
      </View>
    </View>
  )

  const aside = (
    <View style={[styles.aside, desktop && styles.asideDesk]}>
      <Text style={styles.asideTitle}>{tr('sansClub.inclusTitre')}</Text>
      {[tr('sansClub.inclus1'), tr('sansClub.inclus2'), tr('sansClub.inclus3')].map((label) => (
        <View key={label} style={styles.item}>
          <Icon icon={Check} size={16} color={colors.pisteHover} />
          <Text style={styles.itemText}>{label}</Text>
        </View>
      ))}
      <Text style={[styles.asideTitle, styles.spaced]}>{tr('sansClub.plusTardTitre')}</Text>
      <Text style={styles.itemText}>{tr('sansClub.plusTard')}</Text>
    </View>
  )

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader kicker={tr('sansClub.kicker')} title={tr('sansClub.titre')}>
          <Text accessibilityRole="link" style={styles.link} onPress={() => router.back()}>
            {tr('common.cancel')}
          </Text>
        </PageHeader>
        <View style={styles.desk}>
          <View style={styles.deskForm}>{form}</View>
          {aside}
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('sansClub.kicker').toUpperCase()}</Kicker>
          <Title>{tr('sansClub.titre').toUpperCase()}</Title>
        </Header>
        {form}
        {aside}
        <Button label={tr('common.cancel')} variant="discret" onPress={() => router.back()} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 20 },
  desk: { flexDirection: 'row', gap: 56, paddingHorizontal: 32, paddingVertical: 28 },
  deskForm: { width: 560, flexShrink: 1 },
  form: { gap: 18 },
  text: { fontFamily: fonts.monoMedium, fontSize: 15, lineHeight: 23, color: colors.encre },
  courts: { gap: 8 },
  help: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 18, color: colors.grisTexte },
  terms: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.encre },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  aside: {
    gap: 10,
    padding: 20,
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  asideDesk: { width: 340, alignSelf: 'flex-start' },
  asideTitle: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  spaced: { marginTop: 10 },
  item: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  itemText: {
    flex: 1,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.encre,
  },
})

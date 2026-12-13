import {
  Button,
  Checkbox,
  Chip,
  Choices,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  Label,
  Meta,
  PersonCard,
  SectionTitle,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { AvailabilitySlots, FavoritePartner, MyPlayerProfile } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import { licenceLabel } from '@/components/PlayerPicker'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

type Sex = 'M' | 'F'
const SEXES: { value: Sex; label: string }[] = [
  { value: 'M', label: 'Homme' },
  { value: 'F', label: 'Femme' },
]
/** Profil : on peut ne pas préciser (demandé à l'inscription, selon l'épreuve). */
const PROFILE_SEXES: { value: Sex | 'N'; label: string }[] = [
  ...SEXES,
  { value: 'N', label: 'Je ne précise pas' },
]
const text = (v: number | string | null | undefined) => (v == null ? '' : String(v))
const num = (v: string) => (v.trim() ? Number(v.replace(/\D/g, '')) || null : null)
const emptyPartner = { licence: '', lastName: '', firstName: '', email: '', sex: 'M' as Sex }

/**
 * Espace joueur · Mon profil (13/12/2026) : infos saisies une fois et reprises à chaque inscription,
 * partage avec les juges-arbitres, partenaires favoris.
 */
export default function PlayerProfileScreen() {
  const desktop = useDesktop()
  const [, setError] = useToastError()
  const [, setMessage] = useToastSuccess()
  const [saved, setSaved] = useState<boolean | null>(null)
  const [f, setF] = useState({
    licence: '',
    lastName: '',
    firstName: '',
    birthYear: '',
    ranking: '',
    clubName: '',
    phone: '',
  })
  const [sex, setSex] = useState<Sex | null>(null)
  const [slots, setSlots] = useState<AvailabilitySlots>(null)
  const [share, setShare] = useState(true)
  const [partners, setPartners] = useState<FavoritePartner[]>([])
  const [partner, setPartner] = useState(emptyPartner)
  const [adding, setAdding] = useState(false)

  const fill = (p: MyPlayerProfile) => {
    setSaved(p.saved)
    setF({
      licence: text(p.licence),
      lastName: p.lastName,
      firstName: p.firstName,
      birthYear: text(p.birthYear),
      ranking: text(p.ranking),
      clubName: text(p.clubName),
      phone: text(p.phone),
    })
    setSex(p.sex)
    setSlots(p.availabilitySlots)
    setShare(p.shareWithClubs)
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: chargement à l'ouverture seulement
  useEffect(() => {
    api
      .GET('/me/player')
      .then(({ data, error }) => (data ? fill(data) : setError(errorMessage(error))))
    api.GET('/me/partners').then(({ data }) => setPartners(data ?? []))
  }, [])

  const set = (k: keyof typeof f) => (v: string) => setF((old) => ({ ...old, [k]: v }))

  async function save() {
    const { data, error } = await api.PUT('/me/player', {
      body: {
        licence: f.licence.trim() || null,
        firstName: f.firstName,
        lastName: f.lastName,
        sex,
        birthYear: num(f.birthYear),
        ranking: num(f.ranking),
        clubName: f.clubName,
        phone: f.phone,
        availabilitySlots: slots,
        shareWithClubs: share,
      },
    })
    if (!data) return setError(errorMessage(error))
    fill(data)
    setMessage('Profil enregistré : il remplira tes prochaines inscriptions')
  }

  async function addPartner() {
    const { data, error } = await api.POST('/me/partners', {
      body: {
        licence: partner.licence,
        firstName: partner.firstName,
        lastName: partner.lastName,
        sex: partner.sex,
        email: partner.email.trim() || null,
      },
    })
    if (!data) return setError(errorMessage(error))
    setPartners((old) => [data, ...old.filter((p) => p.id !== data.id)])
    setPartner(emptyPartner)
    setAdding(false)
  }

  async function removePartner(id: string) {
    const { response, error } = await api.DELETE('/me/partners/{id}', { params: { path: { id } } })
    if (!response.ok) return setError(errorMessage(error))
    setPartners((old) => old.filter((p) => p.id !== id))
  }

  const identity = [f.firstName, f.lastName].filter(Boolean).join(' ')
  // Jauge du profil (maquette J12) : licence, nom et prénom, naissance, mobile, club
  const filled = [f.licence, f.firstName && f.lastName, f.birthYear, f.phone, f.clubName].filter(
    (v) => !!v?.trim(),
  ).length
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {[
              identity,
              f.licence && `LICENCE ${licenceLabel(f.licence)}`,
              f.ranking && `${Number(f.ranking).toLocaleString('fr-FR')} PTS`,
            ]
              .filter(Boolean)
              .join(' · ')
              .toUpperCase() || (filled < 5 ? 'PROFIL À COMPLÉTER' : ' ')}
          </Kicker>
          <Title style={desktop && deskScreen.title}>MON PROFIL</Title>
          {filled < 5 ? (
            <View style={styles.gauge} accessibilityLabel={`Profil rempli : ${filled} sur 5`}>
              <View style={styles.gaugeHead}>
                <Text style={styles.gaugeText}>PROFIL</Text>
                <Text style={styles.gaugeText}>{filled} / 5</Text>
              </View>
              <View style={styles.gaugeBar}>
                <View style={[styles.gaugeFill, { width: `${filled * 20}%` }]} />
              </View>
            </View>
          ) : null}
        </Header>
        <DeskBody desktop={desktop}>
          <View style={styles.form}>
            {saved === false ? (
              <Meta>
                Rempli d'après ton compte et tes inscriptions passées : vérifie et enregistre. Tes
                prochaines inscriptions se rempliront toutes seules.
              </Meta>
            ) : null}

            <SectionTitle>Joueur</SectionTitle>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Field
                  label="Licence FFT"
                  value={f.licence}
                  onChangeText={set('licence')}
                  keyboardType="number-pad"
                  placeholder="1234567"
                />
              </View>
              <View style={styles.cell}>
                <Field
                  label="Classement (points)"
                  value={f.ranking}
                  onChangeText={set('ranking')}
                  keyboardType="number-pad"
                  placeholder="NC"
                />
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Field
                  label="Nom"
                  value={f.lastName}
                  onChangeText={set('lastName')}
                  autoCapitalize="characters"
                />
              </View>
              <View style={styles.cell}>
                <Field label="Prénom" value={f.firstName} onChangeText={set('firstName')} />
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Field
                  label="Année de naissance"
                  value={f.birthYear}
                  onChangeText={set('birthYear')}
                  keyboardType="number-pad"
                  placeholder="1990"
                />
              </View>
              <View style={styles.cell}>
                <Field
                  label="Mobile (convocations)"
                  value={f.phone}
                  onChangeText={set('phone')}
                  keyboardType="phone-pad"
                />
              </View>
            </View>
            <Field
              label="Club"
              value={f.clubName}
              onChangeText={set('clubName')}
              placeholder="Club de ta licence"
            />
            <Label>Sexe</Label>
            <Choices
              options={PROFILE_SEXES}
              value={sex ?? 'N'}
              onChange={(v) => setSex(v === 'N' ? null : v)}
            />
            <Meta>
              Pour les épreuves Messieurs, Dames, Mixte. « Je ne précise pas » : on te le demandera
              à l’inscription.
            </Meta>

            <SectionTitle>Disponibilités habituelles</SectionTitle>
            <Meta>Reprises dans chaque inscription, tu peux les changer au cas par cas.</Meta>
            {saved === null ? null : <AvailabilityEditor value={slots} onChange={setSlots} />}

            <SectionTitle>Juges-arbitres</SectionTitle>
            <Checkbox
              checked={share}
              onChange={setShare}
              label="Les JA peuvent retrouver mon profil par ma licence"
              detail="Ils remplissent ton inscription sans tout ressaisir : nom, classement, e-mail et mobile. Personne ne peut parcourir les profils."
            />

            <Button label="Enregistrer mon profil" arrow onPress={save} />

            <SectionTitle>Partenaires favoris</SectionTitle>
            <Meta>Choisis-les en un clic quand tu inscris une paire.</Meta>
            <View style={styles.chips}>
              {partners.map((p) => (
                <Chip
                  key={p.id}
                  label={`${p.firstName} ${p.lastName.toUpperCase()} · ${p.licence}`}
                  onRemove={() => removePartner(p.id)}
                />
              ))}
              {partners.length ? null : <Meta>Aucun partenaire pour l'instant.</Meta>}
            </View>
            {adding ? (
              <PersonCard
                kicker="NOUVEAU PARTENAIRE"
                active
                action="Annuler"
                onAction={() => setAdding(false)}
              >
                <View style={styles.row}>
                  <View style={styles.cell}>
                    <Field
                      label="Licence"
                      value={partner.licence}
                      onChangeText={(licence) => setPartner((p) => ({ ...p, licence }))}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={styles.cell}>
                    <Field
                      label="E-mail (lien pour payer sa part)"
                      value={partner.email}
                      onChangeText={(email) => setPartner((p) => ({ ...p, email }))}
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                  </View>
                </View>
                <View style={styles.row}>
                  <View style={styles.cell}>
                    <Field
                      label="Nom"
                      value={partner.lastName}
                      onChangeText={(lastName) => setPartner((p) => ({ ...p, lastName }))}
                      autoCapitalize="characters"
                    />
                  </View>
                  <View style={styles.cell}>
                    <Field
                      label="Prénom"
                      value={partner.firstName}
                      onChangeText={(firstName) => setPartner((p) => ({ ...p, firstName }))}
                    />
                  </View>
                </View>
                <Choices
                  size="petit"
                  options={SEXES}
                  value={partner.sex}
                  onChange={(s) => setPartner((p) => ({ ...p, sex: s }))}
                />
                <Button
                  label="Ajouter"
                  disabled={
                    !partner.licence.trim() || !partner.lastName.trim() || !partner.firstName.trim()
                  }
                  onPress={addPartner}
                />
              </PersonCard>
            ) : (
              <Button
                label="+ Ajouter un partenaire"
                variant="contour"
                onPress={() => setAdding(true)}
              />
            )}
          </View>
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  gauge: { width: 280, maxWidth: '100%', gap: 8, marginTop: 8 },
  gaugeHead: { flexDirection: 'row', justifyContent: 'space-between' },
  gaugeText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  gaugeBar: { height: 10, borderWidth: 1.5, borderColor: colors.encre },
  gaugeFill: { height: '100%', backgroundColor: colors.piste },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  form: { gap: 12, maxWidth: 720, width: '100%' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { flex: 1, minWidth: 200 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})

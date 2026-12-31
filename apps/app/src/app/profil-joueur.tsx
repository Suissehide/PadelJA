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
import type {
  AvailabilitySlots,
  FavoritePartner,
  MessageKey,
  MyPlayerProfile,
} from '@padelja/shared'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import { NotificationSettings } from '@/components/NotificationSettings'
import { licenceLabel } from '@/components/PlayerPicker'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'

type Sex = 'M' | 'F'
const SEXES: { value: Sex; label: MessageKey }[] = [
  { value: 'M', label: 'player.male' },
  { value: 'F', label: 'player.female' },
]
/** Profil : on peut ne pas préciser (demandé à l'inscription, selon l'épreuve). */
const PROFILE_SEXES: { value: Sex | 'N'; label: MessageKey }[] = [
  ...SEXES,
  { value: 'N', label: 'profile.noSex' },
]
const text = (v: number | string | null | undefined) => (v == null ? '' : String(v))
const num = (v: string) => (v.trim() ? Number(v.replace(/\D/g, '')) || null : null)
const emptyPartner = { licence: '', lastName: '', firstName: '', email: '', sex: 'M' as Sex }

/**
 * Espace joueur · Mon profil (13/12/2026) : infos saisies une fois et reprises à chaque inscription,
 * partage avec les juges-arbitres, partenaires favoris.
 */
export default function PlayerProfileScreen() {
  const t = useT()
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
    setMessage(t('profile.saved'))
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
              f.licence && t('player.licenceNumber', { n: licenceLabel(f.licence) }),
              f.ranking && t('player.points', { n: t.num(Number(f.ranking)) }),
            ]
              .filter(Boolean)
              .join(' · ')
              .toUpperCase() || (filled < 5 ? t('profile.toComplete') : ' ')}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{t('profile.title')}</Title>
          {filled < 5 ? (
            <View style={styles.gauge} accessibilityLabel={t('profile.gauge', { n: filled })}>
              <View style={styles.gaugeHead}>
                <Text style={styles.gaugeText}>{t('profile.gaugeLabel')}</Text>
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
            {saved === false ? <Meta>{t('profile.prefilled')}</Meta> : null}

            <SectionTitle>{t('profile.player')}</SectionTitle>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Field
                  label={t('player.licence')}
                  value={f.licence}
                  onChangeText={set('licence')}
                  keyboardType="number-pad"
                  placeholder="1234567"
                />
              </View>
              <View style={styles.cell}>
                <Field
                  label={t('profile.rankingPoints')}
                  value={f.ranking}
                  onChangeText={set('ranking')}
                  keyboardType="number-pad"
                  placeholder={t('player.unranked')}
                />
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Field
                  label={t('player.lastName')}
                  value={f.lastName}
                  onChangeText={set('lastName')}
                  autoCapitalize="characters"
                />
              </View>
              <View style={styles.cell}>
                <Field
                  label={t('player.firstName')}
                  value={f.firstName}
                  onChangeText={set('firstName')}
                />
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.cell}>
                <Field
                  label={t('player.birthYear')}
                  value={f.birthYear}
                  onChangeText={set('birthYear')}
                  keyboardType="number-pad"
                  placeholder="1990"
                />
              </View>
              <View style={styles.cell}>
                <Field
                  label={t('player.phoneConvocations')}
                  value={f.phone}
                  onChangeText={set('phone')}
                  keyboardType="phone-pad"
                />
              </View>
            </View>
            <Field
              label={t('profile.club')}
              value={f.clubName}
              onChangeText={set('clubName')}
              placeholder={t('profile.clubHint')}
            />
            <Label>{t('profile.sex')}</Label>
            <Choices
              options={PROFILE_SEXES.map((s) => ({ ...s, label: t(s.label) }))}
              value={sex ?? 'N'}
              onChange={(v) => setSex(v === 'N' ? null : v)}
            />
            <Meta>{t('profile.sexHint')}</Meta>

            <SectionTitle>{t('profile.availability')}</SectionTitle>
            <Meta>{t('profile.availabilityHint')}</Meta>
            {saved === null ? null : <AvailabilityEditor value={slots} onChange={setSlots} />}

            <SectionTitle>{t('profile.referees')}</SectionTitle>
            <Checkbox
              checked={share}
              onChange={setShare}
              label={t('profile.share')}
              detail={t('profile.shareHint')}
            />

            <Button label={t('profile.save')} arrow onPress={save} />

            <SectionTitle>{t('notif.title')}</SectionTitle>
            <NotificationSettings />

            <SectionTitle>{t('profile.partners')}</SectionTitle>
            <Meta>{t('profile.partnersHint')}</Meta>
            <View style={styles.chips}>
              {partners.map((p) => (
                <Chip
                  key={p.id}
                  label={`${p.firstName} ${p.lastName.toUpperCase()} · ${p.licence}`}
                  onRemove={() => removePartner(p.id)}
                />
              ))}
              {partners.length ? null : <Meta>{t('profile.noPartner')}</Meta>}
            </View>
            {adding ? (
              <PersonCard
                kicker={t('profile.newPartner')}
                active
                action={t('common.cancel')}
                onAction={() => setAdding(false)}
              >
                <View style={styles.row}>
                  <View style={styles.cell}>
                    <Field
                      label={t('player.licenceShort')}
                      value={partner.licence}
                      onChangeText={(licence) => setPartner((p) => ({ ...p, licence }))}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={styles.cell}>
                    <Field
                      label={t('profile.partnerEmail')}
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
                      label={t('player.lastName')}
                      value={partner.lastName}
                      onChangeText={(lastName) => setPartner((p) => ({ ...p, lastName }))}
                      autoCapitalize="characters"
                    />
                  </View>
                  <View style={styles.cell}>
                    <Field
                      label={t('player.firstName')}
                      value={partner.firstName}
                      onChangeText={(firstName) => setPartner((p) => ({ ...p, firstName }))}
                    />
                  </View>
                </View>
                <Choices
                  size="petit"
                  options={SEXES.map((s) => ({ ...s, label: t(s.label) }))}
                  value={partner.sex}
                  onChange={(s) => setPartner((p) => ({ ...p, sex: s }))}
                />
                <Button
                  label={t('common.add')}
                  disabled={
                    !partner.licence.trim() || !partner.lastName.trim() || !partner.firstName.trim()
                  }
                  onPress={addPartner}
                />
              </PersonCard>
            ) : (
              <Button
                label={t('profile.addPartner')}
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

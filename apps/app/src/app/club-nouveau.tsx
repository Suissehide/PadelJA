import {
  Button,
  Checkbox,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Title,
} from '@padelja/design-system'
import { DPA_VERSION } from '@padelja/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, storage } from '@/lib/storage'

const orNull = (s: string) => s.trim() || null

/** Création d'un club : identité, horaires, et acceptation horodatée du contrat de sous-traitance. */
export default function NewClub() {
  const desktop = useDesktop()
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [openingHours, setOpeningHours] = useState('')
  const [color, setColor] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [dpa, setDpa] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    if (!dpa) return setError('Accepte le contrat de sous-traitance pour créer le club')
    const { data, error: failure } = await api.POST('/clubs', {
      body: {
        name,
        address: orNull(address),
        city: orNull(city),
        openingHours: orNull(openingHours),
        color: orNull(color),
        logoUrl: orNull(logoUrl),
        dpaAccepted: true,
      },
    })
    if (!data) return setError(errorMessage(failure))
    await storage.set(CURRENT_CLUB, data.id)
    router.replace('/club')
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>NOUVEAU CLUB</Kicker>
          <Title style={desktop && deskScreen.title}>CRÉER UN CLUB</Title>
        </Header>
        <DeskBody desktop={desktop}>
          <Field label="Nom du club" value={name} onChangeText={setName} />
          <Field label="Adresse" value={address} onChangeText={setAddress} />
          <Field label="Ville" value={city} onChangeText={setCity} />
          <Field
            label="Horaires d'ouverture"
            value={openingHours}
            onChangeText={setOpeningHours}
            placeholder="Lun-Ven 9h-23h, Sam-Dim 8h-22h"
          />
          <Field
            label="Couleur du club"
            value={color}
            onChangeText={setColor}
            placeholder="#0068AD"
            autoCapitalize="none"
          />
          <Field
            label="Logo (adresse de l'image)"
            value={logoUrl}
            onChangeText={setLogoUrl}
            placeholder="https://…"
            autoCapitalize="none"
          />
          <Checkbox checked={dpa} onChange={setDpa}>
            <Text style={styles.text}>
              J'accepte, au nom du club, le contrat de sous-traitance des données personnelles
              (version {DPA_VERSION}). Padel JA traite les données des joueurs pour le compte du
              club.
            </Text>
          </Checkbox>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label="Créer le club" arrow onPress={create} disabled={!name.trim()} />
          <Button label="Retour" variant="discret" onPress={() => router.back()} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 520, width: '100%' },
  text: { flex: 1, fontFamily: fonts.mono, fontSize: 14, color: colors.encre },
})

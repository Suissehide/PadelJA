import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authCallbackURL, authClient } from '@/lib/auth'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Connexion sans mot de passe : lien magique par e-mail, ou Google / Apple. */
export default function Connexion() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const wide = useWindowDimensions().width >= 900

  async function sendLink() {
    const value = email.trim().toLowerCase()
    if (!EMAIL.test(value)) return setError('Adresse e-mail invalide')
    setError(null)
    setBusy(true)
    const { error: failure } = await authClient.signIn.magicLink({
      email: value,
      callbackURL: authCallbackURL(),
    })
    setBusy(false)
    if (failure) setError(failure.message ?? 'Envoi impossible, réessaie')
    else setSentTo(value)
  }

  async function social(provider: 'google' | 'apple') {
    setError(null)
    const { error: failure } = await authClient.signIn.social({
      provider,
      callbackURL: authCallbackURL(),
    })
    if (failure) setError(failure.message ?? 'Connexion impossible')
    else router.replace('/')
  }

  return (
    <SafeAreaView style={[styles.page, wide && styles.split]}>
      <View style={[styles.brand, wide && styles.brandWide]}>
        {wide ? (
          <>
            <Text style={styles.kicker}>V1 · POUR LES JUGES-ARBITRES DE PADEL</Text>
            <Text style={styles.giant}>{'PADEL\nJA'}</Text>
            <Text style={styles.pitch}>
              De l'import MOJA au classement final : tableaux, planning des pistes, scores et
              convocations au même endroit.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.logo}>PADEL JA</Text>
            <Text style={styles.slogan}>Ton tournoi, sans papier ni tableur</Text>
          </>
        )}
      </View>
      <ScrollView
        style={wide && styles.formSide}
        contentContainerStyle={[styles.content, wide && styles.contentWide]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={wide && styles.header}>
          <Text style={styles.title}>{wide ? 'CONNEXION' : 'SE CONNECTER'}</Text>
        </View>
        {wide ? null : <Text style={styles.text}>Sans mot de passe : on t'envoie un lien.</Text>}

        {sentTo ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>REGARDE TES E-MAILS</Text>
            <Text style={styles.text}>
              Un lien de connexion part vers {sentTo}. Il est valable 15 minutes et ne sert qu'une
              fois. Ouvre-le sur ce téléphone pour rester connecté tout le tournoi.
            </Text>
            <Button label="Changer d'adresse" variant="discret" onPress={() => setSentTo(null)} />
          </View>
        ) : (
          <>
            <Field
              label={wide ? 'Adresse e-mail' : 'E-mail'}
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={sendLink}
              placeholder="vous@club.fr"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              error={error}
            />
            <Button
              label={wide ? 'Recevoir un lien de connexion' : 'Recevoir le lien'}
              arrow
              onPress={sendLink}
              disabled={busy}
            />
            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.label}>OU</Text>
              <View style={styles.orLine} />
            </View>
            <Button
              label="Continuer avec Google"
              variant="contour"
              onPress={() => social('google')}
            />
            <Button
              label="Continuer avec Apple"
              variant="contour"
              onPress={() => social('apple')}
            />
          </>
        )}
        {wide ? (
          <Text style={styles.small}>
            Pas de mot de passe. Le lien reçu par e-mail est valable 15 minutes.
          </Text>
        ) : null}
        <Text style={styles.small}>
          En continuant, tu acceptes les CGU et la politique de confidentialité.
        </Text>
        <Button label="Retour" variant="discret" onPress={() => router.replace('/')} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  split: { flexDirection: 'row' },
  brand: { backgroundColor: colors.piste, padding: 20, gap: 16 },
  brandWide: { flex: 1.6, padding: 48, justifyContent: 'space-between' },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.blanc },
  giant: {
    fontFamily: fonts.display,
    fontSize: 240,
    lineHeight: 190,
    paddingTop: 50,
    color: colors.blanc,
  },
  pitch: {
    fontFamily: fonts.monoBold,
    fontSize: 16,
    lineHeight: 26,
    color: colors.blanc,
    maxWidth: 540,
  },
  logo: { fontFamily: fonts.display, fontSize: 34, color: colors.blanc },
  slogan: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  formSide: { flex: 1 },
  content: { padding: 20, gap: 14, maxWidth: 520, width: '100%' },
  contentWide: {
    alignSelf: 'center',
    paddingVertical: 96,
    paddingHorizontal: 56,
    maxWidth: 560,
    flexGrow: 1,
    justifyContent: 'center',
  },
  small: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte, lineHeight: 18 },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 4 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.encre },
  card: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontFamily: fonts.display, fontSize: 26, color: colors.encre },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre, lineHeight: 22 },
})

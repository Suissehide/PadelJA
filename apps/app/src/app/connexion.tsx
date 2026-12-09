import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authCallbackURL, authClient } from '@/lib/auth'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Connexion sans mot de passe : lien magique par e-mail, ou Google / Apple. */
export default function Connexion() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.kicker}>JUGE-ARBITRE · ADJOINT · CLUB</Text>
          <Text style={styles.title}>CONNEXION</Text>
        </View>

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
              label="E-mail"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={sendLink}
              placeholder="prenom.nom@club.fr"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              error={error}
            />
            <Button label="Recevoir un lien" arrow onPress={sendLink} disabled={busy} />
            <Text style={[styles.label, styles.or]}>OU</Text>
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
        <Button label="Retour" variant="discret" onPress={() => router.replace('/')} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 14, maxWidth: 520, width: '100%' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    marginBottom: 12,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 64, color: colors.encre },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  or: { textAlign: 'center', marginVertical: 4 },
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

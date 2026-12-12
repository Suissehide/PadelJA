import {
  Button,
  colors,
  Field,
  fonts,
  rules,
  Title,
  useToast,
  useToastError,
} from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authCallbackURL, authClient } from '@/lib/auth'
import { setDevUser, useDevUser } from '@/lib/devUser'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_LENGTH = 6

/** Message lisible pour un code refusé (faux, expiré, trop d'essais). */
function codeFailure(code?: string) {
  if (code === 'TOO_MANY_ATTEMPTS') return 'Trop d’essais : demande un nouveau code'
  if (code === 'OTP_EXPIRED') return 'Code expiré : demande un nouveau code'
  return 'Code incorrect, vérifie l’e-mail reçu'
}

/**
 * Connexion sans mot de passe : lien magique par e-mail, ou Google / Apple.
 * L'e-mail porte aussi un code à 6 chiffres, à taper ici quand le lien s'ouvre dans un autre navigateur.
 */
export default function Connexion() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [, setFailure] = useToastError()
  const toast = useToast()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const wide = useWindowDimensions().width >= 900
  const devUser = useDevUser()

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
    if (failure) setFailure(failure.message ?? 'Envoi impossible, réessaie')
    else {
      setCode('')
      setSentTo(value)
    }
  }

  async function checkCode(value = code) {
    if (!sentTo || busy) return
    if (value.length !== CODE_LENGTH) return setFailure('Le code a 6 chiffres')
    setBusy(true)
    const { error: failure } = await authClient.signIn.emailOtp({ email: sentTo, otp: value })
    setBusy(false)
    if (failure) {
      setCode('')
      setFailure(codeFailure(failure.code))
    } else router.replace('/')
  }

  function typeCode(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    // Code collé ou rempli par le clavier : on valide sans attendre le bouton
    if (digits.length === CODE_LENGTH) checkCode(digits)
  }

  async function resendCode() {
    if (!sentTo) return
    setBusy(true)
    const { error: failure } = await authClient.emailOtp.sendVerificationOtp({
      email: sentTo,
      type: 'sign-in',
    })
    setBusy(false)
    if (failure) setFailure(failure.message ?? 'Envoi impossible, réessaie')
    else {
      setCode('')
      toast.info(`Nouveau code envoyé à ${sentTo}`)
    }
  }

  async function social(provider: 'google' | 'apple') {
    setError(null)
    const { error: failure } = await authClient.signIn.social({
      provider,
      callbackURL: authCallbackURL(),
    })
    if (failure) setFailure(failure.message ?? 'Connexion impossible')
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
          <Title>{wide ? 'CONNEXION' : 'SE CONNECTER'}</Title>
        </View>
        {wide ? null : (
          <Text style={styles.text}>Sans mot de passe : on t'envoie un lien et un code.</Text>
        )}

        {sentTo ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>REGARDE TES E-MAILS</Text>
            <Text style={styles.text}>
              Un e-mail part vers {sentTo}, avec un lien et un code à 6 chiffres. Ouvre le lien, ou
              tape le code ici. Valables 15 minutes, une seule fois.
            </Text>
            <Field
              label="Code à 6 chiffres"
              value={code}
              onChangeText={typeCode}
              onSubmitEditing={() => checkCode()}
              placeholder="000000"
              keyboardType="number-pad"
              inputMode="numeric"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={CODE_LENGTH}
              autoFocus
              style={styles.code}
            />
            <Button label="Me connecter" arrow onPress={() => checkCode()} disabled={busy} />
            <View style={styles.actions}>
              <Button
                label="Renvoyer un code"
                variant="discret"
                onPress={resendCode}
                disabled={busy}
              />
              <Button label="Changer d'adresse" variant="discret" onPress={() => setSentTo(null)} />
            </View>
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
            Pas de mot de passe. Le lien et le code reçus par e-mail sont valables 15 minutes.
          </Text>
        ) : null}
        <Text style={styles.small}>
          En continuant, tu acceptes les CGU et la politique de confidentialité.
        </Text>
        {devUser.configured && !devUser.active ? (
          <Button
            label="Dev : reprendre le compte du seed"
            variant="discret"
            onPress={() => setDevUser(true).then(() => router.replace('/'))}
          />
        ) : null}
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
  code: { fontSize: 26, letterSpacing: 10, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre, lineHeight: 22 },
})

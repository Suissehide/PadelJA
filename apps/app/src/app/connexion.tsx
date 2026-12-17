import {
  ArrowLeft,
  ArrowUpRight,
  Button,
  CodeInput,
  colors,
  Field,
  fonts,
  rules,
  Title,
  useToast,
  useToastError,
} from '@padelja/design-system'
import { type Href, Link, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { authCallbackURL, authClient } from '@/lib/auth'
import { setDevUser, useDevUser } from '@/lib/devUser'
import { cancelLogin, leaveLogin } from '@/lib/loginRedirect'
import { SITE_URL } from '@/lib/site'
import { AFTER_LOGIN, spaceHome } from '@/lib/space'
import { storage } from '@/lib/storage'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_LENGTH = 6
/** Essais autorisés par code : même valeur que allowedAttempts côté API (emailOTP). */
const ATTEMPTS = 3
/** Délai avant de pouvoir redemander un code, pour éviter les envois en double. */
const RESEND_DELAY_SEC = 60

/** Messagerie web reconnue d'après le domaine de l'adresse, pour le bouton « Ouvrir … ». */
const MAILBOXES: [RegExp, string, string][] = [
  [/@(gmail|googlemail)\.com$/, 'Gmail', 'https://mail.google.com/'],
  [/@(outlook|hotmail|live|msn)\.[a-z.]+$/, 'Outlook', 'https://outlook.live.com/mail/'],
  [/@(yahoo|ymail)\.[a-z.]+$/, 'Yahoo Mail', 'https://mail.yahoo.com/'],
  [/@(icloud|me|mac)\.com$/, 'iCloud Mail', 'https://www.icloud.com/mail/'],
  [/@orange\.fr$|@wanadoo\.fr$/, 'Mail Orange', 'https://messagerie.orange.fr/'],
]
const mailboxFor = (email: string) => MAILBOXES.find(([domain]) => domain.test(email))

/** Code refusé : expiré et trop d'essais bloquent le code, sinon on dit combien d'essais il reste. */
type CodeProblem = { blocked: boolean; title: string; detail: string }
function codeProblem(code: string | undefined, failures: number): CodeProblem {
  if (code === 'OTP_EXPIRED')
    return {
      blocked: true,
      title: 'Ce code a expiré.',
      detail: 'Il date de plus de 15 min. Demande un nouveau code, il arrive en quelques secondes.',
    }
  const left = ATTEMPTS - failures
  if (code === 'TOO_MANY_ATTEMPTS' || left <= 0)
    return {
      blocked: true,
      title: 'Trop d’essais avec ce code.',
      detail: 'Pour ta sécurité, il ne marche plus. Demande un nouveau code.',
    }
  return {
    blocked: false,
    title: 'Ce code ne marche pas.',
    detail: `Vérifie le dernier e-mail reçu. ${left === 1 ? 'Encore 1 essai.' : `Encore ${left} essais.`}`,
  }
}

/**
 * Connexion sans mot de passe : lien magique par e-mail, ou Google / Apple.
 * L'e-mail porte aussi un code à 6 chiffres, à taper ici quand le lien s'ouvre dans un autre navigateur.
 */
export default function Connexion() {
  const params = useLocalSearchParams<{ error?: string }>()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [, setFailure] = useToastError()
  const toast = useToast()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [failures, setFailures] = useState(0)
  const [problem, setProblem] = useState<CodeProblem | null>(null)
  const [resendIn, setResendIn] = useState(0)
  // Lien magique ouvert sur le web alors qu'il a déjà servi ou expiré (errorCallbackURL)
  const [linkUsed, setLinkUsed] = useState(Boolean(params.error))
  const wide = useWindowDimensions().width >= 900
  const devUser = useDevUser()

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendIn])

  /** Nouveau code envoyé : cases vides, compteur d'essais remis à zéro, renvoi bloqué 60 s. */
  function codeSent(to: string) {
    setCode('')
    setFailures(0)
    setProblem(null)
    setSentTo(to)
    setResendIn(RESEND_DELAY_SEC)
  }

  async function sendLink() {
    const value = email.trim().toLowerCase()
    if (!EMAIL.test(value)) return setError('Adresse e-mail invalide')
    setError(null)
    setLinkUsed(false)
    setBusy(true)
    await storage.set(AFTER_LOGIN, '1')
    const { error: failure } = await authClient.signIn.magicLink({
      email: value,
      callbackURL: authCallbackURL(),
      ...(Platform.OS === 'web' ? { errorCallbackURL: `${window.location.origin}/connexion` } : {}),
    })
    setBusy(false)
    if (failure) setFailure(failure.message ?? 'Envoi impossible, réessaie')
    else codeSent(value)
  }

  async function checkCode(value: string) {
    if (!sentTo || checking) return
    setChecking(true)
    const { error: failure } = await authClient.signIn.emailOtp({ email: sentTo, otp: value })
    setChecking(false)
    if (!failure) return leaveLogin(await spaceHome())
    const count = failures + 1
    setFailures(count)
    setProblem(codeProblem(failure.code, count))
  }

  function typeCode(digits: string) {
    if (problem?.blocked) return
    // Nouvelle saisie après un refus : on repart de cases vides
    if (problem && digits.length > 0 && code.length === CODE_LENGTH) digits = digits.slice(-1)
    setCode(digits)
    if (problem && digits.length > 0) setProblem(null)
    // 6e chiffre tapé, code collé ou proposé par le clavier : on vérifie sans bouton
    if (digits.length === CODE_LENGTH) checkCode(digits)
  }

  async function resendCode() {
    if (!sentTo || busy || resendIn > 0) return
    setBusy(true)
    const { error: failure } = await authClient.emailOtp.sendVerificationOtp({
      email: sentTo,
      type: 'sign-in',
    })
    setBusy(false)
    if (failure) setFailure(failure.message ?? 'Envoi impossible, réessaie')
    else {
      codeSent(sentTo)
      toast.info('Nouveau code envoyé. L’ancien ne marche plus.')
    }
  }

  function changeAddress() {
    setEmail(sentTo ?? email)
    setSentTo(null)
    setProblem(null)
  }

  async function social(provider: 'google' | 'apple') {
    setError(null)
    await storage.set(AFTER_LOGIN, '1')
    const { error: failure } = await authClient.signIn.social({
      provider,
      callbackURL: authCallbackURL(),
    })
    if (failure) setFailure(failure.message ?? 'Connexion impossible')
    else leaveLogin(await spaceHome())
  }

  const mailbox = sentTo ? mailboxFor(sentTo) : undefined
  const blocked = Boolean(problem?.blocked)

  return (
    <SafeAreaView style={[styles.page, wide && styles.split]}>
      <View style={[styles.brand, wide && styles.brandWide]}>
        {wide ? (
          <>
            <Text style={styles.kicker}>
              {sentTo ? 'ÉTAPE 2 SUR 2' : 'V1 · POUR LES JUGES-ARBITRES DE PADEL'}
            </Text>
            <Text style={styles.giant}>{'PADEL\nJA'}</Text>
            <Text style={styles.pitch}>
              {sentTo
                ? 'Pas de mot de passe à retenir : un code par e-mail, valable 15 min.'
                : "De l'import MOJA au classement final : tableaux, planning des pistes, scores et convocations au même endroit."}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.logo}>PADEL JA</Text>
            {sentTo ? null : <Text style={styles.slogan}>Ton tournoi, sans papier ni tableur</Text>}
          </>
        )}
      </View>
      <ScrollView
        style={wide && styles.formSide}
        contentContainerStyle={[styles.content, wide && styles.contentWide]}
        keyboardShouldPersistTaps="handled"
      >
        {sentTo ? (
          <>
            <Button label="Retour" icon={ArrowLeft} variant="discret" onPress={changeAddress} />
            <View style={styles.header}>
              <Title>{blocked ? 'NOUVEAU CODE' : 'REGARDE TES E-MAILS'}</Title>
            </View>

            <View style={styles.address}>
              <View style={styles.addressText}>
                <Text style={styles.label}>ENVOYÉ À</Text>
                <Text style={styles.addressValue} numberOfLines={1}>
                  {sentTo}
                </Text>
              </View>
              <Text
                style={styles.inlineLink}
                onPress={changeAddress}
                accessibilityRole="button"
                accessibilityLabel="Modifier l’adresse e-mail"
              >
                Modifier
              </Text>
            </View>

            {blocked ? null : (
              <Text style={styles.text}>
                Tape le code reçu, ou ouvre le lien de l’e-mail. Les deux marchent 15 min.
              </Text>
            )}

            {blocked ? null : (
              <CodeInput
                value={code}
                onChangeText={typeCode}
                error={Boolean(problem)}
                disabled={checking}
                autoFocus
                large={wide}
              />
            )}

            {checking ? (
              <View style={styles.checking} accessibilityLiveRegion="polite">
                <ActivityIndicator color={colors.encre} />
                <Text style={styles.checkingText}>Vérification…</Text>
              </View>
            ) : null}

            {problem ? (
              <View style={styles.problem} accessibilityRole="alert">
                <Text style={styles.problemTitle}>{problem.title}</Text>
                <Text style={styles.problemDetail}>{problem.detail}</Text>
              </View>
            ) : null}

            {blocked ? (
              <Button
                label={
                  resendIn > 0 ? `Nouveau code dans ${resendIn} s` : 'Recevoir un nouveau code'
                }
                arrow
                onPress={resendCode}
                disabled={busy || resendIn > 0}
              />
            ) : mailbox ? (
              <Button
                label={`Ouvrir ${mailbox[1]}`}
                iconRight={ArrowUpRight}
                variant="contour"
                onPress={() => Linking.openURL(mailbox[2])}
              />
            ) : null}

            <View style={styles.help}>
              <View style={styles.helpRow}>
                <Text style={styles.helpTitle}>Rien reçu ?</Text>
                {blocked ? null : resendIn > 0 ? (
                  <Text style={styles.small}>Renvoyer un code dans {resendIn} s</Text>
                ) : (
                  <Text
                    style={styles.inlineLink}
                    onPress={resendCode}
                    accessibilityRole="button"
                    disabled={busy}
                  >
                    Renvoyer un code
                  </Text>
                )}
              </View>
              <Text style={styles.small}>Regarde dans les spams ou l’onglet « Promotions ».</Text>
            </View>
          </>
        ) : (
          <>
            <View style={wide && styles.header}>
              <Title>{wide ? 'CONNEXION' : 'SE CONNECTER'}</Title>
            </View>
            {linkUsed ? (
              <View style={styles.problem} accessibilityRole="alert">
                <Text style={styles.problemTitle}>Ce lien a déjà servi ou a expiré.</Text>
                <Text style={styles.problemDetail}>
                  Chaque lien ne marche qu’une fois, pendant 15 min. Demande-en un nouveau.
                </Text>
              </View>
            ) : null}
            <Text style={styles.text}>
              Sans mot de passe : on t'envoie un lien et un code, valables 15 min.
            </Text>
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
            <Text style={styles.small}>
              En continuant, tu acceptes les{' '}
              <Link href={`${SITE_URL}/cgu` as Href} target="_blank" style={styles.legalLink}>
                conditions d'utilisation
              </Link>{' '}
              et la{' '}
              <Link
                href={`${SITE_URL}/confidentialite` as Href}
                target="_blank"
                style={styles.legalLink}
              >
                politique de confidentialité
              </Link>
              .
            </Text>
            {devUser.configured && !devUser.active ? (
              <Button
                label="Dev : reprendre le compte du seed"
                variant="discret"
                onPress={() => setDevUser(true).then(() => leaveLogin())}
              />
            ) : null}
            {router.canGoBack() ? (
              <Button label="Retour" variant="discret" onPress={cancelLogin} />
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  legalLink: { textDecorationLine: 'underline' },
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
  content: { padding: 20, gap: 16, maxWidth: 520, width: '100%' },
  contentWide: {
    alignSelf: 'center',
    paddingVertical: 96,
    paddingHorizontal: 56,
    maxWidth: 600,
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
  address: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  addressText: { flex: 1, minWidth: 0, gap: 4 },
  addressValue: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  inlineLink: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  checking: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  checkingText: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  problem: {
    gap: 4,
    padding: 12,
    borderWidth: rules.ligne,
    borderLeftWidth: 5,
    borderColor: colors.alerte,
    backgroundColor: colors.blanc,
  },
  problemTitle: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.alerte },
  problemDetail: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.encre },
  help: {
    gap: 8,
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: rules.ligne,
    borderColor: colors.encre,
  },
  helpRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  helpTitle: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre, lineHeight: 22 },
})

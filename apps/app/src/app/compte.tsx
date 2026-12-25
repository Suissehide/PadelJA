import {
  Button,
  Choices,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  ListRow,
  rules,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { JapLevel, Me } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Alert, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { LanguagePicker } from '@/components/LanguagePicker'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { authClient, endSession } from '@/lib/auth'
import { localeTag, tr } from '@/lib/i18n'

const LEVELS: JapLevel[] = ['JAP1', 'JAP2', 'JAP3']

type Session = { id: string; token: string; userAgent?: string | null; updatedAt: Date | string }

/** Mon compte : profil JA, appareils connectés, export et suppression des données. */
export default function Compte() {
  const desktop = useDesktop()
  const { data: current } = authClient.useSession()
  const [me, setMe] = useState<Me | null>(null)
  const [name, setName] = useState('')
  const [licence, setLicence] = useState('')
  const [level, setLevel] = useState<JapLevel | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [, setMessage] = useToastSuccess()
  const [, setError] = useToastError()

  const load = useCallback(async () => {
    const { data, error: failure } = await api.GET('/me')
    if (!data) return setError(errorMessage(failure))
    setMe(data)
    setName(data.name)
    setLicence(data.licence ?? '')
    setLevel(data.japLevel)
    const list = await authClient.listSessions()
    setSessions((list.data ?? []) as Session[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function save() {
    setMessage(null)
    const { data, error: failure } = await api.PATCH('/me', {
      body: { name, licence: licence.trim() || null, japLevel: level },
    })
    if (data) {
      setMe(data)
      setError(null)
      setMessage(tr('compte.profilEnregistre'))
    } else setError(errorMessage(failure))
  }

  async function revoke(token: string) {
    await authClient.revokeSession({ token })
    load()
  }

  async function exportData() {
    const { data } = await api.GET('/me/export', { parseAs: 'text' })
    if (!data) return setError(tr('compte.exportImpossible'))
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      const link = Object.assign(document.createElement('a'), {
        href: url,
        download: 'padelja-mes-donnees.json',
      })
      link.click()
      URL.revokeObjectURL(url)
    } else await Share.share({ message: data, title: tr('compte.mesDonneesPadelJa') })
  }

  function confirmDelete() {
    const run = async () => {
      const { error: failure, response } = await api.DELETE('/me')
      if (!response.ok) return setError(errorMessage(failure))
      await endSession()
      setMessage(tr('compte.compteSupprime'))
      router.replace('/connexion')
    }
    const text = tr('compte.tonCompteTesAcces')
    if (Platform.OS === 'web') {
      if (window.confirm(text)) run()
    } else
      Alert.alert(tr('compte.supprimerMonCompte'), text, [
        { text: tr('common.cancel'), style: 'cancel' },
        { text: tr('ja.supprimer'), style: 'destructive', onPress: run },
      ])
  }

  async function signOut() {
    await endSession()
    router.replace('/connexion')
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>{me?.email ?? ' '}</Kicker>
          <Title style={desktop && deskScreen.title}>{tr('ja.monCompte')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          <Text style={styles.section}>{tr('common.language').toUpperCase()}</Text>
          <LanguagePicker />
          <Text style={styles.section}>{tr('compte.profilJa')}</Text>
          <Field label={tr('player.lastName')} value={name} onChangeText={setName} />
          <Field
            label={tr('player.licence')}
            value={licence}
            onChangeText={setLicence}
            keyboardType="number-pad"
            placeholder="1234567"
          />
          <Text style={styles.label}>{tr('compte.niveau')}</Text>
          <Choices
            options={LEVELS.map((l) => ({ value: l, label: l }))}
            value={level}
            onChange={(l) => setLevel(level === l ? null : l)}
          />
          <Button label={tr('common.save')} onPress={save} />

          <Text style={styles.section}>{tr('compte.appareilsConnectes')}</Text>
          {sessions.map((s) => (
            <ListRow key={s.id}>
              <View style={styles.rowText}>
                <Text style={styles.text} numberOfLines={1}>
                  {s.userAgent || tr('compte.appareilInconnu')}
                </Text>
                <Text style={styles.meta}>
                  {s.token === current?.session.token
                    ? tr('compte.cetAppareil')
                    : tr('compte.vu', {
                        value: new Date(s.updatedAt).toLocaleDateString(localeTag()),
                      })}
                </Text>
              </View>
              {s.token !== current?.session.token ? (
                <Button
                  label={tr('compte.deconnecter')}
                  variant="discret"
                  onPress={() => revoke(s.token)}
                />
              ) : null}
            </ListRow>
          ))}

          <Text style={styles.section}>{tr('compte.mesDonnees')}</Text>
          <Button
            label={tr('compte.espaceJoueurMesTournois')}
            variant="contour"
            onPress={() => router.push('/mes-tournois')}
          />
          <Button
            label={tr('ja.monProfilJoueur')}
            variant="contour"
            onPress={() => router.push('/profil-joueur')}
          />
          <Button label={tr('compte.exporterMesDonnees')} variant="contour" onPress={exportData} />
          <Button label={tr('nav.signOut')} variant="contour" onPress={signOut} />
          <Button
            label={tr('compte.supprimerMonCompte')}
            variant="discret"
            onPress={confirmDelete}
          />
          <BackButton onPress={() => router.replace('/')} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 520, width: '100%' },
  section: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.encre,
    marginTop: 20,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 6,
  },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  rowText: { flex: 1, gap: 2 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
  meta: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
})

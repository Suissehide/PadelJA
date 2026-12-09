import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import type { JapLevel, Me } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { authClient } from '@/lib/auth'

const LEVELS: JapLevel[] = ['JAP1', 'JAP2', 'JAP3']

type Session = { id: string; token: string; userAgent?: string | null; updatedAt: Date | string }

/** Mon compte : profil JA, appareils connectés, export et suppression des données. */
export default function Compte() {
  const { data: current } = authClient.useSession()
  const [me, setMe] = useState<Me | null>(null)
  const [name, setName] = useState('')
  const [licence, setLicence] = useState('')
  const [level, setLevel] = useState<JapLevel | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      setMessage('Profil enregistré')
    } else setError(errorMessage(failure))
  }

  async function revoke(token: string) {
    await authClient.revokeSession({ token })
    load()
  }

  async function exportData() {
    const { data } = await api.GET('/me/export', { parseAs: 'text' })
    if (!data) return setError('Export impossible')
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      const link = Object.assign(document.createElement('a'), {
        href: url,
        download: 'padelja-mes-donnees.json',
      })
      link.click()
      URL.revokeObjectURL(url)
    } else await Share.share({ message: data, title: 'Mes données Padel JA' })
  }

  function confirmDelete() {
    const run = async () => {
      await api.DELETE('/me')
      await authClient.signOut()
      router.replace('/')
    }
    const text = 'Ton compte, tes accès aux clubs et aux tournois seront supprimés. Continuer ?'
    if (Platform.OS === 'web') {
      if (window.confirm(text)) run()
    } else
      Alert.alert('Supprimer mon compte', text, [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: run },
      ])
  }

  async function signOut() {
    await authClient.signOut()
    router.replace('/')
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>{me?.email ?? ' '}</Text>
          <Text style={styles.title}>MON COMPTE</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.section}>PROFIL JA</Text>
        <Field label="Nom" value={name} onChangeText={setName} />
        <Field
          label="Licence FFT"
          value={licence}
          onChangeText={setLicence}
          keyboardType="number-pad"
          placeholder="1234567"
        />
        <Text style={styles.label}>NIVEAU</Text>
        <View style={styles.choices}>
          {LEVELS.map((l) => (
            <Pressable
              key={l}
              accessibilityRole="radio"
              accessibilityState={{ selected: level === l }}
              onPress={() => setLevel(level === l ? null : l)}
              style={[styles.choice, level === l && styles.choiceOn]}
            >
              <Text style={[styles.choiceText, level === l && styles.choiceTextOn]}>{l}</Text>
            </Pressable>
          ))}
        </View>
        <Button label="Enregistrer" onPress={save} />
        {message ? <Text style={styles.text}>{message}</Text> : null}

        <Text style={styles.section}>APPAREILS CONNECTÉS</Text>
        {sessions.map((s) => (
          <View key={s.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.text} numberOfLines={1}>
                {s.userAgent || 'Appareil inconnu'}
              </Text>
              <Text style={styles.meta}>
                {s.token === current?.session.token
                  ? 'CET APPAREIL'
                  : `VU LE ${new Date(s.updatedAt).toLocaleDateString('fr-FR')}`}
              </Text>
            </View>
            {s.token !== current?.session.token ? (
              <Button label="Déconnecter" variant="discret" onPress={() => revoke(s.token)} />
            ) : null}
          </View>
        ))}

        <Text style={styles.section}>MES DONNÉES</Text>
        <Button label="Exporter mes données" variant="contour" onPress={exportData} />
        <Button label="Se déconnecter" variant="contour" onPress={signOut} />
        <Button label="Supprimer mon compte" variant="discret" onPress={confirmDelete} />
        <Button label="Retour" variant="discret" onPress={() => router.replace('/')} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 520, width: '100%' },
  header: { borderBottomWidth: rules.section, borderColor: colors.encre, paddingBottom: 12 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 64, color: colors.encre },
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
  choices: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    height: 48,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceOn: { backgroundColor: colors.encre },
  choiceText: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
  choiceTextOn: { color: colors.blanc },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
  rowText: { flex: 1, gap: 2 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
  meta: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

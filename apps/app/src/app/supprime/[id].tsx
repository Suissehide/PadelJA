import {
  Button,
  ClubLogo,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  Title,
} from '@padelja/design-system'
import type { DeletedTournament } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { deletedLine, restore, TrashBanner } from '@/components/Trash'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { logLine } from '@/lib/tournamentLog'

const euros = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
const when = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * Tournoi supprimé ouvert par son lien. Admin ou JAP : lecture seule (maquette Web 04), rien ne se
 * modifie avant restauration. Adjoint : il voit qui l'a supprimé et demande la restauration (Web 05).
 */
export default function DeletedTournamentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const desktop = useDesktop()
  const [t, setT] = useState<DeletedTournament | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}/deleted', { params: { path: { tournamentId: id } } })
      .then(({ data, error: failure }) => (data ? setT(data) : setError(errorMessage(failure))))
  }, [id])

  if (!t)
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.body}>
          <Meta>{error ?? 'Chargement…'}</Meta>
        </View>
      </SafeAreaView>
    )
  return t.canRestore ? (
    <ReadOnly t={t} desktop={desktop} error={error} setError={setError} />
  ) : (
    <AskRestore t={t} desktop={desktop} />
  )
}

function ReadOnly({
  t,
  desktop,
  error,
  setError,
}: {
  t: DeletedTournament
  desktop: boolean
  error: string | null
  setError: (m: string) => void
}) {
  const line = deletedLine(t)
  const date = new Date(`${t.startsOn}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  })
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView>
        <TrashBanner
          text={`LECTURE SEULE · ${line.when}. Rien ne peut être modifié tant que le tournoi n'est pas restauré.`}
          onRestore={() => restore(t, setError)}
          link={{ label: 'Retour à la corbeille', onPress: () => router.push('/corbeille') }}
        />
        {desktop ? (
          <PageHeader kicker={`${t.name} · ${date} · supprimé`} title="Vue d'ensemble" />
        ) : (
          <Header>
            <Kicker>{`${t.name} · ${date}`.toUpperCase()}</Kicker>
            <Title>SUPPRIMÉ</Title>
          </Header>
        )}
        {error ? <ErrorText>{error}</ErrorText> : null}
        <View style={[styles.columns, !desktop && styles.stack, styles.faded]}>
          <View style={styles.col}>
            <Text style={styles.h2}>Paires · {t.teams.length}</Text>
            <View style={styles.list}>
              {t.teams.map((p) => (
                <View key={p.id} style={styles.row}>
                  <Text style={[styles.name, styles.grow]}>{p.names}</Text>
                  <Text style={styles.meta}>{p.event}</Text>
                  <Text style={styles.meta}>
                    {p.refundedCents ? `Remboursé ${euros(p.refundedCents)}` : 'Désistée'}
                  </Text>
                </View>
              ))}
              {t.teams.length ? null : <Text style={styles.meta}>Aucune paire inscrite.</Text>}
            </View>
          </View>
          <View style={styles.col}>
            <Text style={styles.h2}>Journal</Text>
            <View style={styles.list}>
              {t.log.map((l) => (
                <View key={l.id} style={styles.row}>
                  <Text style={styles.meta}>{when(l.createdAt)}</Text>
                  <Text style={[styles.text, styles.grow]}>{logLine(l)}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function AskRestore({ t, desktop }: { t: DeletedTournament; desktop: boolean }) {
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const line = deletedLine(t)
  const admin = t.deletedBy ?? 'l’admin du club'

  async function send() {
    const { error: failure } = await api.POST('/tournaments/{tournamentId}/restore-request', {
      params: { path: { tournamentId: t.id } },
      body: { message: message.trim() },
    })
    if (failure) return setError(errorMessage(failure))
    setSent(true)
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView>
        {desktop ? (
          <PageHeader kicker={`Lien ouvert · ${t.code}`} title="Tournoi supprimé" />
        ) : (
          <Header>
            <Kicker>{`LIEN OUVERT · ${t.code}`}</Kicker>
            <Title>TOURNOI SUPPRIMÉ</Title>
          </Header>
        )}
        <View style={[styles.body, desktop && styles.bodyDesk]}>
          <View style={styles.clubLine}>
            <ClubLogo name={t.clubName} size={64} />
            <Text style={styles.big}>{t.name}</Text>
          </View>
          <Text style={styles.lead}>
            {line.when}. Ton rôle (adjoint) ne permet pas de le restaurer : seuls le juge-arbitre
            principal et les admins du club peuvent le faire.
          </Text>
          <View style={styles.box}>
            <Text style={styles.boxTitle}>Demander la restauration</Text>
            {sent ? (
              <Meta>Demande envoyée à {admin}.</Meta>
            ) : (
              <>
                <Field
                  label="Message pour l'admin (facultatif)"
                  value={message}
                  onChangeText={setMessage}
                  placeholder="Les travaux sont décalés, on peut maintenir la date ?"
                  multiline
                />
                {error ? <ErrorText>{error}</ErrorText> : null}
                <View style={[styles.buttons, !desktop && styles.stack]}>
                  <Button label={`Envoyer à ${admin}`} arrow onPress={send} />
                  <Button
                    label="Retour aux tournois"
                    variant="contour"
                    onPress={() => router.push('/tournois')}
                  />
                </View>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  body: { padding: 20, gap: 20 },
  bodyDesk: { paddingHorizontal: 32, paddingVertical: 40, maxWidth: 900 },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  columns: { flexDirection: 'row', gap: 32, padding: 32 },
  stack: { flexDirection: 'column', gap: 12 },
  // Contenu grisé : rien ne se modifie avant restauration
  faded: { opacity: 0.55 },
  col: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  h2: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingBottom: 10,
  },
  list: { borderTopWidth: 1.5, borderColor: colors.encre },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.encre,
  },
  name: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte },
  text: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20, color: colors.encre },
  clubLine: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  big: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    color: colors.encre,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  lead: { fontFamily: fonts.monoMedium, fontSize: 17, lineHeight: 26, color: colors.encre },
  box: {
    backgroundColor: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.encre,
    padding: 20,
    gap: 14,
  },
  boxTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  buttons: { flexDirection: 'row', gap: 12 },
})

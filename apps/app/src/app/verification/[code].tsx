import { colors, fonts, rules } from '@padelja/design-system'
import { type DrawFormat, generateDraw } from '@padelja/fft-rules'
import { type DrawProof, drawProofText } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useState } from 'react'
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

/** SHA-256 calculé sur l'appareil (navigateur) : la vérification ne fait pas confiance au serveur. */
async function sha256(text: string) {
  if (Platform.OS !== 'web' || !crypto?.subtle) return null
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

type Check = { label: string; ok: boolean | null; detail: string }

/** Tirage certifié (PJA-114) : empreinte recalculée et tirage rejoué ici, à partir des données publiées. */
export default function DrawVerification() {
  const { code, event } = useLocalSearchParams<{ code: string; event: string }>()
  const [proof, setProof] = useState<DrawProof | null>(null)
  const [checks, setChecks] = useState<Check[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const res = await api.GET('/public/tournaments/{code}/events/{eventId}/draw-proof', {
        params: { path: { code, eventId: event } },
      })
      if (!res.data) return setError(errorMessage(res.error))
      const p = res.data
      setProof(p)
      const hash = await sha256(drawProofText(p))
      const ordered = [...p.pairs].sort((a, b) => a.seed - b.seed).map((x) => x.teamId)
      const replay = generateDraw(p.format as DrawFormat, ordered, p.drawSeed).placement
      setChecks([
        {
          label: 'Empreinte',
          ok: hash === null ? null : hash === p.fingerprint,
          detail:
            hash === null
              ? 'Recalcul possible dans un navigateur'
              : hash === p.fingerprint
                ? 'Recalculée sur cet appareil : identique'
                : 'Différente : les données publiées ne correspondent pas',
        },
        {
          label: 'Tirage rejoué',
          ok: JSON.stringify(replay) === JSON.stringify(p.placement),
          detail:
            JSON.stringify(replay) === JSON.stringify(p.placement)
              ? 'Même tableau à partir de la graine'
              : 'Le tableau publié a été modifié à la main après le tirage',
        },
        {
          label: 'Paires depuis le tirage',
          ok: p.currentFingerprint === p.fingerprint,
          detail:
            p.currentFingerprint === p.fingerprint
              ? 'Aucune paire modifiée'
              : 'Au moins une paire a changé après le tirage',
        },
      ])
    })()
  }, [code, event])

  return (
    <SafeAreaView style={styles.page}>
      <Head>
        <title>Vérification du tirage · Padel JA</title>
      </Head>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>TIRAGE CERTIFIÉ</Text>
        <Text style={styles.title}>{proof?.event ?? 'Tirage'}</Text>
        {proof ? (
          <>
            <Text style={styles.meta}>
              Tiré le {new Date(proof.generatedAt).toLocaleString('fr-FR')} · tableau {proof.format}{' '}
              {proof.size} · graine {proof.drawSeed}
            </Text>
            <Text style={styles.mono} selectable>
              SHA-256 {proof.fingerprint}
            </Text>
            {checks.map((c) => (
              <View key={c.label} style={styles.check}>
                <Text style={[styles.mark, c.ok === false && styles.bad]}>
                  {c.ok === null ? '–' : c.ok ? '✓' : '✗'}
                </Text>
                <View style={styles.grow}>
                  <Text style={styles.label}>{c.label}</Text>
                  <Text style={styles.meta}>{c.detail}</Text>
                </View>
              </View>
            ))}
            <Text style={styles.h2}>PAIRES DANS L'ORDRE D'ENTRÉE</Text>
            {[...proof.pairs]
              .sort((a, b) => a.seed - b.seed)
              .map((p) => (
                <Text key={p.teamId} style={styles.meta}>
                  {p.seed}. {p.label}
                  {p.weight ? ` · poids ${p.weight}` : ''}
                </Text>
              ))}
            <Text style={styles.meta}>
              Pour vérifier vous-même : SHA-256 du texte canonique (épreuve, format, taille, graine,
              horodatage, paires) puis tirage rejoué avec la graine, code ouvert dans
              @padelja/fft-rules.
            </Text>
          </>
        ) : null}
        {error ? <Text style={styles.bad}>{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 10, maxWidth: 760, width: '100%', alignSelf: 'center' },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  mono: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.encre },
  check: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 6,
  },
  mark: { fontFamily: fonts.monoBold, fontSize: 22, color: colors.piste, width: 28 },
  bad: { color: colors.alerte, fontFamily: fonts.monoBold },
  grow: { flex: 1 },
  label: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
})

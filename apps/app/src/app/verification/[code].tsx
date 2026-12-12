import {
  Check as CheckIcon,
  colors,
  fonts,
  H2,
  Icon,
  Kicker,
  Meta,
  rules,
  Title,
  X,
} from '@padelja/design-system'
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
        <Kicker>TIRAGE CERTIFIÉ</Kicker>
        <Title>{proof?.event ?? 'Tirage'}</Title>
        {proof ? (
          <>
            <Meta>
              Tiré le {new Date(proof.generatedAt).toLocaleString('fr-FR')} · tableau {proof.format}{' '}
              {proof.size} · graine {proof.drawSeed}
            </Meta>
            <Text style={styles.mono} selectable>
              SHA-256 {proof.fingerprint}
            </Text>
            {checks.map((c) => (
              <View key={c.label} style={styles.check}>
                <View style={styles.markBox}>
                  {c.ok === null ? (
                    <Text style={styles.mark}>–</Text>
                  ) : (
                    <Icon
                      icon={c.ok ? CheckIcon : X}
                      size={22}
                      strokeWidth={2.75}
                      color={c.ok ? colors.piste : colors.alerte}
                    />
                  )}
                </View>
                <View style={styles.grow}>
                  <Text style={styles.label}>{c.label}</Text>
                  <Meta>{c.detail}</Meta>
                </View>
              </View>
            ))}
            <H2>PAIRES DANS L'ORDRE D'ENTRÉE</H2>
            {[...proof.pairs]
              .sort((a, b) => a.seed - b.seed)
              .map((p) => (
                <Meta key={p.teamId}>
                  {p.seed}. {p.label}
                  {p.weight ? ` · poids ${p.weight}` : ''}
                </Meta>
              ))}
            <Meta>
              Pour vérifier vous-même : SHA-256 du texte canonique (épreuve, format, taille, graine,
              horodatage, paires) puis tirage rejoué avec la graine, code ouvert dans
              @padelja/fft-rules.
            </Meta>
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
  mono: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.encre },
  check: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 6,
  },
  mark: { fontFamily: fonts.monoBold, fontSize: 22, color: colors.piste },
  markBox: { width: 28, alignItems: 'center' },
  bad: { color: colors.alerte, fontFamily: fonts.monoBold },
  grow: { flex: 1 },
  label: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
})

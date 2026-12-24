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
import { type DrawProof, drawProofText, type MessageKey } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useState } from 'react'
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'

/** SHA-256 calculé sur l'appareil (navigateur) : la vérification ne fait pas confiance au serveur. */
async function sha256(text: string) {
  if (Platform.OS !== 'web' || !crypto?.subtle) return null
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

type Check = { label: MessageKey; ok: boolean | null; detail: MessageKey }

/** Tirage certifié (PJA-114) : empreinte recalculée et tirage rejoué ici, à partir des données publiées. */
export default function DrawVerification() {
  const t = useT()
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
          label: 'verify.fingerprint',
          ok: hash === null ? null : hash === p.fingerprint,
          detail:
            hash === null
              ? 'verify.fingerprintNa'
              : hash === p.fingerprint
                ? 'verify.fingerprintOk'
                : 'verify.fingerprintBad',
        },
        {
          label: 'verify.replay',
          ok: JSON.stringify(replay) === JSON.stringify(p.placement),
          detail:
            JSON.stringify(replay) === JSON.stringify(p.placement)
              ? 'verify.replayOk'
              : 'verify.replayBad',
        },
        {
          label: 'verify.pairs',
          ok: p.currentFingerprint === p.fingerprint,
          detail: p.currentFingerprint === p.fingerprint ? 'verify.pairsOk' : 'verify.pairsBad',
        },
      ])
    })()
  }, [code, event])

  return (
    <SafeAreaView style={styles.page}>
      <Head>
        <title>{t('verify.pageTitle')}</title>
      </Head>
      <ScrollView contentContainerStyle={styles.content}>
        <Kicker>{t('verify.kicker')}</Kicker>
        <Title>{proof ? t.label(proof.event) : t('verify.draw')}</Title>
        {proof ? (
          <>
            <Meta>
              {t('verify.meta', {
                date: t.date(proof.generatedAt, { dateStyle: 'short', timeStyle: 'medium' }),
                format: proof.format,
                size: proof.size,
                seed: proof.drawSeed,
              })}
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
                  <Text style={styles.label}>{t(c.label)}</Text>
                  <Meta>{t(c.detail)}</Meta>
                </View>
              </View>
            ))}
            <H2>{t('verify.entryOrder')}</H2>
            {[...proof.pairs]
              .sort((a, b) => a.seed - b.seed)
              .map((p) => (
                <Meta key={p.teamId}>
                  {p.seed}. {p.label}
                  {p.weight ? ` · ${t('verify.weight', { n: p.weight })}` : ''}
                </Meta>
              ))}
            <Meta>{t('verify.howTo')}</Meta>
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

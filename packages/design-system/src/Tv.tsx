import { type ReactNode, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text, View } from 'react-native'
import { useUiTexts } from './texts'
import { useTheme } from './theme'
import { fonts } from './tokens'

/**
 * Composants de l'écran TV (maquettes « TV », écran 1280 × 720). `scale` agrandit tout
 * proportionnellement pour un écran plus grand (hauteur / 720).
 */
type Scaled = { scale?: number }

/** Piste en jeu PJ-Piste-TV : numéro géant, deux paires et leurs jeux, sur la couleur du club. */
export function CourtTV({
  court,
  teamA,
  teamB,
  scoreA,
  scoreB,
  color,
  recalled,
  scale = 1,
}: Scaled & {
  court: string
  teamA?: string | null
  teamB?: string | null
  scoreA?: string
  scoreB?: string
  /** Couleur du club, bleu piste par défaut. */
  color?: string
  /** Paire(s) rappelée(s) par le JA : leur ligne clignote en orange, avec « RAPPEL ». */
  recalled?: 'A' | 'B' | 'AB' | null
}) {
  const texts = useUiTexts()
  const c = useTheme()
  const z = (n: number) => Math.round(n * scale)
  const free = !teamA && !teamB
  const long = court.length > 3
  return (
    <View
      style={[
        styles.court,
        { backgroundColor: color ?? c.piste, gap: z(16), paddingVertical: z(14) },
      ]}
    >
      <Text
        style={[
          styles.display,
          { width: z(110), fontSize: z(long ? 30 : 88), lineHeight: z(long ? 36 : 92) },
        ]}
        numberOfLines={1}
      >
        {court}
      </Text>
      <View style={[styles.grow, { gap: z(6) }]}>
        {free ? (
          <Text style={[styles.display, { fontSize: z(26), opacity: 0.6 }]}>{texts.tvFree}</Text>
        ) : (
          [
            [teamA, scoreA],
            [teamB, scoreB],
          ].map(([t, s], i) => {
            const side = i === 0 ? 'A' : 'B'
            const line = (
              <>
                <Text style={[styles.display, styles.grow, { fontSize: z(26) }]} numberOfLines={1}>
                  {t ?? '?'}
                </Text>
                {s ? <Text style={[styles.display, { fontSize: z(26) }]}>{s}</Text> : null}
              </>
            )
            return recalled?.includes(side) ? (
              <Blink key={side} scale={scale}>
                {line}
              </Blink>
            ) : (
              <View key={side} style={styles.line}>
                {line}
              </View>
            )
          })
        )}
      </View>
    </View>
  )
}

const ALERT = '#ae3200'

/**
 * Ligne d'une paire rappelée : fond orange qui clignote (une pulsation par seconde), « RAPPEL »
 * devant le nom. Mouvement réduit demandé : fond orange fixe.
 */
function Blink({ children, scale = 1 }: { children: ReactNode; scale?: number }) {
  const texts = useUiTexts()
  const z = (n: number) => Math.round(n * scale)
  const pulse = useRef(new Animated.Value(1)).current
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce)
  }, [])
  useEffect(() => {
    if (reduce) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.25,
          duration: 500,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 500,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [reduce, pulse])
  return (
    <View
      style={[styles.line, styles.recall, { paddingHorizontal: z(8), marginHorizontal: z(-8) }]}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: ALERT, opacity: reduce ? 1 : pulse }]}
      />
      <Text style={[styles.display, { fontSize: z(16), alignSelf: 'center' }]}>
        {texts.tvRecall}
      </Text>
      {children}
    </View>
  )
}

/** Match suivant PJ-Suivant-TV : heure en grand, piste et épreuve en bleu, paires. */
export function NextTV({
  time,
  info,
  teamA,
  teamB,
  scale = 1,
}: Scaled & { time: string; info: string; teamA?: string | null; teamB?: string | null }) {
  const c = useTheme()
  const z = (n: number) => Math.round(n * scale)
  return (
    <View style={[styles.next, { borderColor: c.encre, gap: z(16), paddingVertical: z(16) }]}>
      <Text
        style={[
          styles.display,
          { width: z(130), fontSize: z(48), lineHeight: z(53), color: c.encre },
        ]}
      >
        {time}
      </Text>
      <View style={[styles.grow, { gap: z(6) }]}>
        <Text style={[styles.mono, { fontSize: z(14), color: c.pisteHover }]}>
          {info.toUpperCase()}
        </Text>
        <Text style={[styles.display, { fontSize: z(24), color: c.encre }]} numberOfLines={1}>
          {teamA ?? '?'} × {teamB ?? '?'}
        </Text>
      </View>
    </View>
  )
}

/** Bandeau sponsor PJ-Sponsor-TV : bande noire, surtitre, nom du partenaire, offre. */
export function SponsorTV({
  name,
  kicker,
  text,
  scale = 1,
}: Scaled & { name: string; kicker?: string; text?: string }) {
  const texts = useUiTexts()
  const z = (n: number) => Math.round(n * scale)
  return (
    <View style={[styles.sponsor, { height: z(64), paddingHorizontal: z(28), gap: z(24) }]}>
      <Text style={[styles.mono, { fontSize: z(12), color: '#cccccc' }]}>
        {(kicker ?? texts.tvSponsor).toUpperCase()}
      </Text>
      <Text style={[styles.display, { fontSize: z(34) }]} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[styles.mono, { fontSize: z(14), color: '#FFFFFF' }]}>
        {(text ?? '').toUpperCase()}
      </Text>
    </View>
  )
}

/** En-tête TV PJ-Entete-TV (Club Pro) : logo, tournoi, club, canal et heure, à la couleur du club. */
export function HeaderTV({
  logo,
  tournament,
  club,
  info,
  color,
  scale = 1,
}: Scaled & { logo?: ReactNode; tournament: string; club: string; info: string; color?: string }) {
  const c = useTheme()
  const z = (n: number) => Math.round(n * scale)
  return (
    <View
      style={[
        styles.header,
        { backgroundColor: color ?? c.piste, height: z(92), paddingHorizontal: z(32), gap: z(24) },
      ]}
    >
      <View style={[styles.headerLeft, { gap: z(16) }]}>
        {logo}
        <View style={[styles.grow, { gap: z(6) }]}>
          <Text style={[styles.display, { fontSize: z(36), lineHeight: z(40) }]} numberOfLines={1}>
            {tournament}
          </Text>
          <Text style={[styles.mono, { fontSize: z(13), color: '#FFFFFF' }]}>
            {club.toUpperCase()}
          </Text>
        </View>
      </View>
      <Text style={[styles.mono, { fontSize: z(16), color: '#FFFFFF' }]}>{info.toUpperCase()}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  display: { fontFamily: fonts.display, color: '#FFFFFF', textTransform: 'uppercase' },
  mono: { fontFamily: fonts.monoBold },
  court: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  recall: { position: 'relative', overflow: 'hidden', alignItems: 'center' },
  next: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.5 },
  sponsor: {
    backgroundColor: '#111111',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
})

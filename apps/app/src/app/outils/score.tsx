import { Button, Choices, colors, fonts } from '@padelja/design-system'
import {
  getRules,
  liveScore,
  MATCH_FORMATS,
  type MatchFormatCode,
  type Side,
} from '@padelja/fft-rules'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { useRemoteButton } from '@/lib/remote'

/** Compteur de score (PJA-95) : même moteur que la saisie point par point de l'app (point décisif, super jeu décisif). */
export default function ScoreCounter() {
  const [code, setCode] = useState<MatchFormatCode>('B2')
  const [points, setPoints] = useState<Side[]>([])
  const s = liveScore(code, points)
  const add = (side: Side) => !s.winner && setPoints([...points, side])
  useRemoteButton(!s.winner, (a) => setPoints((p) => (a === 'undo' ? p.slice(0, -1) : [...p, a])))
  const sets = (side: Side) => s.sets.map((x) => x[side]).join('  ')

  return (
    <SitePage
      page="outil-score"
      title="Compteur de score de padel"
      description="Compteur de score de padel en ligne, sur téléphone : formats FFT, point décisif, jeu décisif et super jeu décisif."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Compteur de score</Text>
      <Choices<MatchFormatCode>
        options={MATCH_FORMATS.map((c) => ({ value: c, label: c }))}
        value={code}
        onChange={(c) => {
          setCode(c)
          setPoints([])
        }}
      />
      <Text style={site.p}>{getRules().formats[code].label}</Text>
      <View style={site.row}>
        {(['a', 'b'] as const).map((side) => (
          <Pressable
            key={side}
            accessibilityRole="button"
            accessibilityLabel={`Point équipe ${side === 'a' ? 1 : 2}`}
            onPress={() => add(side)}
            style={[styles.side, s.winner === side && styles.won]}
          >
            <Text style={styles.team}>ÉQUIPE {side === 'a' ? 1 : 2}</Text>
            <Text style={styles.sets}>{sets(side) || '0'}</Text>
            <Text style={styles.game}>
              {s.winner ? (s.winner === side ? 'Gagné' : '') : s.game[side]}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={site.p}>
        {s.mode === 'superTieBreak'
          ? 'Super jeu décisif à 10 points'
          : s.mode === 'tieBreak'
            ? 'Jeu décisif'
            : 'Touchez une équipe pour lui donner le point.'}
      </Text>
      <View style={site.actions}>
        <Button
          label="Annuler le point"
          variant="discret"
          onPress={() => setPoints(points.slice(0, -1))}
          disabled={!points.length}
        />
        <Button label="Nouveau match" variant="discret" onPress={() => setPoints([])} />
      </View>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  side: { flex: 1, minWidth: 150, borderWidth: 2, borderColor: colors.encre, padding: 16, gap: 6 },
  won: { borderColor: colors.piste, borderWidth: 4 },
  team: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte },
  sets: { fontFamily: fonts.monoBold, fontSize: 22, color: colors.encre },
  game: { fontFamily: fonts.display, fontSize: 64, color: colors.encre },
})

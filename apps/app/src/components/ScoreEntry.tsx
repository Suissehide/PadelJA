import { Button, Choices, colors, Field, fonts, touch } from '@padelja/design-system'
import {
  isMatchFormat,
  liveScore,
  type SetInput,
  type Side,
  validateScore,
} from '@padelja/fft-rules'
import { useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { useRemoteButton } from '@/lib/remote'

// ponytail: identifiant d'opération pseudo-aléatoire, suffisant contre le rejeu ; expo-crypto si la synchro hors ligne arrive
export const operationId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`

export const formatScore = (score: { a: number; b: number }[] | null) =>
  (score ?? []).map((s) => `${s.a}-${s.b}`).join(' ')

type Props = {
  tournamentId: string
  match: { id: string; version: number; status: string; score: { a: number; b: number }[] | null }
  teamA: string
  teamB: string
  /** Format FFT de l'épreuve : contrôle du score avant envoi et point par point. */
  format?: string
  onSaved: () => void
}

const ENDINGS = [
  { kind: 'WALKOVER', title: 'Forfait', text: 'La paire ne s’est pas présentée avant le match' },
  { kind: 'RETIREMENT', title: 'Abandon', text: 'Match commencé, score conservé tel quel' },
  {
    kind: 'DISQUALIFIED',
    title: 'Disqualification',
    text: 'Décision du juge-arbitre, motif au rapport',
  },
] as const

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '+ set']

/** Saisie du score final d'un match : une ligne, contrôle FFT côté serveur, correction possible. */
export function ScoreEntry({ tournamentId, match, teamA, teamB, format, onSaved }: Props) {
  const [sets, setSets] = useState<SetInput[]>(match.score?.length ? match.score : [{ a: 0, b: 0 }])
  const [cell, setCell] = useState({ set: 0, side: 'a' as Side, fresh: true })
  const [points, setPoints] = useState<Side[] | null>(null)
  const code = format && isMatchFormat(format) ? format : null
  const live = code && points ? liveScore(code, points) : null
  // Sets vides (0-0) ajoutés par le clavier : ignorés
  const shown = live ? live.sets : sets.filter((x, i) => i === 0 || x.a || x.b)
  const check = code ? validateScore(code, shown) : null
  const [error, setError] = useState<string | null>(null)
  useRemoteButton(!!live && !live.winner, (a) =>
    setPoints((p) => (a === 'undo' ? (p ?? []).slice(0, -1) : [...(p ?? []), a])),
  )
  const [wo, setWo] = useState<{
    kind: 'WALKOVER' | 'RETIREMENT' | 'DISQUALIFIED'
    winner: 'a' | 'b'
    justified: 'oui' | 'non'
    reason: string
  } | null>(null)
  const path = { tournamentId, matchId: match.id }
  const done = (res: { data?: unknown; error?: unknown }) => {
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    onSaved()
  }

  async function walkover() {
    if (!wo) return
    const score = wo.kind === 'RETIREMENT' ? shown : null
    done(
      await api.POST('/tournaments/{tournamentId}/matches/{matchId}/walkover', {
        params: { path },
        body: {
          at: new Date().toISOString(),
          version: match.version,
          operationId: operationId(),
          kind: wo.kind,
          winner: wo.winner,
          justified: wo.justified === 'oui',
          reason: wo.reason || undefined,
          partialScore: score ?? undefined,
        },
      }),
    )
  }

  const simple = async (action: 'not-played' | 'reset') =>
    done(
      await api.POST(`/tournaments/{tournamentId}/matches/{matchId}/${action}`, {
        params: { path },
        body: { version: match.version, operationId: operationId() },
      }),
    )

  /** Clavier : un chiffre remplace la case (ou s'ajoute, pour 10 et plus), puis passe à la case suivante. */
  function press(key: string) {
    const next = sets.map((x) => ({ a: x.a, b: x.b }))
    const cur = next[cell.set] ?? { a: 0, b: 0 }
    if (key === '+ set') {
      setSets([...next, { a: 0, b: 0 }])
      return setCell({ set: next.length, side: 'a', fresh: true })
    }
    if (key === '⌫') {
      cur[cell.side] = Math.floor(cur[cell.side] / 10)
      setSets(next)
      return setCell({ ...cell, fresh: false })
    }
    const value = cell.fresh ? Number(key) : Math.min(cur[cell.side] * 10 + Number(key), 99)
    cur[cell.side] = value
    setSets(next)
    // Gros score possible (super jeu décisif) : on reste sur la case après un 1
    if (cell.fresh && key === '1') return setCell({ ...cell, fresh: false })
    setCell(
      cell.side === 'a'
        ? { set: cell.set, side: 'b', fresh: true }
        : { set: cell.set + 1, side: 'a', fresh: true },
    )
    if (cell.side === 'b' && cell.set + 1 >= next.length) setSets([...next, { a: 0, b: 0 }])
  }

  async function save() {
    const score = shown
    if (check && !check.ok) return setError(check.error)
    const res = await api.PUT('/tournaments/{tournamentId}/matches/{matchId}/score', {
      params: { path: { tournamentId, matchId: match.id } },
      body: {
        at: new Date().toISOString(),
        score,
        version: match.version,
        operationId: operationId(),
      },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    onSaved()
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.meta}>
        {teamA} (gauche) contre {teamB} (droite)
      </Text>
      {live ? (
        <View style={styles.live}>
          <View style={styles.board}>
            {(['a', 'b'] as const).map((side) => (
              <View key={side} style={[styles.boardRow, side === 'a' && styles.boardRowTop]}>
                <View style={styles.boardTeam}>
                  <Text style={styles.boardName} numberOfLines={1}>
                    {side === 'a' ? teamA : teamB}
                  </Text>
                  <Text style={styles.meta}>SETS {live.sets.map((x) => x[side]).join(' · ')}</Text>
                </View>
                <Text style={styles.boardGame}>{live.game[side]}</Text>
              </View>
            ))}
          </View>
          <View style={styles.zones}>
            {(['a', 'b'] as const).map((side) => (
              <Pressable
                key={side}
                accessibilityLabel={`Point pour ${side === 'a' ? teamA : teamB}`}
                disabled={!!live.winner}
                onPress={() => setPoints([...(points ?? []), side])}
                style={({ pressed }) => [
                  styles.zone,
                  side === 'a' && styles.zoneLeft,
                  pressed && styles.zoneOn,
                ]}
              >
                {({ pressed }) => (
                  <>
                    <Text style={[styles.zonePlus, pressed && styles.zoneTextOn]}>+1</Text>
                    <Text style={[styles.zoneTeam, pressed && styles.zoneTextOn]} numberOfLines={2}>
                      {side === 'a' ? teamA : teamB}
                    </Text>
                  </>
                )}
              </Pressable>
            ))}
          </View>
          <Text style={styles.meta}>
            {live.winner
              ? 'Match terminé : valide le score'
              : live.mode === 'tieBreak'
                ? 'Jeu décisif'
                : live.mode === 'superTieBreak'
                  ? 'Super jeu décisif'
                  : 'Touche le côté qui gagne le point'}
          </Text>
          <View style={styles.bar}>
            <Pressable
              onPress={() => setPoints((points ?? []).slice(0, -1))}
              accessibilityRole="button"
            >
              <Text style={styles.barUndo}>ANNULER LE POINT</Text>
            </Pressable>
            <Pressable onPress={save} disabled={!live.winner} accessibilityRole="button">
              <Text style={[styles.barSave, !live.winner && styles.barOff]}>VALIDER →</Text>
            </Pressable>
          </View>
          {Platform.OS === 'web' ? (
            <Text style={styles.meta}>
              Bouton Bluetooth : clic = gauche, double-clic = droite, appui long = annuler (ou
              flèches gauche, droite et retour).
            </Text>
          ) : null}
        </View>
      ) : (
        <>
          <View style={styles.sets}>
            {(['a', 'b'] as const).map((side) => (
              <View key={side} style={styles.setRow}>
                <Text style={styles.team} numberOfLines={1}>
                  {side === 'a' ? teamA : teamB}
                </Text>
                {sets.map((x, i) => (
                  <Pressable
                    // biome-ignore lint/suspicious/noArrayIndexKey: les sets n'ont pas d'autre identité
                    key={i}
                    accessibilityLabel={`Set ${i + 1}, ${side === 'a' ? teamA : teamB}`}
                    onPress={() => setCell({ set: i, side, fresh: true })}
                    style={[styles.box, cell.set === i && cell.side === side && styles.boxOn]}
                  >
                    <Text
                      style={[styles.digit, cell.set === i && cell.side === side && styles.digitOn]}
                    >
                      {x[side]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
          <View style={styles.keys}>
            {KEYS.map((k) => (
              <Pressable key={k} accessibilityLabel={k} onPress={() => press(k)} style={styles.key}>
                <Text style={k.length > 1 ? styles.keySmall : styles.keyText}>{k}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {check && !check.ok && (live?.winner || !live) ? (
        <Text style={styles.meta}>{check.error}</Text>
      ) : null}
      <View style={styles.inline}>
        <View style={styles.grow}>
          {live ? null : (
            <Button
              label={match.score ? 'Corriger' : 'Valider'}
              onPress={save}
              disabled={!!check && !check.ok}
            />
          )}
        </View>
        {code ? (
          <Button
            label={points ? 'Clavier' : 'Point par point'}
            variant="contour"
            onPress={() => setPoints(points ? null : [])}
          />
        ) : null}
      </View>
      {wo ? (
        <View style={styles.wo}>
          <Text style={styles.woTitle}>Fin de match anormale</Text>
          {ENDINGS.map((e) => {
            const on = wo.kind === e.kind
            return (
              <Pressable
                key={e.kind}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setWo({ ...wo, kind: e.kind })}
                style={[styles.ending, on && styles.endingOn]}
              >
                <Text style={[styles.endingTitle, on && styles.zoneTextOn]}>{e.title}</Text>
                <Text style={[styles.meta, on && styles.zoneTextOn]}>{e.text}</Text>
              </Pressable>
            )
          })}
          <Pressable
            onPress={() => simple('not-played')}
            style={styles.ending}
            accessibilityRole="button"
          >
            <Text style={styles.endingTitle}>Match non disputé</Text>
            <Text style={styles.meta}>Aucun résultat, aucun point attribué</Text>
          </Pressable>
          <Choices
            options={[
              { value: 'a', label: `Gagnant : ${teamA}` },
              { value: 'b', label: `Gagnant : ${teamB}` },
            ]}
            value={wo.winner}
            onChange={(winner) => setWo({ ...wo, winner })}
          />
          <Choices
            options={[
              { value: 'oui', label: 'Justifié' },
              { value: 'non', label: 'Non justifié' },
            ]}
            value={wo.justified}
            onChange={(justified) => setWo({ ...wo, justified })}
          />
          <Field
            label="Motif (rapport du JA)"
            value={wo.reason}
            onChangeText={(reason) => setWo({ ...wo, reason })}
          />
          <Text style={styles.meta}>Abandon : le score partiel saisi au-dessus est conservé.</Text>
          <Button label="Enregistrer" onPress={walkover} />
        </View>
      ) : null}
      <View style={styles.inline}>
        <Button
          label={wo ? 'Fermer' : 'W.O. / abandon'}
          variant="discret"
          onPress={() =>
            setWo(wo ? null : { kind: 'WALKOVER', winner: 'a', justified: 'oui', reason: '' })
          }
        />
        <Button label="Non disputé" variant="discret" onPress={() => simple('not-played')} />
        {match.status !== 'READY' && match.status !== 'PENDING' ? (
          <Button label="Annuler le résultat" variant="discret" onPress={() => simple('reset')} />
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    gap: 8,
    padding: 12,
    backgroundColor: colors.blanc,
    borderWidth: 1,
    borderColor: colors.encre,
  },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  sets: { gap: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  team: {
    flex: 1,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  box: {
    width: 64,
    height: 64,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blanc,
  },
  boxOn: { backgroundColor: colors.encre },
  digit: { fontFamily: fonts.display, fontSize: 40, color: colors.encre },
  digitOn: { color: colors.papier },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: 360 },
  key: {
    width: 110,
    height: Math.max(touch, 64),
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.papier,
  },
  keyText: { fontFamily: fonts.display, fontSize: 36, color: colors.encre },
  keySmall: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.encre },
  live: { gap: 10 },
  board: { borderWidth: 1.5, borderColor: colors.encre, borderBottomWidth: 4 },
  boardRow: { flexDirection: 'row', alignItems: 'stretch' },
  boardRowTop: { borderBottomWidth: 1.5, borderColor: colors.encre },
  boardTeam: { flex: 1, padding: 12, gap: 4, borderRightWidth: 1.5, borderColor: colors.encre },
  boardName: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 30,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  boardGame: {
    fontFamily: fonts.display,
    fontSize: 64,
    lineHeight: 76,
    color: colors.encre,
    minWidth: 96,
    textAlign: 'center',
  },
  zones: { flexDirection: 'row', minHeight: 240, borderWidth: 1.5, borderColor: colors.encre },
  zone: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: colors.papier,
  },
  zoneLeft: { borderRightWidth: 1.5, borderColor: colors.encre },
  zoneOn: { backgroundColor: colors.piste },
  zonePlus: { fontFamily: fonts.display, fontSize: 72, lineHeight: 80, color: colors.encre },
  zoneTeam: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.encre,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  zoneTextOn: { color: colors.blanc },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.encre,
    paddingHorizontal: 18,
    height: 64,
  },
  barUndo: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  barSave: { fontFamily: fonts.display, fontSize: 26, color: colors.blanc },
  barOff: { opacity: 0.4 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  wo: { gap: 8 },
  woTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  ending: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    padding: 12,
    gap: 4,
    backgroundColor: colors.papier,
  },
  endingOn: { backgroundColor: colors.encre },
  endingTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

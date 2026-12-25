import {
  Button,
  ChoiceList,
  Choices,
  colors,
  Delete,
  Field,
  fonts,
  Icon,
  Meta,
  touch,
  useToastError,
} from '@padelja/design-system'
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
import { tr } from '@/lib/i18n'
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
  {
    kind: 'WALKOVER',
    get title() {
      return tr('ja.forfait')
    },
    get text() {
      return tr('scoreEntry.paireNeEstPas')
    },
  },
  {
    kind: 'RETIREMENT',
    get title() {
      return tr('scoreEntry.abandon')
    },
    get text() {
      return tr('scoreEntry.matchCommenceScoreConserve')
    },
  },
  {
    kind: 'DISQUALIFIED',
    get title() {
      return tr('scoreEntry.disqualification')
    },
    get text() {
      return tr('scoreEntry.decisionJugeArbitreMotif')
    },
  },
] as const

/** « del » : effacer le dernier chiffre (icône Lucide). */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', '+ set']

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
  const [, setError] = useToastError()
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
    if (key === 'del') {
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
      <Meta>{tr('scoreEntry.gaucheContreDroite', { teamA, teamB })}</Meta>
      {live ? (
        <View style={styles.live}>
          <View style={styles.board}>
            {(['a', 'b'] as const).map((side) => (
              <View key={side} style={[styles.boardRow, side === 'a' && styles.boardRowTop]}>
                <View style={styles.boardTeam}>
                  <Text style={styles.boardName} numberOfLines={1}>
                    {side === 'a' ? teamA : teamB}
                  </Text>
                  <Meta>
                    {tr('scoreEntry.sets', { names: live.sets.map((x) => x[side]).join(' · ') })}
                  </Meta>
                </View>
                <Text style={styles.boardGame}>{live.game[side]}</Text>
              </View>
            ))}
          </View>
          <View style={styles.zones}>
            {(['a', 'b'] as const).map((side) => (
              <Pressable
                key={side}
                accessibilityLabel={tr('scoreEntry.pointPour', {
                  teamB: side === 'a' ? teamA : teamB,
                })}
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
          <Meta>
            {live.winner
              ? tr('scoreEntry.matchTermineValideScore')
              : live.mode === 'tieBreak'
                ? tr('scoreEntry.jeuDecisif')
                : live.mode === 'superTieBreak'
                  ? tr('scoreEntry.superJeuDecisif')
                  : tr('scoreEntry.toucheCoteQuiGagne')}
          </Meta>
          <View style={styles.bar}>
            <Pressable
              onPress={() => setPoints((points ?? []).slice(0, -1))}
              accessibilityRole="button"
            >
              <Text style={styles.barUndo}>{tr('scoreEntry.annulerPoint')}</Text>
            </Pressable>
            <Pressable onPress={save} disabled={!live.winner} accessibilityRole="button">
              <Text style={[styles.barSave, !live.winner && styles.barOff]}>
                {tr('scoreEntry.valider')}
              </Text>
            </Pressable>
          </View>
          {Platform.OS === 'web' ? <Meta>{tr('scoreEntry.boutonBluetoothClicGauche')}</Meta> : null}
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
                    accessibilityLabel={tr('scoreEntry.set', {
                      index: i + 1,
                      teamB: side === 'a' ? teamA : teamB,
                    })}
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
              <Pressable
                key={k}
                accessibilityLabel={k === 'del' ? tr('scoreEntry.effacer') : k}
                onPress={() => press(k)}
                style={styles.key}
              >
                {k === 'del' ? (
                  <Icon icon={Delete} size={22} />
                ) : (
                  <Text style={k.length > 1 ? styles.keySmall : styles.keyText}>{k}</Text>
                )}
              </Pressable>
            ))}
          </View>
        </>
      )}
      {check && !check.ok && (live?.winner || !live) ? <Meta>{check.error}</Meta> : null}
      <View style={styles.inline}>
        <View style={styles.grow}>
          {live ? null : (
            <Button
              label={match.score ? tr('ja.corriger') : tr('ja.valider')}
              onPress={save}
              disabled={!!check && !check.ok}
            />
          )}
        </View>
        {code ? (
          <Button
            label={points ? tr('scoreEntry.clavier') : tr('scoreEntry.pointParPoint')}
            variant="contour"
            onPress={() => setPoints(points ? null : [])}
          />
        ) : null}
      </View>
      {wo ? (
        <View style={styles.wo}>
          <Text style={styles.woTitle}>{tr('scoreEntry.finMatchAnormale')}</Text>
          <ChoiceList
            options={[
              ...ENDINGS.map((e) => ({ value: e.kind as string, title: e.title, detail: e.text })),
              {
                value: 'not-played',
                title: tr('scoreEntry.matchNonDispute'),
                detail: tr('scoreEntry.aucunResultatAucunPoint'),
              },
            ]}
            value={wo.kind}
            onChange={(v) =>
              v === 'not-played'
                ? simple('not-played')
                : setWo({ ...wo, kind: v as (typeof ENDINGS)[number]['kind'] })
            }
          />
          <Choices
            options={[
              { value: 'a', label: tr('scoreEntry.gagnant', { teamA }) },
              { value: 'b', label: tr('scoreEntry.gagnant2', { teamB }) },
            ]}
            value={wo.winner}
            onChange={(winner) => setWo({ ...wo, winner })}
          />
          <Choices
            options={[
              { value: 'oui', label: tr('scoreEntry.justifie') },
              { value: 'non', label: tr('scoreEntry.nonJustifie') },
            ]}
            value={wo.justified}
            onChange={(justified) => setWo({ ...wo, justified })}
          />
          <Field
            label={tr('scoreEntry.motifRapportJa')}
            value={wo.reason}
            onChangeText={(reason) => setWo({ ...wo, reason })}
          />
          <Meta>{tr('scoreEntry.abandonScorePartielSaisi')}</Meta>
          <Button label={tr('common.save')} onPress={walkover} />
        </View>
      ) : null}
      <View style={styles.inline}>
        <Button
          label={wo ? tr('common.close') : tr('scoreEntry.woAbandon')}
          variant="discret"
          onPress={() =>
            setWo(wo ? null : { kind: 'WALKOVER', winner: 'a', justified: 'oui', reason: '' })
          }
        />
        <Button
          label={tr('scoreEntry.nonDispute')}
          variant="discret"
          onPress={() => simple('not-played')}
        />
        {match.status !== 'READY' && match.status !== 'PENDING' ? (
          <Button
            label={tr('scoreEntry.annulerResultat')}
            variant="discret"
            onPress={() => simple('reset')}
          />
        ) : null}
      </View>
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
  wo: { gap: 8 },
  woTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
})

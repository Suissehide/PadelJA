import {
  ArrowUpRight,
  Button,
  colors,
  Field,
  fonts,
  Meta,
  rules,
  useToastError,
} from '@padelja/design-system'
import type { Circuit } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage } from '@/components/ToolPage'
import { SwitchBar, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'

const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Un circuit (PJA-98) : étapes ajoutées par code de tournoi, classement cumulé, page publique. */
export default function CircuitScreen() {
  const { club, id } = useLocalSearchParams<{ club: string; id: string }>()
  const desktop = useDesktop()
  const [c, setC] = useState<Circuit | null>(null)
  const [code, setCode] = useState('')
  const [group, setGroup] = useState('')
  const [, setError] = useToastError()
  const path = { clubId: club, id }
  const done = useCallback((res: { data?: Circuit; error?: unknown }) => {
    if (res.data) {
      setC(res.data)
      setError(null)
    } else setError(errorMessage(res.error))
  }, [])

  const load = useCallback(() => {
    api.GET('/clubs/{clubId}/circuits/{id}', { params: { path: { clubId: club, id } } }).then(done)
  }, [club, id, done])
  useEffect(load, [load])

  async function add() {
    done(
      await api.POST('/clubs/{clubId}/circuits/{id}/stages', { params: { path }, body: { code } }),
    )
    setCode('')
  }
  const remove = async (tournamentId: string) =>
    done(
      await api.DELETE('/clubs/{clubId}/circuits/{id}/stages/{tournamentId}', {
        params: { path: { ...path, tournamentId } },
      }),
    )

  const back = {
    label: tr('ja.circuits'),
    onPress: () => router.push({ pathname: '/circuits/[club]', params: { club } }),
  }
  if (!c)
    return (
      <ToolPage back={back} title={tr('ja.circuit')}>
        <View />
      </ToolPage>
    )

  const played = c.stages.filter((s) => s.done).length
  const shown = c.standings.find((g) => g.label === group) ?? c.standings[0]

  const stages = (
    <View>
      <Text style={[styles.h2, styles.pad]}>{tr('ja.etapes')}</Text>
      {c.stages.length ? null : (
        <Text style={[cell.muted, styles.pad]}>{tr('ja.aucuneEtapePourInstant')}</Text>
      )}
      {c.stages.map((s, i) => (
        <View key={s.tournamentId} style={styles.stage}>
          <Text style={[styles.number, s.done && styles.blue]}>{i + 1}</Text>
          <Text style={[cell.data, styles.date]}>{dayMonth(s.startsOn)}</Text>
          <View style={styles.grow}>
            <Text style={cell.name}>{s.name}</Text>
            <Text style={cell.muted}>
              {s.clubName}
              {s.city ? ` · ${s.city}` : ''}
            </Text>
          </View>
          <Text style={[cell.data, styles.code]}>{s.code}</Text>
          <Tag
            label={s.done ? tr('circuits.jouee') : tr('mine.upcoming')}
            tone={s.done ? 'plain' : 'called'}
          />
          <Button
            label={tr('ja.retirer')}
            variant="discret"
            onPress={() => remove(s.tournamentId)}
          />
        </View>
      ))}
      <View style={[styles.add, styles.pad]}>
        <View style={styles.codeField}>
          <Field
            label={tr('ja.codeTournoi')}
            value={code}
            onChangeText={setCode}
            onSubmitEditing={add}
            autoCapitalize="characters"
            placeholder="OA-171O"
          />
        </View>
        <Button
          label={tr('circuits.ajouterEtape')}
          onPress={add}
          disabled={code.trim().length < 4}
        />
        <Meta>{tr('circuits.tournoiImporteQuelClub')}</Meta>
      </View>
    </View>
  )

  const ranking = (
    <View style={styles.side}>
      <Text style={styles.h2}>{tr('player.ranking')}</Text>
      {c.standings.length > 1 ? (
        <SwitchBar
          options={c.standings.map((g) => ({ value: g.label, label: tr.label(g.label) }))}
          value={shown?.label ?? ''}
          onChange={setGroup}
        />
      ) : null}
      <Meta>
        {shown
          ? tr('circuits.premiersJouentMaster', { qualifiers: c.qualifiers })
          : tr('ja.classementApparaitApresPremiere')}
      </Meta>
      {shown?.rows.map((r, i) => {
        const lastQualified = r.qualified && !shown.rows[i + 1]?.qualified
        return (
          <View key={`${r.rank}-${r.name}`} style={[styles.rankRow, lastQualified && styles.cut]}>
            <Text style={[styles.rank, r.qualified && styles.blue]}>{r.rank}</Text>
            <Text style={[cell.data, styles.grow]}>{r.name}</Text>
            <Text style={cell.muted}>{tr('circuits.texte', { stages: r.stages })}</Text>
            <Text style={styles.rank}>{r.points}</Text>
          </View>
        )
      })}
    </View>
  )

  return (
    <ToolPage
      back={back}
      kicker={tr('circuits.etapesJoueesBaremeCode', {
        n: c.stages.length,
        played,
        names: c.scale.slice(0, 3).join('/'),
        code: c.code,
      })}
      title={c.name}
      actions={
        <Button
          label={tr('ja.pagePublique')}
          iconRight={ArrowUpRight}
          variant="contour"
          onPress={() => Linking.openURL(`${SITE_URL}/circuit/${c.code}`)}
        />
      }
    >
      {desktop ? (
        <View style={styles.columns}>
          <ScrollView style={styles.grow}>{stages}</ScrollView>
          <ScrollView style={styles.sideCol}>{ranking}</ScrollView>
        </View>
      ) : (
        <>
          {stages}
          {ranking}
        </>
      )}
    </ToolPage>
  )
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sideCol: { width: 380, flexGrow: 0, borderLeftWidth: rules.ligne, borderColor: colors.encre },
  side: { padding: 24, gap: 8 },
  pad: { paddingHorizontal: 32, paddingTop: 16 },
  h2: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.encre },
  stage: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    minHeight: 62,
    paddingHorizontal: 32,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  number: { fontFamily: fonts.display, fontSize: 28, width: 36, color: colors.encre },
  blue: { color: colors.piste },
  date: { width: 60 },
  code: { width: 90 },
  grow: { flex: 1, minWidth: 0 },
  add: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 12,
    paddingBottom: 16,
  },
  codeField: { width: 240 },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  cut: { borderBottomWidth: 3, borderColor: colors.piste },
  rank: { fontFamily: fonts.display, fontSize: 20, minWidth: 30, color: colors.encre },
})

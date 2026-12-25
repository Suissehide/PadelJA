import {
  Button,
  Choices,
  ConfirmDialog,
  colors,
  Field,
  fonts,
  Meta,
  rules,
  Switch,
} from '@padelja/design-system'
import type { Court, CourtImpact, MapItem, UpdateCourtInput } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { PlanBoard } from '@/components/ClubPlan'
import { Tag } from '@/components/Desk'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const frenchDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const todayIso = () => new Date().toISOString().slice(0, 10)

function courtDetail(c: Court) {
  return [
    c.indoor ? tr('clubCourts.couverte') : tr('ja.exterieur'),
    c.lighting && tr('clubCourts.eclairee'),
    c.isCentral && 'centrale',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Motif et date de réouverture d'une piste fermée, en une ligne. */
function closure(c: Court) {
  return [
    c.closedReason,
    c.closedUntil
      ? tr('clubCourts.jusqu', { closedUntil: frenchDay(c.closedUntil) })
      : tr('clubCourts.jusquNouvelOrdre'),
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Pistes et plan du club : la liste avec un interrupteur « Disponible » par piste, et l'aperçu du plan.
 * Rouvrir se fait d'un geste ; fermer demande jusqu'à quand, pourquoi, et montre les tournois touchés.
 */
export function ClubCourts({
  clubId,
  courts,
  canEdit,
  desktop,
  onChanged,
  onError,
}: {
  clubId: string
  courts: Court[]
  canEdit: boolean
  desktop: boolean
  onChanged: () => void
  onError: (message: string) => void
}) {
  const [items, setItems] = useState<MapItem[]>([])
  const [closing, setClosing] = useState<Court | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')

  useEffect(() => {
    api
      .GET('/clubs/{clubId}/map', { params: { path: { clubId } } })
      .then((res) => setItems(res.data?.items ?? []))
  }, [clubId])

  async function patch(court: Court, body: UpdateCourtInput) {
    const { error: failure } = await api.PATCH('/clubs/{clubId}/courts/{courtId}', {
      params: { path: { clubId, courtId: court.id } },
      body,
    })
    if (failure) return onError(errorMessage(failure))
    onChanged()
  }

  async function add() {
    if (!name.trim()) return
    const { error: failure } = await api.POST('/clubs/{clubId}/courts', {
      params: { path: { clubId } },
      body: { name: name.trim() },
    })
    if (failure) return onError(errorMessage(failure))
    setName('')
    setAdding(false)
    onChanged()
  }

  const placed = courts.filter((c) => c.mapX !== null && c.mapY !== null)
  const closed = courts.filter((c) => !c.active).length

  const list = (
    <View style={styles.list}>
      {courts.map((c) => (
        <View key={c.id} style={styles.row}>
          <Text style={[styles.number, !c.active && styles.closedText]}>P{c.position + 1}</Text>
          <View style={styles.rowText}>
            <Text style={styles.name}>{tr.label(c.name)}</Text>
            <Text style={c.active ? styles.detail : styles.closure}>
              {c.active ? courtDetail(c) : closure(c)}
            </Text>
          </View>
          {canEdit ? (
            <Switch
              value={c.active}
              onChange={(on) => (on ? patch(c, { active: true }) : setClosing(c))}
              label={tr('ja.disponible')}
              accessibilityLabel={tr('clubCourts.disponible', { name: tr.label(c.name) })}
            />
          ) : (
            <Tag
              label={c.active ? tr('ja.disponible') : tr('clubCourts.fermee')}
              tone={c.active ? 'plain' : 'late'}
            />
          )}
        </View>
      ))}
      {canEdit ? (
        adding ? (
          <View style={styles.addRow}>
            <View style={styles.grow}>
              <Field
                label={tr('clubCourts.nouvellePiste')}
                value={name}
                onChangeText={setName}
                onSubmitEditing={add}
                autoFocus
              />
            </View>
            <Button label={tr('common.add')} onPress={add} />
            <Button
              label={tr('common.cancel')}
              variant="discret"
              onPress={() => setAdding(false)}
            />
          </View>
        ) : (
          <Text style={styles.link} accessibilityRole="button" onPress={() => setAdding(true)}>
            {tr('clubCourts.ajouterPiste')}
          </Text>
        )
      ) : null}
      <Meta>{tr('clubCourts.fermerPisteIciRetire')}</Meta>
    </View>
  )

  const plan = (
    <View style={[styles.plan, desktop && styles.planDesk]}>
      <View style={styles.board}>
        {placed.length ? (
          <PlanBoard
            width={desktop ? 296 : 320}
            height={200}
            items={items}
            courts={placed.map((c) => ({
              key: c.id,
              number: c.position + 1,
              caption: c.active ? c.name : tr('clubCourts.fermee'),
              x: c.mapX ?? 0,
              y: c.mapY ?? 0,
              vertical: c.mapVertical,
              tone: c.active ? 'plan' : 'closed',
            }))}
          />
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{tr('clubCourts.pistesPasEncorePlacees')}</Text>
            <Meta>{tr('clubCourts.planSertEcranTv')}</Meta>
          </View>
        )}
      </View>
      {canEdit && courts.length ? (
        <Button
          label={placed.length ? tr('clubCourts.modifierPlan') : tr('clubCourts.placerPistes')}
          variant={placed.length ? 'noir' : 'bleu'}
          arrow
          onPress={() => router.push('/plan')}
        />
      ) : null}
    </View>
  )

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={desktop ? styles.titleDesk : styles.title}>{tr('clubCourts.pistesPlan')}</Text>
        <Text style={styles.count}>
          {tr.n('clubCourts.piste', courts.length, {
            text: closed ? tr.n('clubCourts.fermee2', closed) : '',
          })}
        </Text>
      </View>
      <View style={desktop ? styles.columns : styles.stack}>
        {list}
        {plan}
      </View>
      {closing ? (
        <CloseCourtDialog
          clubId={clubId}
          court={closing}
          onClose={() => setClosing(null)}
          onConfirm={async (closedUntil, closedReason) => {
            await patch(closing, { active: false, closedUntil, closedReason })
            setClosing(null)
          }}
        />
      ) : null}
    </View>
  )
}

/** Fermer une piste : jusqu'à une date ou jusqu'à nouvel ordre, motif, tournois et matchs touchés. */
function CloseCourtDialog({
  clubId,
  court,
  onClose,
  onConfirm,
}: {
  clubId: string
  court: Court
  onClose: () => void
  onConfirm: (closedUntil: string | null, reason: string | null) => void
}) {
  const [mode, setMode] = useState<'date' | 'open'>('date')
  const [until, setUntil] = useState('')
  const [reason, setReason] = useState('')
  const [impact, setImpact] = useState<CourtImpact | null>(null)
  const dateOk = ISO_DAY.test(until) && until >= todayIso()
  const ready = mode === 'open' || dateOk

  useEffect(() => {
    if (!ready) return setImpact(null)
    api
      .GET('/clubs/{clubId}/courts/{courtId}/impact', {
        params: {
          path: { clubId, courtId: court.id },
          query: mode === 'date' ? { until } : {},
        },
      })
      .then((res) => setImpact(res.data ?? null))
  }, [clubId, court.id, mode, until, ready])

  const touched = impact?.tournaments ?? []
  const matches = touched.reduce((n, t) => n + t.matches, 0)

  return (
    <ConfirmDialog
      open
      title={tr('clubCourts.fermerPiste', { position: court.position + 1, name: court.name })}
      confirmLabel={tr('clubCourts.fermerPiste2')}
      disabled={!ready}
      onClose={onClose}
      onConfirm={() => onConfirm(mode === 'date' ? until : null, reason.trim() || null)}
    >
      <Choices
        options={[
          { value: 'date', label: tr('clubCourts.jusquDate') },
          { value: 'open', label: tr('clubCourts.jusquNouvelOrdre2') },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'date' ? (
        <Field
          label={tr('clubCourts.fermeeJusquInclusAaaa')}
          value={until}
          onChangeText={setUntil}
          placeholder={todayIso()}
          error={until && !dateOk ? tr('clubCourts.dateFormatAaaaMm') : null}
          hint={tr('clubCourts.pisteRouvreSeuleLendemain')}
        />
      ) : null}
      <Field
        label={tr('clubCourts.motifVuEquipeClub')}
        value={reason}
        onChangeText={setReason}
        placeholder={tr('clubCourts.eclairagePanne')}
        maxLength={120}
      />
      {touched.length ? (
        <View style={styles.impact} accessibilityRole="alert">
          <Text style={styles.impactTitle}>
            {tr.n('clubCourts.matchReplanifier', matches, {
              summary:
                touched.length > 1
                  ? tr('clubCourts.tournoisConcernes', { n: touched.length })
                  : tr('clubCourts.1TournoiConcerne'),
            })}
          </Text>
          {touched.map((t) => (
            <Text key={t.id} style={styles.impactLine}>
              {tr.n('clubCourts.match', t.matches, {
                name: t.name,
                startsOn: frenchDay(t.startsOn),
              })}
            </Text>
          ))}
          <Text style={styles.impactLine}>{tr('clubCourts.cesMatchsRestentSur')}</Text>
        </View>
      ) : ready && impact ? (
        <Meta>
          {tr('clubCourts.aucunMatchPrevuSur', {
            closure: mode === 'date' ? tr('clubCourts.pendantFermeture') : '',
          })}
        </Meta>
      ) : null}
    </ConfirmDialog>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  title: { fontFamily: fonts.display, fontSize: 30, color: colors.encre },
  titleDesk: { fontFamily: fonts.display, fontSize: 48, lineHeight: 52, color: colors.encre },
  count: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  columns: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  stack: { gap: 16 },
  list: { flex: 1, minWidth: 0, gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  number: { fontFamily: fonts.display, fontSize: 30, color: colors.piste, width: 52 },
  closedText: { color: colors.alerte },
  rowText: { flex: 1, gap: 3 },
  name: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  detail: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
  closure: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.alerte },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
    paddingVertical: 8,
  },
  plan: { gap: 10 },
  planDesk: { width: 300 },
  board: {
    minHeight: 200,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  empty: { alignItems: 'center', gap: 6, padding: 16 },
  emptyTitle: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  impact: {
    gap: 4,
    padding: 12,
    borderWidth: rules.ligne,
    borderLeftWidth: 5,
    borderColor: colors.alerte,
    backgroundColor: colors.blanc,
  },
  impactTitle: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.alerte },
  impactLine: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18, color: colors.encre },
})

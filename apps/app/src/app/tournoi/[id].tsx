import {
  Button,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Status,
  Title,
} from '@padelja/design-system'
import {
  canEditEvents,
  STATUS_LABEL,
  TOURNAMENT_TRANSITIONS,
  type TournamentDetail,
  type TournamentLog,
  type TournamentStatus,
} from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, tournamentMenu, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { confirm } from '@/lib/confirm'
import { logLine } from '@/lib/tournamentLog'

const GENDER_LABEL = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const
const ORDER = Object.keys(STATUS_LABEL) as TournamentStatus[]

/** Fiche du tournoi : statut et prochaines étapes, épreuves, duplication, journal. */
export default function TournamentScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [t, setT] = useState<TournamentDetail | null>(null)
  const [log, setLog] = useState<TournamentLog[]>([])
  const [copyDate, setCopyDate] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const params = { path: { tournamentId: id } }

  const load = useCallback(async () => {
    const [detail, journal] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId: id } } }),
      api.GET('/tournaments/{tournamentId}/log', { params: { path: { tournamentId: id } } }),
    ])
    if (!detail.data) return setError(errorMessage(detail.error))
    setT(detail.data)
    setLog(journal.data ?? [])
    const next = new Date(`${detail.data.startsOn}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 7)
    setCopyDate(next.toISOString().slice(0, 10))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function go(status: TournamentStatus) {
    const { error: failure } = await api.POST('/tournaments/{tournamentId}/status', {
      params,
      body: { status },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function removeEvent(eventId: string) {
    const { error: failure } = await api.DELETE('/tournaments/{tournamentId}/events/{eventId}', {
      params: { path: { tournamentId: id, eventId } },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function duplicate() {
    const { data, error: failure } = await api.POST('/tournaments/{tournamentId}/duplicate', {
      params,
      body: { startsOn: copyDate },
    })
    if (!data) return setError(errorMessage(failure))
    router.replace({ pathname: '/tournoi/[id]', params: { id: data.id } })
  }

  async function trash() {
    if (!t) return
    const players =
      t.status === 'DRAFT' ? '' : ' Les paires inscrites sont désistées et remboursées.'
    const ok = await confirm(
      `Supprimer ${t.name} ?`,
      `Il disparaît tout de suite des pages publiques et reste récupérable 30 jours dans la corbeille.${players}`,
    )
    if (!ok) return
    const { error: failure } = await api.POST('/tournaments/{tournamentId}/trash', {
      params,
      body: { reason: reason.trim() },
    })
    if (failure) return setError(errorMessage(failure))
    router.replace({ pathname: '/corbeille', params: { id } })
  }

  if (!t)
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.content}>
          <Meta>{error ?? 'Chargement…'}</Meta>
        </View>
      </SafeAreaView>
    )

  const transitions = TOURNAMENT_TRANSITIONS[t.status]
  const forward = transitions.filter((s) => ORDER.indexOf(s) > ORDER.indexOf(t.status))
  const back = transitions.filter((s) => ORDER.indexOf(s) < ORDER.indexOf(t.status))

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        {desktop ? null : (
          <View style={styles.mHead}>
            <Pressable accessibilityRole="link" onPress={() => router.replace('/')}>
              <Text style={styles.mBack}>← Tous les tournois</Text>
            </Pressable>
            <Text style={styles.mTitle}>{t.name}</Text>
            <Text style={styles.mBack}>
              {STATUS_LABEL[t.status].toUpperCase()} · CODE {t.code}
            </Text>
          </View>
        )}
        {desktop ? null : (
          <View>
            <Text style={styles.mMenuTitle}>Menu du tournoi</Text>
            {tournamentMenu(t.id, t.events[0]?.id, t.clubId, 'tournoi').map((g) => (
              <View key={g.label}>
                {g.label ? <Text style={styles.mGroup}>{g.label}</Text> : null}
                {g.items
                  .filter((i) => !i.selected)
                  .map((i) => (
                    <Pressable
                      key={i.label}
                      accessibilityRole="link"
                      onPress={() => router.push(i.href)}
                      style={styles.mItem}
                    >
                      <Text style={styles.mItemLabel}>{i.label}</Text>
                      <Text style={styles.mItemLabel}>→</Text>
                    </Pressable>
                  ))}
              </View>
            ))}
          </View>
        )}
        {desktop ? (
          <Header style={desktop && deskScreen.header}>
            <Kicker style={desktop && deskScreen.kicker}>
              {t.startsOn === t.endsOn ? t.startsOn : `${t.startsOn} → ${t.endsOn}`} · CODE {t.code}{' '}
              · RÈGLES {t.rulesVersion}
            </Kicker>
            <Title style={desktop && deskScreen.title}>{t.name.toUpperCase()}</Title>
          </Header>
        ) : null}
        <DeskBody desktop={desktop}>
          <Status
            status={t.status === 'IN_PROGRESS' ? 'direct' : 'appele'}
            label={STATUS_LABEL[t.status].toUpperCase()}
          />
          {error ? <ErrorText>{error}</ErrorText> : null}
          {forward.map((s) => (
            <Button key={s} label={STATUS_LABEL[s]} arrow onPress={() => go(s)} />
          ))}
          {back.map((s) => (
            <Button
              key={s}
              label={`Revenir à « ${STATUS_LABEL[s]} »`}
              variant="discret"
              onPress={() => go(s)}
            />
          ))}

          <Text style={styles.section}>
            ÉPREUVES · {t.events.reduce((n, e) => n + e.maxTeams, 0)} PAIRES MAX ·{' '}
            {t.courtIds.length} PISTES · {t.dayStartsAt}–{t.dayEndsAt}
          </Text>
          {t.events.map((e) => (
            <Pressable
              key={e.id}
              accessibilityRole="link"
              onPress={() =>
                router.push({ pathname: '/epreuve/[id]', params: { id: e.id, tournamentId: t.id } })
              }
              style={styles.row}
            >
              <Text style={styles.eventCode}>
                {e.category} {GENDER_LABEL[e.gender]}
              </Text>
              <Meta style={styles.grow}>
                {e.ageGroup === 'SENIOR' ? '' : `${e.ageGroup} · `}Format {e.matchFormat} ·{' '}
                {e.maxTeams} paires
                {e.priceCents ? ` · ${e.priceCents / 100} €` : ''}
                {e.blockedSpots ? ` · ${e.blockedSpots} bloquées` : ''} · paires →
              </Meta>
              {canEditEvents(t.status) && t.events.length > 1 ? (
                <Button label="Retirer" variant="discret" onPress={() => removeEvent(e.id)} />
              ) : null}
            </Pressable>
          ))}
          {canEditEvents(t.status) ? (
            <Button
              label="Importer un export MOJA"
              variant="contour"
              onPress={() => router.push({ pathname: '/import', params: { tournamentId: t.id } })}
            />
          ) : null}
          {!canEditEvents(t.status) ? (
            <Meta>Tableaux publiés : les épreuves ne se modifient plus.</Meta>
          ) : null}
          {desktop ? (
            <Button
              label="Planning des matchs"
              variant="contour"
              onPress={() => router.push({ pathname: '/planning/[id]', params: { id: t.id } })}
            />
          ) : null}
          {desktop ? (
            <Button
              label="Convocations"
              variant="contour"
              onPress={() => router.push({ pathname: '/convocations/[id]', params: { id: t.id } })}
            />
          ) : null}
          <Button
            label="Page publique"
            variant="contour"
            onPress={() => router.push({ pathname: '/t/[code]', params: { code: t.code } })}
          />
          <Button
            label="Mode TV (écran du club)"
            variant="contour"
            onPress={() => router.push({ pathname: '/tv/[code]', params: { code: t.code } })}
          />
          <Button
            label="Arbitres et adjoints"
            variant="contour"
            onPress={() => router.push({ pathname: '/arbitres/[id]', params: { id: t.id } })}
          />
          <Button
            label="Pointage des paires"
            variant="contour"
            onPress={() => router.push({ pathname: '/pointage/[id]', params: { id: t.id } })}
          />
          <Button
            label="Affiche d’annonce"
            variant="contour"
            onPress={() => router.push({ pathname: '/affiche/[code]', params: { code: t.code } })}
          />
          <Button
            label="Bilan du tournoi"
            variant="contour"
            onPress={() => router.push({ pathname: '/bilan/[id]', params: { id: t.id } })}
          />
          {desktop ? (
            <Button
              label="Rapport du JA et note de frais"
              variant="contour"
              onPress={() => router.push({ pathname: '/rapport/[id]', params: { id: t.id } })}
            />
          ) : null}
          {desktop ? (
            <Button
              label="Tableau de bord jour J"
              variant="contour"
              onPress={() => router.push({ pathname: '/jour-j/[id]', params: { id: t.id } })}
            />
          ) : null}
          {desktop ? (
            <Button
              label="Caisse et récapitulatif"
              variant="contour"
              onPress={() => router.push({ pathname: '/caisse/[id]', params: { id: t.id } })}
            />
          ) : null}
          <Button
            label="Terrains et lancement"
            variant="contour"
            onPress={() => router.push({ pathname: '/terrains/[id]', params: { id: t.id } })}
          />
          {t.status === 'FINISHED' || t.status === 'EXPORTED' || t.status === 'IN_PROGRESS' ? (
            <Button
              label="Classement final et export MOJA"
              variant="contour"
              onPress={() => router.push({ pathname: '/classement/[id]', params: { id: t.id } })}
            />
          ) : null}

          <Text style={styles.section}>DUPLIQUER</Text>
          <Meta>Mêmes épreuves, pistes et horaires, dates décalées, aucune paire reprise.</Meta>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label="Nouvelle date de début"
                value={copyDate}
                onChangeText={setCopyDate}
                placeholder="AAAA-MM-JJ"
              />
            </View>
            <Button label="Dupliquer" variant="contour" onPress={duplicate} />
          </View>

          <Text style={styles.section}>SUPPRIMER LE TOURNOI</Text>
          <Meta>
            Il disparaît des pages publiques : les joueurs voient « tournoi annulé » et le motif.
            Récupérable 30 jours depuis la corbeille, puis effacé.
          </Meta>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label="Motif montré aux joueurs"
                value={reason}
                onChangeText={setReason}
                placeholder="Travaux sur les pistes 3 et 4"
              />
            </View>
            <Button
              label="Supprimer"
              variant="contour"
              disabled={reason.trim().length < 3}
              onPress={trash}
            />
          </View>

          <Text style={styles.section}>JOURNAL DES ACTIONS</Text>
          {log.map((l) => (
            <View key={l.id} style={styles.logRow}>
              <Text style={styles.logTime}>
                {new Date(l.createdAt).toLocaleString('fr-FR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
              <Text style={styles.logText}>{logLine(l)}</Text>
            </View>
          ))}
          <Button label="Accueil" variant="discret" onPress={() => router.replace('/')} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  mHead: {
    backgroundColor: colors.piste,
    marginHorizontal: -20,
    marginTop: -20,
    padding: 16,
    gap: 4,
  },
  mBack: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  mTitle: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 38,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  mMenuTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mGroup: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    marginTop: 12,
    marginBottom: 4,
  },
  mItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
  },
  mItemLabel: { fontFamily: fonts.monoMedium, fontSize: 15, color: colors.encre },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 16,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  eventCode: { fontFamily: fonts.display, fontSize: 28, color: colors.piste, minWidth: 96 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  logRow: {
    flexDirection: 'row',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 8,
  },
  logTime: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre, width: 100 },
  logText: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
})

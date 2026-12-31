import {
  Button,
  Choices,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { ClubPayments, Court, MyClub } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { BrandSettings } from '@/components/BrandSettings'
import { ClubCourts } from '@/components/ClubCourts'
import { useClubTeam } from '@/components/ClubTeam'
import { ClubTools } from '@/components/ClubTools'
import { desk } from '@/components/Desk'
import { NoClub } from '@/components/Onboarding'
import { ProvisionalClub } from '@/components/ProvisionalClub'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { CURRENT_CLUB, chooseClub, storage } from '@/lib/storage'

/** Club, pistes et équipe (maquette Web 13). Un JAP de plusieurs clubs change de club d'un geste. */
export default function ClubScreen() {
  const desktop = useDesktop()
  const [clubs, setClubs] = useState<MyClub[] | null>(null)
  const [clubId, setClubId] = useState<string | null>(null)
  const [courts, setCourts] = useState<Court[]>([])
  const [, setError] = useToastError()
  const [, setMessage] = useToastSuccess()
  const [payments, setPayments] = useState<ClubPayments | null>(null)

  const { vue } = useLocalSearchParams<{ vue?: string }>()
  const club = clubs?.find((c) => c.id === clubId)
  const isAdmin = club?.roles.includes('ADMIN') ?? false
  const canEdit = isAdmin || (club?.roles.includes('JAP') ?? false)

  const loadClubs = useCallback(async () => {
    const { data, error: failure } = await api.GET('/clubs')
    if (!data) return setError(errorMessage(failure))
    setClubs(data)
    const saved = await storage.get(CURRENT_CLUB)
    setClubId(data.find((c) => c.id === saved)?.id ?? data[0]?.id ?? null)
  }, [])

  useEffect(() => {
    loadClubs()
  }, [loadClubs])

  // Mes rôles changent quand je lâche un rôle ou quitte le club : la liste des clubs est rechargée
  const team = useClubTeam({ club, desktop, onMineChanged: loadClubs })

  const load = useCallback(async () => {
    if (!clubId || !club) return
    const params = { path: { clubId } }
    const c = await api.GET('/clubs/{clubId}/courts', { params })
    if (club.roles.some((r) => r !== 'ASSISTANT')) {
      setPayments((await api.GET('/clubs/{clubId}/payments', { params })).data ?? null)
    }
    setCourts(c.data ?? [])
  }, [clubId, club])

  useEffect(() => {
    load()
  }, [load])

  function choose(id: string) {
    setClubId(id)
    setError(null)
    setMessage(null)
    chooseClub(id)
  }

  // Sans club (maquette Web · JA sans données, JV-C) : créer le sien ou s'y faire inviter
  if (clubs && clubs.length === 0)
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView>
          {desktop ? (
            <PageHeader kicker={tr('ja.pasEncoreClub')} title={tr('profile.club')} />
          ) : (
            <View style={styles.content}>
              <Title>{tr('nav.club')}</Title>
            </View>
          )}
          <NoClub desktop={desktop} />
        </ScrollView>
      </SafeAreaView>
    )

  if (vue === 'identite' && club && desktop)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('club.nomLogoCouleurAdresse', { name: club.name })}
          title={tr('ja.identite')}
        />
        {isAdmin ? (
          <BrandSettings key={club.id} club={club} desktop onSaved={loadClubs} />
        ) : (
          <View style={styles.pad}>
            <Text style={desk.body}>{tr('club.seulAdministrateurClubRegle')}</Text>
          </View>
        )}
      </View>
    )

  if (vue === 'identite' && club)
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
          <Header style={desktop && deskScreen.header}>
            <Kicker style={desktop && deskScreen.kicker}>
              {tr('club.nomLogoCouleurAdresse2', { name: club.name.toUpperCase() })}
            </Kicker>
            <Title style={desktop && deskScreen.title}>{tr('club.identite')}</Title>
          </Header>
          <DeskBody desktop={desktop}>
            {isAdmin ? (
              <BrandSettings key={club.id} club={club} onSaved={loadClubs} />
            ) : (
              <Meta>{tr('club.seulAdministrateurClubRegle')}</Meta>
            )}
          </DeskBody>
        </ScrollView>
      </SafeAreaView>
    )

  if (desktop && club) {
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${club.name} · ${tr.n('ja.piste', courts.length)} · ${tr.n('club.membre', team.count)}`}
          title={tr('profile.club')}
        >
          {clubs && clubs.length > 1 ? (
            <Choices
              options={clubs.map((c) => ({ value: c.id, label: c.name }))}
              value={clubId}
              onChange={choose}
            />
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            <ClubCourts
              clubId={club.id}
              courts={courts}
              canEdit={canEdit}
              desktop
              onChanged={load}
              onError={(m) => setError(m)}
            />
            {canEdit && club.provisional ? (
              <ProvisionalClub key={club.id} club={club} desktop onSaved={loadClubs} />
            ) : canEdit ? (
              <>
                <Text style={styles.deskSection}>{tr('club.outilsClub')}</Text>
                <ClubTools
                  club={club}
                  payments={payments}
                  onPayments={setPayments}
                  onError={(m) => setError(m)}
                  desktop
                />
              </>
            ) : null}
          </ScrollView>
          <View style={styles.team}>
            <ScrollView style={styles.grow}>
              <Text style={styles.band}>{tr('club.equipeRoles')}</Text>
              {team.list}
            </ScrollView>
            {team.form}
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {club
              ? `${club.name.toUpperCase()} · ${tr.n('ja.pisteMaj', courts.length)} · ${tr.n('ja.membreMaj', team.count)}`
              : ' '}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('nav.club')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {clubs && clubs.length > 1 ? (
            <Choices
              options={clubs.map((c) => ({ value: c.id, label: c.name }))}
              value={clubId}
              onChange={choose}
            />
          ) : null}
          {club && (club.address || club.city || club.openingHours) ? (
            <Meta>
              {[club.address, club.city].filter(Boolean).join(', ')}
              {club.openingHours ? `\n${club.openingHours}` : ''}
            </Meta>
          ) : null}

          {club ? (
            <ClubCourts
              clubId={club.id}
              courts={courts}
              canEdit={canEdit}
              desktop={false}
              onChanged={load}
              onError={(m) => setError(m)}
            />
          ) : null}
          {canEdit && club?.provisional ? (
            <ProvisionalClub key={club.id} club={club} desktop={false} onSaved={loadClubs} />
          ) : canEdit && club ? (
            <>
              <Text style={styles.section}>{tr('club.outilsClub')}</Text>
              <ClubTools
                club={club}
                payments={payments}
                onPayments={setPayments}
                onError={(m) => setError(m)}
                desktop={false}
              />
              {isAdmin ? <BrandSettings key={club.id} club={club} onSaved={loadClubs} /> : null}
            </>
          ) : null}

          <Text style={styles.section}>{tr('club.equipeRoles2')}</Text>
          {team.list}
          {team.form}

          <Button
            label={tr('club.creerAutreClub')}
            variant="discret"
            onPress={() => router.push('/club-nouveau')}
          />
          <Button
            label={tr('sansClub.titre')}
            variant="discret"
            onPress={() => router.push('/club-provisoire')}
          />
          <BackButton onPress={() => router.replace('/')} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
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
  courtNumber: { fontFamily: fonts.display, fontSize: 40, color: colors.piste, width: 64 },
  rowText: { flex: 1, gap: 4 },
  rowTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
  band: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  deskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  addRow: { alignItems: 'flex-end' },
  courtCell: { width: 90 },
  pad: { padding: 32, gap: 12 },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  hover: { backgroundColor: colors.blanc },
  deskMain: { padding: 32, gap: 20 },
  deskSection: {
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 52,
    color: colors.encre,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
    marginTop: 12,
  },
  team: { width: 540, borderLeftWidth: 1.5, borderColor: colors.encre },
})

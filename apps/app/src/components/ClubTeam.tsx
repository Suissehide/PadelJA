import {
  Choices,
  colors,
  Field,
  fonts,
  MemberRow,
  Meta,
  rules,
  useToast,
} from '@padelja/design-system'
import {
  CLUB_ROLE_ORDER,
  type ClubRole,
  checkTeamChange,
  type Invitation,
  type Member,
  type MyClub,
  manageableRoles,
  teamPowers,
} from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { DeskButton, desk } from '@/components/Desk'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

export const ROLE_LABEL: Record<ClubRole, string> = {
  get ADMIN() {
    return tr('clubTeam.adminClub')
  },
  JAP: 'JAP',
  get ASSISTANT() {
    return tr('clubTeam.adjoint')
  },
}

const ROLE_HELP: Record<ClubRole, string> = {
  get ADMIN() {
    return tr('clubTeam.adminClubIdentitePistes')
  },
  get JAP() {
    return tr('clubTeam.japCreeDirigeTournois')
  },
  get ASSISTANT() {
    return tr('clubTeam.adjointSaisitScoresAppelle')
  },
}

type Person = { userId: string; name: string; email: string; roles: ClubRole[] }

/** Un même membre peut cumuler plusieurs rôles : une ligne par personne, rôles dans l'ordre admin, JAP, adjoint. */
function byPerson(members: Member[]): Person[] {
  const people = new Map<string, Person>()
  for (const m of members) {
    const p = people.get(m.userId) ?? { userId: m.userId, name: m.name, email: m.email, roles: [] }
    p.roles.push(m.role)
    people.set(m.userId, p)
  }
  return [...people.values()].map((p) => ({
    ...p,
    roles: CLUB_ROLE_ORDER.filter((r) => p.roles.includes(r)),
  }))
}

/**
 * « Équipe et rôles » du club : chacun voit l'équipe ; l'admin gère tous les rôles, le JAP les adjoints,
 * chacun peut quitter le club. Les règles viennent de @padelja/shared (checkTeamChange), que l'API applique aussi.
 * Renvoie la liste et le formulaire d'invitation, que l'écran place (colonne de droite au bureau, à la suite sur mobile).
 */
export function useClubTeam({
  club,
  desktop,
  onMineChanged,
}: {
  club: MyClub | undefined
  desktop?: boolean
  /** Mes propres rôles ont changé (ou j'ai quitté le club) : recharger la liste des clubs. */
  onMineChanged: () => void
}) {
  const toast = useToast()
  const [meId, setMeId] = useState<string | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [role, setRole] = useState<ClubRole>('ASSISTANT')
  const clubId = club?.id
  const mine = club?.roles ?? []
  const allowed = manageableRoles(mine)
  const canInvite = allowed.length > 0

  const load = useCallback(async () => {
    if (!clubId) return
    const p = { path: { clubId } }
    const [m, i] = await Promise.all([
      api.GET('/clubs/{clubId}/members', { params: p }),
      canInvite ? api.GET('/clubs/{clubId}/invitations', { params: p }) : null,
    ])
    setMembers(m.data ?? [])
    setInvitations(i?.data ?? [])
  }, [clubId, canInvite])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    api.GET('/me').then(({ data }) => setMeId(data?.id ?? null))
  }, [])

  const people = byPerson(members)
  const adminCount = people.filter((p) => p.roles.includes('ADMIN')).length

  async function setRoles(p: Person, roles: ClubRole[]) {
    if (!club) return
    setBusy(p.userId)
    const self = p.userId === meId
    const res = roles.length
      ? await api.PUT('/clubs/{clubId}/members/{userId}', {
          params: { path: { clubId: club.id, userId: p.userId } },
          body: { roles },
        })
      : await api.DELETE('/clubs/{clubId}/members/{userId}', {
          params: { path: { clubId: club.id, userId: p.userId } },
        })
    setBusy(null)
    if (!res.data) return toast.error(errorMessage(res.error))
    setMembers(res.data)
    const who = p.name || p.email
    if (!roles.length)
      toast.success(
        self
          ? tr('clubTeam.vousAvezQuitte', { name: club.name })
          : tr('clubTeam.retireClub', { who }),
      )
    else
      toast.success(
        tr('clubTeam.roles', {
          who: self ? tr('clubTeam.vous') : who,
          names: roles.map((r) => ROLE_LABEL[r]).join(', '),
        }),
      )
    if (self) onMineChanged()
  }

  function toggle(p: Person, r: ClubRole) {
    const roles = p.roles.includes(r) ? p.roles.filter((x) => x !== r) : [...p.roles, r]
    if (!roles.length) return toast.info(tr('clubTeam.membreGardeMoinsRole'))
    setRoles(
      p,
      CLUB_ROLE_ORDER.filter((x) => roles.includes(x)),
    )
  }

  async function invite() {
    if (!clubId) return
    const { data, error } = await api.POST('/clubs/{clubId}/invitations', {
      params: { path: { clubId } },
      body: { email: email.trim(), role },
    })
    if (!data) return toast.error(errorMessage(error))
    setEmail('')
    toast.success(tr('clubTeam.invitationEnvoyee', { email: data.email }))
    load()
  }

  async function revoke(i: Invitation) {
    if (!clubId) return
    const { error } = await api.DELETE('/clubs/{clubId}/invitations/{invitationId}', {
      params: { path: { clubId, invitationId: i.id } },
    })
    if (error) return toast.error(errorMessage(error))
    toast.success(tr('clubTeam.invitationRevoquee', { email: i.email }))
    load()
  }

  const rowStyle = desktop ? styles.deskRow : undefined
  const roleOptions = CLUB_ROLE_ORDER.filter((r) => allowed.includes(r)).map((r) => ({
    value: r,
    label: ROLE_LABEL[r],
  }))

  const list = (
    <>
      <View style={desktop ? styles.deskNote : styles.note}>
        <Meta>{tr.label(teamPowers(mine))}</Meta>
      </View>
      {people.map((p) => {
        const self = p.userId === meId
        const change = (after: ClubRole[]) =>
          checkTeamChange({ actorRoles: mine, self, before: p.roles, after, adminCount })
        // Une pastille n'est active que si l'API acceptera le geste
        const roles = CLUB_ROLE_ORDER.filter((r) => p.roles.includes(r) || allowed.includes(r)).map(
          (r) => {
            const on = p.roles.includes(r)
            const after = on ? p.roles.filter((x) => x !== r) : [...p.roles, r]
            return {
              value: r,
              label: ROLE_LABEL[r],
              on,
              editable: after.length > 0 && !change(after),
            }
          },
        )
        // Rôles qu'on ne peut pas donner : on ne propose que ceux déjà tenus
        const shown = roles.filter((r) => r.on || r.editable)
        const removable = !change([])
        return (
          <MemberRow
            key={p.userId}
            name={p.name || p.email}
            detail={p.name ? p.email : undefined}
            you={self}
            roles={shown}
            onToggleRole={(v) => toggle(p, v as ClubRole)}
            action={removable ? (self ? tr('clubTeam.quitterClub') : tr('ja.retirer')) : undefined}
            confirm={
              self
                ? tr('clubTeam.quitterVousPerdrezAcces', { name: club?.name })
                : tr('clubTeam.retirerClub', { email: p.name || p.email })
            }
            onAction={() => setRoles(p, [])}
            busy={busy === p.userId}
            style={rowStyle}
          />
        )
      })}
      {invitations.map((i) => (
        <MemberRow
          key={i.id}
          name={i.email}
          detail={tr('clubTeam.expire', {
            value: new Date(i.expiresAt).toLocaleDateString(localeTag()),
          })}
          roles={[{ value: i.role, label: ROLE_LABEL[i.role], on: false }]}
          badge={tr('clubTeam.invitationEnvoyee2')}
          action={allowed.includes(i.role) ? tr('clubTeam.revoquer') : undefined}
          onAction={() => revoke(i)}
          style={rowStyle}
        />
      ))}
    </>
  )

  const form = canInvite ? (
    <View style={desktop ? styles.deskInvite : styles.invite}>
      {desktop ? (
        <Text style={desk.h2}>{tr('clubTeam.inviter')}</Text>
      ) : (
        <Text style={styles.section}>{tr('clubTeam.inviter2')}</Text>
      )}
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('player.email')}
            value={email}
            onChangeText={setEmail}
            placeholder="adjoint@club.fr"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        <DeskButton
          label={tr('clubTeam.inviter3', { text: ROLE_LABEL[role].toLowerCase() })}
          onPress={invite}
        />
      </View>
      {roleOptions.length > 1 ? (
        <Choices options={roleOptions} value={role} onChange={setRole} />
      ) : null}
      <Meta>{ROLE_HELP[role]}</Meta>
    </View>
  ) : null

  return { list, form, count: people.length, reload: load }
}

const styles = StyleSheet.create({
  deskRow: { paddingHorizontal: 32, paddingVertical: 16, borderBottomWidth: 1.5 },
  note: { paddingTop: 4 },
  deskNote: { paddingHorizontal: 32, paddingTop: 16 },
  invite: { gap: 12 },
  deskInvite: { padding: 32, gap: 12, borderTopWidth: 1.5, borderColor: colors.encre },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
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
})

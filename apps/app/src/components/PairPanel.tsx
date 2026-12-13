import {
  Button,
  CardSetting,
  Choices,
  ConfirmDialog,
  Dialog,
  Field,
  FieldLabel,
  fonts,
  Menu,
  type MenuItem,
  Meta,
  PersonCard,
  SidePanel,
  StateTile,
  Status,
  useTheme,
} from '@padelja/design-system'
import { womanInMenRanking } from '@padelja/fft-rules'
import type {
  AvailabilitySlots,
  ClubPlayer,
  ManualStatus,
  RegistrationDetail,
} from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import {
  emptyPlayer,
  isFilled,
  type PlayerForm,
  PlayerSlot,
  rankLabel,
} from '@/components/PlayerPicker'
import { type Tag, TagEditor } from '@/components/RegistrationTags'

export const STATUSES: { value: ManualStatus; label: string }[] = [
  { value: 'CONFIRMED', label: 'Titulaire' },
  { value: 'QUALIFYING', label: 'Qualif.' },
  { value: 'WILDCARD', label: 'WC' },
  { value: 'WAITLIST', label: 'Attente' },
]
const STATUS_LABEL: Record<RegistrationDetail['status'], string> = {
  CONFIRMED: 'Titulaire',
  QUALIFYING: 'Qualif.',
  WILDCARD: 'WC',
  WAITLIST: 'Attente',
  WITHDRAWN: 'Désistée',
  PENDING_VALIDATION: 'À valider',
  SOLO: 'Seul',
}
const NAME_SHOWN: { value: 'show' | 'hide'; label: string }[] = [
  { value: 'show', label: 'Affiché' },
  { value: 'hide', label: 'Masqué' },
]
type TabKey = 'joueurs' | 'dispos' | 'notes'
const TABS: { key: TabKey; label: string }[] = [
  { key: 'joueurs', label: 'Joueurs' },
  { key: 'dispos', label: 'Disponibilités' },
  { key: 'notes', label: 'Notes' },
]

export const euros = (c: number) =>
  (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
export const pairNames = (r: RegistrationDetail) => r.players.map((p) => p.lastName).join(' / ')
export const statusLabel = (r: RegistrationDetail) =>
  r.forfeited
    ? 'Forfait'
    : r.status === 'WILDCARD' && r.wildcardNumber
      ? `WC${r.wildcardNumber}`
      : STATUS_LABEL[r.status]

/** Actions du panneau : chacune renvoie true si le serveur l'a acceptée (l'erreur part en toast). */
export type PairActions = {
  setStatus: (s: ManualStatus) => Promise<boolean>
  setHideName: (position: 1 | 2, hide: boolean) => Promise<boolean>
  setSlots: (v: AvailabilitySlots) => void
  setTags: (tags: Tag[]) => Promise<boolean>
  replacePlayer: (position: 1 | 2, player: PlayerForm) => Promise<boolean>
  checkIn: (present: boolean) => Promise<boolean>
  cash: () => void
  swap: (seed: number, reason: string) => Promise<boolean>
  withdraw: () => Promise<boolean>
  forfeit: (justified: boolean, reason: string) => Promise<boolean>
  refund: (paymentId: string, cents?: number) => Promise<boolean>
  /** Tarif d'un joueur : un tarif de l'épreuve, BASE (plein tarif) ou null (d'office). */
  setRate: (shareId: string, rateId: string | null) => Promise<boolean>
}

type Ask =
  | { kind: 'swap' }
  | { kind: 'withdraw' }
  | { kind: 'forfeit'; justified: boolean }
  | { kind: 'refund'; paymentId: string; left: number }

type Share = RegistrationDetail['shares'][number]
/** Tarif et règlement d'un joueur, sur sa fiche. */
const shareFacts = (s?: Share) =>
  s
    ? [
        {
          label: 'Tarif',
          value: `${euros(s.priceCents)}${s.rateLabel ? ` (${s.rateLabel})` : ''} · ${
            s.paidCents >= s.priceCents ? 'réglé' : `reste ${euros(s.priceCents - s.paidCents)}`
          }`,
        },
      ]
    : []
const rateChoice = (s?: Share) => (!s?.rateManual ? 'AUTO' : (s.rateId ?? 'BASE'))

/** Poids d'une paire : somme des classements, joueuse convertie en épreuve Messieurs ; null si un NC. */
function weightOf(players: { ranking: number | null; sex: 'M' | 'F' }[], men: boolean) {
  let sum = 0
  for (const p of players) {
    const r = men && p.sex === 'F' ? womanInMenRanking(p.ranking) : p.ranking
    if (!r) return null
    sum += r
  }
  return sum
}

/**
 * Détail d'une paire dans le panneau latéral (maquette « Web · Paires ») : en-tête (n°, noms, présence, paiement),
 * onglets Joueurs, Disponibilités, Notes ; les actions irréversibles dans « Actions », avec confirmation.
 */
export function PairPanel({
  open,
  reg,
  eventLabel,
  men,
  position,
  onClose,
  present,
  due,
  book,
  clubId,
  nextWaiting,
  rates = [],
  actions,
}: {
  /** Panneau ouvert ; fermé, il garde la dernière paire le temps de son animation de sortie. */
  open: boolean
  reg: RegistrationDetail | null
  /** « P250 M ». */
  eventLabel: string
  /** Épreuve Messieurs : une joueuse y compte au classement converti. */
  men: boolean
  position: { index: number; total: number; onPrev: () => void; onNext: () => void }
  onClose: () => void
  present?: boolean
  /** Reste à payer en centimes ; undefined : inconnu. */
  due?: number
  book: ClubPlayer[]
  /** Club du tournoi, pour retrouver un profil joueur partagé par la licence. */
  clubId?: string
  /** Première paire en attente, à qui la place est proposée en cas de désistement. */
  nextWaiting?: string
  /** Tarifs réduits de l'épreuve (par joueur). */
  rates?: { id: string; label: string; priceCents: number }[]
  actions: PairActions
}) {
  const c = useTheme()
  const [tab, setTab] = useState<TabKey>('joueurs')
  const [replacing, setReplacing] = useState<{ position: 1 | 2; player: PlayerForm } | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [form, setForm] = useState({ seed: '', reason: '', amount: '' })
  const [busy, setBusy] = useState(false)
  // Autre paire (↑ ↓) : on quitte le remplacement en cours, l'onglet reste le même
  const regId = reg?.id
  // biome-ignore lint/correctness/useExhaustiveDependencies: remise à zéro au changement de paire
  useEffect(() => {
    setReplacing(null)
    setAsk(null)
  }, [regId])

  if (!reg) return null
  const r = reg

  const close = () => {
    setAsk(null)
    setForm({ seed: '', reason: '', amount: '' })
  }
  const run = async (op: () => Promise<boolean>) => {
    setBusy(true)
    const ok = await op()
    setBusy(false)
    if (ok) close()
  }

  const menu: MenuItem[] = [
    ...(r.seed
      ? [
          {
            label: 'Échanger le n° avec une autre paire',
            detail: 'Motif obligatoire, noté au journal',
            onPress: () => setAsk({ kind: 'swap' }),
          },
        ]
      : []),
    {
      label: 'Désister la paire',
      detail: 'Libère la place, propose-la à la liste d’attente',
      danger: true,
      onPress: () => setAsk({ kind: 'withdraw' }),
    },
    ...(r.forfeited
      ? []
      : [
          {
            label: 'Forfait justifié',
            detail: 'Certificat ou motif accepté',
            danger: true,
            onPress: () => setAsk({ kind: 'forfeit', justified: true }),
          },
          {
            label: 'Forfait non justifié',
            detail: 'Signalé dans le rapport du JA',
            danger: true,
            onPress: () => setAsk({ kind: 'forfeit', justified: false }),
          },
        ]),
    ...r.payments
      .filter((p) => p.refundedCents < p.amountCents && p.status !== 'DISPUTED')
      .map((p) => ({
        label: `Rembourser le paiement en ligne (${euros(p.amountCents - p.refundedCents)})`,
        detail: 'Tout ou partie, sur la carte du joueur',
        danger: true,
        onPress: () =>
          setAsk({ kind: 'refund', paymentId: p.id, left: p.amountCents - p.refundedCents }),
      })),
  ]

  const names = pairNames(r)
  const forfeitAsk = ask?.kind === 'forfeit' ? ask : null
  const refundAsk = ask?.kind === 'refund' ? ask : null

  // Remplacement : poids de la paire avec le nouveau joueur, quand les deux classements sont connus
  const kept = replacing ? r.players[replacing.position === 1 ? 1 : 0] : undefined
  const newWeight =
    replacing && kept && isFilled(replacing.player)
      ? weightOf(
          [
            kept,
            {
              ranking: replacing.player.ranking ? Number(replacing.player.ranking) : null,
              sex: replacing.player.sex,
            },
          ],
          men,
        )
      : null

  const head = (
    <>
      <View style={styles.title}>
        <Text style={[styles.seed, { color: c.piste }]}>
          {r.seed ? String(r.seed).padStart(2, '0') : '—'}
        </Text>
        <View style={styles.grow}>
          <Text style={[styles.names, { color: c.encre }]} numberOfLines={2}>
            {names}
          </Text>
          <View style={styles.meta}>
            <Status
              status={r.forfeited ? 'forfait' : 'appele'}
              label={statusLabel(r).toUpperCase()}
            />
            <Meta>
              Poids {r.weight?.toLocaleString('fr-FR') ?? '—'} · {eventLabel}
            </Meta>
          </View>
        </View>
      </View>
      <View style={styles.tiles}>
        <StateTile
          text={present ? '● PRÉSENTE' : '○ ABSENTE'}
          tone={present ? 'piste' : 'alerte'}
          action={present ? 'Annuler la présence' : 'Marquer présente'}
          onAction={() => actions.checkIn(!present)}
        />
        <StateTile
          text={
            due === undefined
              ? 'PAIEMENT —'
              : due > 0
                ? `À PAYER SUR PLACE · ${euros(due)}`
                : 'PAYÉ'
          }
          tone={due === 0 ? 'piste' : 'encre'}
          action={due && due > 0 ? 'Encaisser' : undefined}
          onAction={actions.cash}
        />
      </View>
    </>
  )

  return (
    <>
      <SidePanel
        open={open}
        onClose={onClose}
        label="Détail de la paire"
        position={position}
        actions={<Menu items={menu} />}
        head={head}
        tabs={{ items: TABS, active: tab, onSelect: setTab }}
      >
        {tab === 'joueurs'
          ? r.players.map((p, i) => {
              const pos = (i + 1) as 1 | 2
              if (replacing?.position === pos)
                return (
                  <View key={p.id} style={styles.replace}>
                    <PlayerSlot
                      title={`REMPLACER LE JOUEUR ${pos} · ${p.firstName} ${p.lastName}`.toUpperCase()}
                      value={replacing.player}
                      onChange={(player) => setReplacing({ position: pos, player })}
                      book={book}
                      clubId={clubId}
                      onCancel={() => setReplacing(null)}
                    />
                    {newWeight ? (
                      <Meta>
                        Nouveau poids de la paire : {newWeight.toLocaleString('fr-FR')}
                        {r.weight ? ` (était ${r.weight.toLocaleString('fr-FR')})` : ''}. Le n° sera
                        recalculé au prochain classement.
                      </Meta>
                    ) : null}
                    <Button
                      label="Confirmer le changement de partenaire"
                      disabled={!isFilled(replacing.player) || busy}
                      onPress={async () => {
                        setBusy(true)
                        const ok = await actions.replacePlayer(pos, replacing.player)
                        setBusy(false)
                        if (ok) setReplacing(null)
                      }}
                    />
                  </View>
                )
              return (
                <PersonCard
                  key={p.id}
                  kicker={`JOUEUR ${pos}`}
                  name={`${p.lastName} ${p.firstName}`}
                  aside={`${p.sex === 'F' ? 'F' : 'H'} · ${rankLabel(p.ranking)}${
                    men && p.sex === 'F'
                      ? ` → ${rankLabel(womanInMenRanking(p.ranking))} Messieurs`
                      : ''
                  }`}
                  action="Remplacer le joueur"
                  onAction={() => setReplacing({ position: pos, player: emptyPlayer(p.sex) })}
                  facts={[
                    { label: 'Licence', value: p.licence },
                    { label: 'E-mail', value: p.email ?? '' },
                    { label: 'Mobile', value: p.phone ?? '' },
                    ...shareFacts(r.shares.find((x) => x.playerId === p.id)),
                  ]}
                >
                  {rates.length && r.shares.some((x) => x.playerId === p.id) ? (
                    <CardSetting label="Tarif">
                      <Choices
                        size="petit"
                        options={[
                          { value: 'AUTO', label: 'D’office' },
                          { value: 'BASE', label: 'Plein' },
                          ...rates.map((x) => ({ value: x.id, label: x.label })),
                        ]}
                        value={rateChoice(r.shares.find((x) => x.playerId === p.id))}
                        onChange={(v) => {
                          const share = r.shares.find((x) => x.playerId === p.id)
                          if (share) actions.setRate(share.id, v === 'AUTO' ? null : v)
                        }}
                      />
                    </CardSetting>
                  ) : null}
                  <CardSetting label="Nom affiché en public">
                    <Choices
                      size="petit"
                      options={NAME_SHOWN}
                      value={p.hideName ? 'hide' : 'show'}
                      onChange={(v) => actions.setHideName(pos, v === 'hide')}
                    />
                  </CardSetting>
                </PersonCard>
              )
            })
          : null}

        {tab === 'dispos' ? (
          <>
            {r.availability ? <Meta>Saisi à l’inscription : « {r.availability} »</Meta> : null}
            <AvailabilityEditor
              key={r.id}
              value={r.availabilitySlots}
              onChange={actions.setSlots}
            />
          </>
        ) : null}

        {tab === 'notes' ? (
          <>
            <TagEditor tags={r.tags} onChange={actions.setTags} />
            <FieldLabel>STATUT DANS L’ÉPREUVE</FieldLabel>
            <Choices
              size="petit"
              options={STATUSES}
              value={STATUSES.some((s) => s.value === r.status) ? (r.status as ManualStatus) : null}
              onChange={actions.setStatus}
            />
            <Meta>
              Passer en attente libère une place : la première paire en attente se la voit proposer.
            </Meta>
            {r.payments.length ? (
              <>
                <FieldLabel>PAIEMENTS EN LIGNE</FieldLabel>
                {r.payments.map((pay) => (
                  <Meta key={pay.id}>
                    Payé {euros(pay.amountCents)}
                    {pay.refundedCents ? ` · remboursé ${euros(pay.refundedCents)}` : ''}
                    {pay.status === 'DISPUTED' ? ' · LITIGE en cours' : ''}
                  </Meta>
                ))}
              </>
            ) : null}
            {r.contactEmail || r.contactPhone ? (
              <>
                <FieldLabel>INSCRIPTION</FieldLabel>
                <Meta>
                  Inscrite en ligne · capitaine{' '}
                  {[r.contactEmail, r.contactPhone].filter(Boolean).join(' · ')}
                </Meta>
              </>
            ) : null}
          </>
        ) : null}
      </SidePanel>

      <Dialog
        open={ask?.kind === 'swap'}
        title={`Échanger le n° ${r.seed ?? ''}`}
        onClose={close}
        width={520}
        actions={
          <>
            <Button label="Annuler" variant="contour" onPress={close} />
            <Button
              label="Échanger"
              disabled={!Number(form.seed) || form.reason.trim().length < 3 || busy}
              onPress={() => run(() => actions.swap(Number(form.seed), form.reason.trim()))}
            />
          </>
        }
      >
        <Meta>
          {names} prend le n° choisi, l’autre paire prend le n° {r.seed}. Le motif est noté au
          journal du tournoi.
        </Meta>
        <Field
          label="Échanger avec le n°"
          value={form.seed}
          onChangeText={(seed) => setForm({ ...form, seed })}
          keyboardType="number-pad"
          autoFocus
        />
        <Field
          label="Motif"
          value={form.reason}
          onChangeText={(reason) => setForm({ ...form, reason })}
          placeholder="Erreur de saisie du classement"
        />
      </Dialog>

      <ConfirmDialog
        open={ask?.kind === 'withdraw'}
        title={`Désister ${names} ?`}
        message={
          nextWaiting
            ? `La place${r.seed ? ` n° ${String(r.seed).padStart(2, '0')}` : ''} est libérée et proposée à ${nextWaiting}, première paire en attente.`
            : 'La place est libérée. Aucune paire n’attend : elle reste libre.'
        }
        confirmLabel="Désister la paire"
        onConfirm={() => run(actions.withdraw)}
        onClose={close}
        disabled={busy}
      />

      <ConfirmDialog
        open={!!forfeitAsk}
        title={`Forfait ${forfeitAsk?.justified ? 'justifié' : 'non justifié'} ?`}
        message={`${names} perd ses matchs restants par W.O.${forfeitAsk?.justified ? '' : ' Le forfait est signalé dans le rapport du JA.'}`}
        confirmLabel="Déclarer forfait"
        onConfirm={() =>
          forfeitAsk && run(() => actions.forfeit(forfeitAsk.justified, form.reason.trim()))
        }
        onClose={close}
        disabled={busy}
      >
        <Field
          label="Motif"
          value={form.reason}
          onChangeText={(reason) => setForm({ ...form, reason })}
          placeholder={forfeitAsk?.justified ? 'Certificat médical' : 'Absente au pointage'}
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={!!refundAsk}
        title="Rembourser ?"
        message={`Reste ${refundAsk ? euros(refundAsk.left) : ''} remboursable sur ce paiement en ligne. Le remboursement part sur la carte du joueur.`}
        confirmLabel="Rembourser"
        onConfirm={() => {
          if (!refundAsk) return
          const cents = Math.round(Number(form.amount.replace(',', '.')) * 100)
          run(() => actions.refund(refundAsk.paymentId, cents > 0 ? cents : undefined))
        }}
        onClose={close}
        disabled={busy}
      >
        <Field
          label="Montant en euros (vide = tout)"
          value={form.amount}
          onChangeText={(amount) => setForm({ ...form, amount })}
          keyboardType="decimal-pad"
        />
      </ConfirmDialog>
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  seed: { fontFamily: fonts.display, fontSize: 64, lineHeight: 68 },
  names: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, textTransform: 'uppercase' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  replace: { gap: 12 },
})

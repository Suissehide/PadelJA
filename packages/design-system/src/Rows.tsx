import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

/** Ligne de classement PJ-Ligne-Classement : rang en grand, paire, victoires, défaites, sets, jeux. Qualifiée = bleu. */
export function StandingRow({
  rank,
  team,
  won,
  lost,
  sets,
  games,
  qualified,
}: {
  rank: number | string
  team: string
  won: number | string
  lost: number | string
  sets?: string
  games?: string
  qualified?: boolean
}) {
  const c = useTheme()
  const ink = qualified ? c.blanc : c.encre
  return (
    <View
      style={[styles.standing, { borderColor: c.encre }, qualified && { backgroundColor: c.piste }]}
    >
      <Text style={[styles.rank, { color: qualified ? c.blanc : c.piste }]}>{rank}</Text>
      <Text style={[styles.team, { color: ink }]} numberOfLines={2}>
        {team}
      </Text>
      <Text style={[styles.num, { color: ink }]}>{won}</Text>
      <Text style={[styles.num, { color: ink }]}>{lost}</Text>
      <Text style={[styles.sets, { color: ink }]}>{sets ?? ''}</Text>
      <Text style={[styles.games, { color: qualified ? c.blanc : c.grisTexte }]}>
        {games ?? ''}
      </Text>
    </View>
  )
}

export type PaymentState = 'paye' | 'du' | 'rembourse'
const PAYMENT_LABEL: Record<PaymentState, string> = {
  paye: 'PAYÉ',
  du: 'À RÉGLER',
  rembourse: 'REMBOURSÉ',
}

/** Ligne de paiement PJ-Ligne-Paiement : paire et épreuve, montant, mode, statut payé / à régler / remboursé. */
export function PaymentRow({
  team,
  event,
  amount,
  mode,
  state,
  action,
}: {
  team: string
  event?: string
  amount: string
  mode?: string
  state: PaymentState
  /** Bouton ou lien à droite (encaisser, rembourser). */
  action?: ReactNode
}) {
  const c = useTheme()
  const tag =
    state === 'paye'
      ? { backgroundColor: c.piste }
      : state === 'du'
        ? { backgroundColor: c.alerte }
        : { borderWidth: rules.ligne, borderColor: c.encre }
  return (
    <View style={[styles.payment, { borderColor: c.encre }]}>
      <View style={styles.payTeam}>
        <Text style={[styles.payName, { color: c.encre }]} numberOfLines={1}>
          {team}
        </Text>
        {event ? <Text style={[styles.payEvent, { color: c.grisTexte }]}>{event}</Text> : null}
      </View>
      <Text style={[styles.amount, { color: c.encre }]}>{amount}</Text>
      <Text style={[styles.mode, { color: c.encre }]}>{mode ?? ''}</Text>
      <View style={styles.payState}>
        <View style={[styles.tag, tag]}>
          <Text style={[styles.tagText, { color: state === 'rembourse' ? c.encre : c.blanc }]}>
            {PAYMENT_LABEL[state]}
          </Text>
        </View>
        {action}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  standing: {
    minHeight: 100,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 32,
    borderBottomWidth: rules.ligne,
  },
  rank: { width: 96, fontFamily: fonts.display, fontSize: 72, lineHeight: 76 },
  team: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 32,
    textTransform: 'uppercase',
  },
  num: { width: 64, fontFamily: fonts.display, fontSize: 32 },
  sets: { width: 90, fontFamily: fonts.monoBold, fontSize: 17 },
  games: { width: 100, fontFamily: fonts.monoMedium, fontSize: 15 },
  payment: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 32,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
  },
  payTeam: { flex: 1, minWidth: 0, gap: 4 },
  payName: { fontFamily: fonts.display, fontSize: 22, textTransform: 'uppercase' },
  payEvent: { fontFamily: fonts.monoMedium, fontSize: 12 },
  amount: { width: 120, fontFamily: fonts.display, fontSize: 26 },
  mode: { width: 140, fontFamily: fonts.monoBold, fontSize: 12, textTransform: 'uppercase' },
  payState: { width: 220, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tag: { height: 28, paddingHorizontal: 10, justifyContent: 'center' },
  tagText: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
})

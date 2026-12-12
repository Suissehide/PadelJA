import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { RegistrationDetail } from '@padelja/shared'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

/**
 * Joueurs inscrits seuls : le JA en choisit deux et forme la paire. Elle prend une place s'il en
 * reste (sinon la liste d'attente) ; chaque joueur reçoit alors le lien de sa part à payer.
 */
export function SoloPairing({
  solos,
  onPair,
}: {
  solos: RegistrationDetail[]
  onPair: (ids: [string, string]) => Promise<boolean>
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  if (!solos.length) return null
  const toggle = (id: string) =>
    setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked.slice(-1), id])
  const [a, b] = picked
  return (
    <View style={styles.box}>
      <Text style={styles.title}>SEULS · {solos.length} À ASSOCIER</Text>
      <Text style={styles.hint}>
        Choisissez deux joueurs pour former une paire. Elle prend une place s’il en reste, sinon la
        liste d’attente.
      </Text>
      {solos.map((r) => {
        const p = r.players[0]
        const on = picked.includes(r.id)
        return (
          <Pressable
            key={r.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={() => toggle(r.id)}
            style={[styles.row, on && styles.rowOn]}
          >
            <Text style={[styles.mark, on && styles.textOn]}>{on ? '■' : '□'}</Text>
            <Text style={[styles.name, on && styles.textOn]} numberOfLines={1}>
              {p ? `${p.lastName} ${p.firstName}` : '?'}
            </Text>
            <Text style={[styles.meta, on && styles.textOn]}>
              {p?.ranking ? `${p.ranking.toLocaleString('fr-FR')}e` : 'NC'}
              {p?.sex === 'F' ? ' · F' : ''}
              {r.availability ? ` · ${r.availability}` : ''}
            </Text>
          </Pressable>
        )
      })}
      <Button
        label={a && b ? 'Former la paire' : 'Choisissez deux joueurs'}
        disabled={!a || !b || busy}
        onPress={async () => {
          if (!a || !b) return
          setBusy(true)
          if (await onPair([a, b])) setPicked([])
          setBusy(false)
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8, paddingVertical: 12 },
  title: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre, letterSpacing: 0.7 },
  hint: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, color: colors.grisTexte },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  rowOn: { backgroundColor: colors.encre },
  mark: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.encre },
  name: {
    flex: 1,
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
  textOn: { color: colors.papier },
})

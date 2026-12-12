import { colors, fonts, Meta, rules, Switch, useToastError } from '@padelja/design-system'
import type { MatchCallSettings as Settings } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

/**
 * Appel des matchs (lancement sur une piste, « Rappeler ») : notification aux joueurs qui suivent
 * leur paire, SMS au premier joueur de chaque paire, ou les deux. Réglé par le JAP du tournoi.
 */
export function MatchCallSettings({ tournamentId }: { tournamentId: string }) {
  const [s, setS] = useState<Settings | null>(null)
  const [, setError] = useToastError()
  const path = { params: { path: { tournamentId } } }

  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}/match-calls', { params: { path: { tournamentId } } })
      .then((res) => setS(res.data ?? null))
  }, [tournamentId])

  async function update(patch: Partial<Pick<Settings, 'push' | 'sms'>>) {
    if (!s) return
    const res = await api.PUT('/tournaments/{tournamentId}/match-calls', {
      ...path,
      body: { push: patch.push ?? s.push, sms: patch.sms ?? s.sms },
    })
    if (res.data) setS(res.data)
    else setError(errorMessage(res.error))
  }

  if (!s) return null
  return (
    <View style={styles.box}>
      <Switch
        value={s.push}
        onChange={(push) => update({ push })}
        label="Notification"
        detail="Gratuit. Aux joueurs qui suivent leur paire (QR ou lien du tournoi)."
      />
      <Switch
        value={s.sms}
        onChange={(sms) => update({ sms })}
        label="SMS"
        detail={`1 crédit par paire appelée · ${s.credits} crédit${s.credits > 1 ? 's' : ''} restant${s.credits > 1 ? 's' : ''}`}
      />
      {s.sms && s.credits < 10 ? (
        <Text style={styles.warn}>
          Crédits presque épuisés : sans crédit, l’appel part seulement en notification.
        </Text>
      ) : null}
      {!s.push && !s.sms ? (
        <Text style={styles.warn}>
          Personne ne sera prévenu : l’appel ne s’affichera que sur l’écran TV et la page publique.
        </Text>
      ) : null}
      <Meta>S’applique quand un match est lancé sur une piste et quand tu le rappelles.</Meta>
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    gap: 4,
    padding: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  warn: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 19, color: colors.alerte },
})

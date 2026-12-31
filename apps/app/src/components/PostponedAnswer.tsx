import { Button, colors, fonts, Meta, rules } from '@padelja/design-system'
import type { Postponed } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { publicDay, useT } from '@/lib/i18n'

/**
 * Tournoi reporté (PJA-125) : le joueur confirme la nouvelle date, ou désiste sa paire (remboursée en
 * totalité) en deux temps. Sur le lien d'un joueur et sur « Gérer mon inscription ».
 */
export function PostponedAnswer({
  postponed: p,
  canChange,
  pair,
  onKeep,
  onLeave,
}: {
  postponed: Postponed
  /** Faux une fois les tableaux publiés : voir le juge-arbitre. */
  canChange: boolean
  /** La réponse vaut pour les deux joueurs (lien de gestion). */
  pair?: boolean
  onKeep: () => void
  onLeave: () => void
}) {
  const t = useT()
  const [leaving, setLeaving] = useState(false)
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{t('postponed.title')}</Text>
      <Text style={styles.text}>
        {t('postponed.line', { from: publicDay(t, p.from), to: publicDay(t, p.startsOn) })}
      </Text>
      {p.reason ? <Meta>{t('mail.refund.reasonLine', { reason: p.reason })}</Meta> : null}
      {p.confirmed ? (
        <Text style={styles.strong}>{t('postponed.confirmed')}</Text>
      ) : canChange ? (
        <>
          <Text style={styles.strong}>{t('postponed.question')}</Text>
          {leaving ? <Meta>{t('postponed.leaveHint')}</Meta> : null}
          <View style={styles.inline}>
            {leaving ? (
              <>
                <Button label={t('manage.withdrawConfirm')} variant="alerte" onPress={onLeave} />
                <Button
                  label={t('common.back')}
                  variant="contour"
                  onPress={() => setLeaving(false)}
                />
              </>
            ) : (
              <>
                <Button
                  label={t(pair ? 'postponed.keepPair' : 'postponed.keep')}
                  onPress={onKeep}
                />
                <Button
                  label={t('postponed.leave')}
                  variant="contour"
                  onPress={() => setLeaving(true)}
                />
              </>
            )}
          </View>
        </>
      ) : (
        <Meta>{t('manage.locked')}</Meta>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10, padding: 16, borderWidth: rules.section, borderColor: colors.encre },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  text: { fontFamily: fonts.monoMedium, fontSize: 15, lineHeight: 21, color: colors.encre },
  strong: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
})

import { Button, colors, Dialog, ErrorText, fonts, Meta } from '@padelja/design-system'
import { StyleSheet, Text } from 'react-native'
import { tr } from '@/lib/i18n'

export type LaunchCheck = {
  matchId: string
  courtId: string
  /** Repos FFT insuffisant : motifs ; vide sinon. */
  reasons: string[]
  /** 3 balles neuves à sortir, aucune boîte encore comptée sur ce match. */
  balls: boolean
}

/** Contrôle avant de lancer un match : repos FFT insuffisant, 3 balles neuves à sortir (PJA-137). */
export function LaunchDialog({
  check,
  match,
  onLaunch,
  onClose,
}: {
  check: LaunchCheck | null
  /** « P500 M · Demi-finales · A × B ». */
  match: string
  onLaunch: (newBalls: boolean) => void
  onClose: () => void
}) {
  if (!check) return null
  return (
    <Dialog
      open
      title={check.balls ? tr('launchDialog.ballesNeuves') : tr('launchDialog.reposInsuffisant')}
      onClose={onClose}
      width={520}
      actions={
        <>
          <Button label={tr('common.cancel')} variant="discret" onPress={onClose} />
          {check.balls ? (
            <>
              <Button
                label={tr('launchDialog.sansBalles')}
                variant="contour"
                onPress={() => onLaunch(false)}
              />
              <Button
                label={tr('launchDialog.ballesSorties')}
                arrow
                onPress={() => onLaunch(true)}
              />
            </>
          ) : (
            <Button
              label={tr('terrains.lancerMalgreRepos')}
              variant="contour"
              onPress={() => onLaunch(false)}
            />
          )}
        </>
      }
    >
      <Text style={styles.match}>{match}</Text>
      {check.reasons.length ? (
        <ErrorText>
          {tr('terrains.reposFftInsuffisant', { names: check.reasons.map(tr.label).join(' · ') })}
        </ErrorText>
      ) : null}
      {check.balls ? <Meta>{tr('launchDialog.cahierCharges')}</Meta> : null}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  match: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 20, color: colors.encre },
})

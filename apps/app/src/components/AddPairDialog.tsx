import { Button, Choices, Dialog, FieldLabel, Meta } from '@padelja/design-system'
import { womanInMenRanking } from '@padelja/fft-rules'
import type { ClubPlayer, ManualStatus } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { STATUSES } from '@/components/PairPanel'
import {
  emptyPlayer,
  isFilled,
  type PlayerForm,
  PlayerSlot,
  type Sex,
} from '@/components/PlayerPicker'
import { localeTag, tr } from '@/lib/i18n'

/**
 * Fenêtre « Ajouter une paire » : statut, puis les deux joueurs cherchés dans le carnet du club
 * (ou saisis à la main). Le bouton s'active quand les deux joueurs sont complets.
 */
export function AddPairDialog({
  open,
  onClose,
  title,
  sexes,
  men,
  freeSpots,
  book,
  clubId,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** Sexe proposé par défaut pour chaque joueur (épreuve Dames, Mixte…). */
  sexes: [Sex, Sex]
  men: boolean
  freeSpots: number
  book: ClubPlayer[]
  clubId?: string
  /** Renvoie true si la paire est ajoutée : la fenêtre se ferme. */
  onAdd: (status: ManualStatus, players: [PlayerForm, PlayerForm]) => Promise<boolean>
}) {
  const [status, setStatus] = useState<ManualStatus>('CONFIRMED')
  const [pair, setPair] = useState<[PlayerForm, PlayerForm]>(() => [
    emptyPlayer(sexes[0]),
    emptyPlayer(sexes[1]),
  ])
  const [busy, setBusy] = useState(false)
  // Fenêtre rouverte : on repart d'une paire vide
  // biome-ignore lint/correctness/useExhaustiveDependencies: remise à zéro à l'ouverture seulement
  useEffect(() => {
    if (open) {
      setPair([emptyPlayer(sexes[0]), emptyPlayer(sexes[1])])
      setStatus('CONFIRMED')
    }
  }, [open])

  const ready = isFilled(pair[0]) && isFilled(pair[1])
  const rankings = pair.map((p) => {
    const r = p.ranking ? Number(p.ranking) : null
    return men && p.sex === 'F' ? womanInMenRanking(r) : r
  })
  const weight = ready && rankings.every(Boolean) ? (rankings[0] ?? 0) + (rankings[1] ?? 0) : null

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      width={760}
      footnote={tr.n('addPairDialog.placeLibre', freeSpots, {
        value: weight
          ? tr('addPairDialog.poidsEstime', { value: weight.toLocaleString(localeTag()) })
          : '',
      })}
      actions={
        <>
          <Button label={tr('common.cancel')} variant="contour" onPress={onClose} />
          <Button
            label={tr('addPairDialog.ajouterPaire')}
            arrow
            disabled={!ready || busy}
            onPress={async () => {
              setBusy(true)
              const ok = await onAdd(status, pair)
              setBusy(false)
              if (ok) onClose()
            }}
          />
        </>
      }
    >
      <View style={styles.status}>
        <FieldLabel>{tr('ja.statut')}</FieldLabel>
        <Choices size="petit" options={STATUSES} value={status} onChange={setStatus} />
      </View>
      <View style={styles.players}>
        {pair.map((p, i) => (
          <View key={i === 0 ? 'a' : 'b'} style={styles.player}>
            <PlayerSlot
              title={tr('ja.joueurMaj', { n: i + 1 })}
              value={p}
              book={book}
              clubId={clubId}
              onChange={(v) =>
                setPair((old) => (i === 0 ? [v, old[1]] : [old[0], v]) as [PlayerForm, PlayerForm])
              }
            />
          </View>
        ))}
      </View>
      <Meta>{tr('addPairDialog.eMailMobileServent')}</Meta>
    </Dialog>
  )
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  players: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  player: { flexGrow: 1, flexBasis: 300 },
})

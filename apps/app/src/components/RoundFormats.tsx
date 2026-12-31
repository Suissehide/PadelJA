import {
  Button,
  Choices,
  colors,
  fonts,
  ListRow,
  Meta,
  useToastError,
} from '@padelja/design-system'
import { MATCH_FORMATS, type MatchFormatCode } from '@padelja/fft-rules'
import type { DrawView } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { confirm } from '@/lib/confirm'
import { tr } from '@/lib/i18n'

const OPTIONS = MATCH_FORMATS.map((value) => ({ value, label: value }))

/** Format de chaque tour du tableau (PJA-137) : minimum FFT rappelé, format forcé par le JAP. */
export function RoundFormats({
  tournamentId,
  eventId,
  rounds,
  onSaved,
}: {
  tournamentId: string
  eventId: string
  rounds: DrawView['rounds']
  onSaved: (view: DrawView) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [, setError] = useToastError()

  async function save(section: string, matchFormat: MatchFormatCode, confirmed = false) {
    const res = await api.PUT('/tournaments/{tournamentId}/events/{eventId}/draw/formats', {
      params: { path: { tournamentId, eventId } },
      body: { section, matchFormat, confirm: confirmed },
    })
    const err = res.error as { code?: string; message?: string } | undefined
    if (err?.code === 'FORMAT_BELOW_MINIMUM') {
      if (await confirm(tr('roundFormats.sousMinimum'), tr.label(err.message)))
        return save(section, matchFormat, true)
      return
    }
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setOpen(null)
    onSaved(res.data)
  }

  return (
    <View>
      {rounds.map((r) => (
        <View key={r.section}>
          <ListRow>
            <View style={styles.grow}>
              <Text style={styles.name}>{tr.label(r.label)}</Text>
              <Meta>
                {r.locked
                  ? tr('roundFormats.commence')
                  : r.min
                    ? tr('roundFormats.minimum', { min: r.min })
                    : tr('roundFormats.sansMinimum')}
              </Meta>
            </View>
            <Text style={styles.format}>{r.matchFormat}</Text>
            {r.locked ? null : (
              <Button
                label={open === r.section ? tr('common.cancel') : tr('roundFormats.changer')}
                variant="discret"
                onPress={() => setOpen(open === r.section ? null : r.section)}
              />
            )}
          </ListRow>
          {open === r.section ? (
            <View style={styles.choices}>
              <Choices
                size="petit"
                options={OPTIONS}
                value={r.matchFormat as MatchFormatCode}
                onChange={(f) => save(r.section, f)}
              />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  format: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  choices: { paddingVertical: 10 },
})

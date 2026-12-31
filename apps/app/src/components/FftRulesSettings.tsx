import { Meta, Switch, useToastError } from '@padelja/design-system'
import type { FftSettings } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { SettingsBox } from '@/components/SettingsBox'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

/** Cahier des charges FFT (PJA-137) : format minimum par tour et rappel des balles, coupables par le JAP. */
export function FftRulesSettings({ tournamentId }: { tournamentId: string }) {
  const [s, setS] = useState<FftSettings | null>(null)
  const [, setError] = useToastError()

  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}/fft-rules', { params: { path: { tournamentId } } })
      .then((res) => setS(res.data ?? null))
  }, [tournamentId])

  async function update(patch: Partial<FftSettings>) {
    if (!s) return
    const res = await api.PUT('/tournaments/{tournamentId}/fft-rules', {
      params: { path: { tournamentId } },
      body: { ...s, ...patch },
    })
    if (res.data) setS(res.data)
    else setError(errorMessage(res.error))
  }

  if (!s) return null
  return (
    <SettingsBox>
      <Switch
        value={s.minFormats}
        onChange={(minFormats) => update({ minFormats })}
        label={tr('fftRules.formatMinimum')}
        detail={tr('fftRules.formatMinimumDetail')}
      />
      <Switch
        value={s.newBalls}
        onChange={(newBalls) => update({ newBalls })}
        label={tr('fftRules.ballesNeuves')}
        detail={tr('fftRules.ballesNeuvesDetail')}
      />
      <Meta>{tr('fftRules.tableauDejaGenere')}</Meta>
    </SettingsBox>
  )
}

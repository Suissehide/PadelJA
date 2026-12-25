'use client'

import type { Circuit } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { CircuitStandings } from '@/components/CircuitStandings'
import { SitePage, site } from '@/components/Site'
import { RawText, Text, useT } from '@/i18n'
import { api, errorMessage } from '@/lib/api'

/** Page publique d'un circuit (PJA-98) : calendrier des étapes et classement général. */
export default function PublicCircuit() {
  const t = useT()
  const { code } = useLocalSearchParams<{ code: string }>()
  const [c, setC] = useState<Circuit | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api
      .GET('/public/circuits/{code}', { params: { path: { code } } })
      .then((res) => (res.data ? setC(res.data) : setError(errorMessage(res.error))))
  }, [code])
  return (
    <SitePage
      page="circuit"
      title="Circuit de padel"
      description="Calendrier des étapes et classement général du circuit de padel."
    >
      <Text style={site.kicker}>
        {t('CIRCUIT · {club}', { club: c?.clubName.toUpperCase() ?? '' })}
      </Text>
      <RawText style={site.h1}>{c?.name ?? t('Circuit')}</RawText>
      {error ? <Text style={site.p}>{error}</Text> : null}
      {c ? (
        <>
          <Text style={site.p}>
            {t(
              'Points par place : {scale} ; ensuite {participation} pts de participation. Les {qualifiers} premiers de chaque classement jouent le master final.',
              {
                scale: c.scale.join(', '),
                participation: c.participation,
                qualifiers: c.qualifiers,
              },
            )}
          </Text>
          <CircuitStandings c={c} />
        </>
      ) : null}
    </SitePage>
  )
}

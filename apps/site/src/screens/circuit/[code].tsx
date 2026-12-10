'use client'

import type { Circuit } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Text } from 'react-native'
import { CircuitStandings } from '@/components/CircuitStandings'
import { SitePage, site } from '@/components/Site'
import { api, errorMessage } from '@/lib/api'

/** Page publique d'un circuit (PJA-98) : calendrier des étapes et classement général. */
export default function PublicCircuit() {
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
      title={c ? `${c.name} : classement du circuit de padel` : 'Circuit de padel'}
      description="Calendrier des étapes et classement général du circuit de padel."
    >
      <Text style={site.kicker}>CIRCUIT · {c?.clubName.toUpperCase() ?? ''}</Text>
      <Text style={site.h1}>{c?.name ?? 'Circuit'}</Text>
      {error ? <Text style={site.p}>{error}</Text> : null}
      {c ? (
        <>
          <Text style={site.p}>
            Points par place : {c.scale.join(', ')} ; ensuite {c.participation} pts de
            participation. Les {c.qualifiers} premiers de chaque classement jouent le master final.
          </Text>
          <CircuitStandings c={c} />
        </>
      ) : null}
    </SitePage>
  )
}

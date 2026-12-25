'use client'

import { colors } from '@padelja/design-system'
import { View } from 'react-native'
import { Text } from '@/i18n'
import { site } from './Site'

const NOW = [
  ['P1', 'MARCHAND / REY', 'COLIN / VIDAL'],
  ['P2', 'ROUX / LAMBERT', 'FAURE / GIRARD'],
] as const
const NEXT = [
  ['11:40 · P3', 'GUERIN / BOYER', 'SIMON / LAURENT'],
  ['11:55 · P4', 'MASSON / ROCHE', 'HUBERT / LEMOINE'],
] as const

/** Écran TV du club (maquette) : matchs en cours et suivants. */
export function TvCard() {
  const white = { color: colors.blanc }
  return (
    <View
      style={{
        width: 460,
        maxWidth: '100%',
        borderWidth: 9,
        borderColor: colors.encre,
        backgroundColor: colors.papier,
      }}
    >
      <View style={{ backgroundColor: colors.piste, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text style={[site.h2, white]}>OPEN D'AUTOMNE</Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, backgroundColor: colors.piste, padding: 14, gap: 8 }}>
          {NOW.map(([court, a, b]) => (
            <View
              key={court}
              style={{
                flexDirection: 'row',
                gap: 10,
                alignItems: 'center',
                borderBottomWidth: 1.5,
                borderColor: colors.blanc,
                paddingBottom: 6,
              }}
            >
              <Text style={[site.h1, white]}>{court}</Text>
              <Text style={[site.kicker, white]}>{`${a}\n${b}`}</Text>
            </View>
          ))}
        </View>
        <View style={{ flex: 1, padding: 14, gap: 8 }}>
          <Text style={site.h2}>ENSUITE</Text>
          {NEXT.map(([when, a, b]) => (
            <View key={when} style={{ borderBottomWidth: 1.5, paddingBottom: 6, gap: 2 }}>
              <Text style={[site.kicker, { color: colors.encre }]}>{when}</Text>
              <Text style={site.kicker}>{`${a}\n${b}`}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}

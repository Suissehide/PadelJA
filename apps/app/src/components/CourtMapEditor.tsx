import { Button, Choices, colors, fonts } from '@padelja/design-system'
import type { Court } from '@padelja/shared'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { courtSize } from './CourtMap'

const COLS = 12
const ROWS = 8
const CELL = 30

/**
 * Plan du club pour le mode TV (PJA-105) : choisir une piste, toucher la case où elle commence,
 * la pivoter. Une piste occupe 2 × 1 cases (1 × 2 verticale).
 */
export function CourtMapEditor({
  clubId,
  courts,
  onChange,
}: {
  clubId: string
  courts: Court[]
  onChange: () => void
}) {
  const [selected, setSelected] = useState(courts[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const court = courts.find((c) => c.id === selected)

  async function patch(
    courtId: string,
    body: { mapX?: number | null; mapY?: number | null; mapVertical?: boolean },
  ) {
    const { error: failure } = await api.PATCH('/clubs/{clubId}/courts/{courtId}', {
      params: { path: { clubId, courtId } },
      body,
    })
    setError(failure ? errorMessage(failure) : null)
    onChange()
  }
  const place = (x: number, y: number) => {
    if (!court) return
    const [w = 2, h = 1] = courtSize({ vertical: court.mapVertical })
    patch(court.id, { mapX: Math.min(x, COLS - w), mapY: Math.min(y, ROWS - h) })
  }

  return (
    <View style={styles.box}>
      <Choices
        options={courts.map((c) => ({ value: c.id, label: c.name }))}
        value={selected}
        onChange={setSelected}
      />
      <View style={{ width: COLS * CELL, height: ROWS * CELL }}>
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const x = i % COLS
          const y = Math.floor(i / COLS)
          return (
            <Pressable
              key={`${x}-${y}`}
              accessibilityLabel={`Case ${x + 1}, ${y + 1}`}
              onPress={() => place(x, y)}
              style={[styles.cell, { left: x * CELL, top: y * CELL }]}
            />
          )
        })}
        {courts
          .filter((c) => c.mapX !== null && c.mapY !== null)
          .map((c) => {
            const [w = 2, h = 1] = courtSize({ vertical: c.mapVertical })
            return (
              <Pressable
                key={c.id}
                onPress={() => setSelected(c.id)}
                style={[
                  styles.court,
                  c.id === selected && styles.on,
                  !c.active && styles.off,
                  {
                    left: (c.mapX ?? 0) * CELL,
                    top: (c.mapY ?? 0) * CELL,
                    width: w * CELL,
                    height: h * CELL,
                  },
                ]}
              >
                <Text style={[styles.label, c.id === selected && styles.ink]} numberOfLines={1}>
                  {c.name}
                </Text>
              </Pressable>
            )
          })}
      </View>
      {court ? (
        <View style={styles.inline}>
          <Button
            label="Pivoter"
            variant="contour"
            onPress={() => {
              const vertical = !court.mapVertical
              const [w = 2, h = 1] = courtSize({ vertical })
              patch(court.id, {
                mapVertical: vertical,
                ...(court.mapX !== null && court.mapY !== null
                  ? { mapX: Math.min(court.mapX, COLS - w), mapY: Math.min(court.mapY, ROWS - h) }
                  : {}),
              })
            }}
          />
          <Button
            label="Retirer du plan"
            variant="discret"
            onPress={() => patch(court.id, { mapX: null, mapY: null })}
          />
        </View>
      ) : null}
      <Text style={styles.meta}>
        Le plan s'affiche dans la rotation du mode TV dès qu'une piste y est placée. Une piste
        désactivée y apparaît « indisponible ».
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  cell: {
    position: 'absolute',
    width: CELL,
    height: CELL,
    borderWidth: 0.5,
    borderColor: colors.grisTexte,
    opacity: 0.4,
  },
  court: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.papier,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  on: { backgroundColor: colors.encre },
  off: { borderStyle: 'dashed' },
  label: { fontFamily: fonts.monoBold, fontSize: 10, color: colors.encre },
  ink: { color: colors.papier },
  inline: { flexDirection: 'row', gap: 12 },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})

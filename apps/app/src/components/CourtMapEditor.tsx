import { colors, ErrorText, fonts, Meta } from '@padelja/design-system'
import type { Court } from '@padelja/shared'
import { useRef, useState } from 'react'
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { courtSize } from './CourtMap'

const COLS = 12
const ROWS = 8

type Place = { mapX?: number | null; mapY?: number | null; mapVertical?: boolean }

/**
 * Plan du club pour le mode TV (PJA-105). Une piste se glisse à sa place, se pivote ou se retire
 * directement sur la pièce. Les pistes pas encore placées attendent sous le plan : en toucher une,
 * puis une case. Une piste occupe 2 × 1 cases (1 × 2 verticale).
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
  const [cell, setCell] = useState(40)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const placed = courts.filter((c) => c.mapX !== null && c.mapY !== null)
  const waiting = courts.filter((c) => c.mapX === null || c.mapY === null)

  async function patch(courtId: string, body: Place) {
    const { error: failure } = await api.PATCH('/clubs/{clubId}/courts/{courtId}', {
      params: { path: { clubId, courtId } },
      body,
    })
    setError(failure ? errorMessage(failure) : null)
    onChange()
  }
  // Garde la piste entière dans le plan
  const at = (vertical: boolean, x: number, y: number) => {
    const [w = 2, h = 1] = courtSize({ vertical })
    return {
      mapX: Math.max(0, Math.min(x, COLS - w)),
      mapY: Math.max(0, Math.min(y, ROWS - h)),
    }
  }

  return (
    <View
      style={styles.box}
      onLayout={(e) => setCell(Math.min(44, Math.floor(e.nativeEvent.layout.width / COLS)))}
    >
      <View style={{ width: COLS * cell, height: ROWS * cell }}>
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const x = i % COLS
          const y = Math.floor(i / COLS)
          const court = courts.find((c) => c.id === pending)
          return (
            <Pressable
              key={`${x}-${y}`}
              accessibilityLabel={`Case ${x + 1}, ${y + 1}`}
              disabled={!court}
              onPress={() => {
                if (!court) return
                setPending(null)
                patch(court.id, at(court.mapVertical, x, y))
              }}
              style={[
                styles.cell,
                pending && styles.target,
                { left: x * cell, top: y * cell, width: cell, height: cell },
              ]}
            />
          )
        })}
        {placed.map((c) => (
          <CourtPiece
            // Nouvelle position reçue : la pièce repart de zéro, sans décalage de glisser
            key={`${c.id}-${c.mapX}-${c.mapY}-${c.mapVertical}`}
            court={c}
            cell={cell}
            onMove={(x, y) => patch(c.id, at(c.mapVertical, x, y))}
            onRotate={() =>
              patch(c.id, {
                mapVertical: !c.mapVertical,
                ...at(!c.mapVertical, c.mapX ?? 0, c.mapY ?? 0),
              })
            }
            onRemove={() => patch(c.id, { mapX: null, mapY: null })}
          />
        ))}
      </View>
      {waiting.length ? (
        <View style={styles.tray}>
          <Meta>{pending ? 'Touche la case où placer la piste.' : 'Pas encore sur le plan :'}</Meta>
          {waiting.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              onPress={() => setPending(pending === c.id ? null : c.id)}
              style={[styles.chip, pending === c.id && styles.on]}
            >
              <Text style={[styles.label, pending === c.id && styles.ink]}>+ {c.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  )
}

/** Une piste posée : on la fait glisser, et ses deux boutons la pivotent ou la retirent. */
function CourtPiece({
  court,
  cell,
  onMove,
  onRotate,
  onRemove,
}: {
  court: Court
  cell: number
  onMove: (x: number, y: number) => void
  onRotate: () => void
  onRemove: () => void
}) {
  const [w = 2, h = 1] = courtSize({ vertical: court.mapVertical })
  const [drag, setDrag] = useState({ dx: 0, dy: 0 })
  const [moving, setMoving] = useState(false)
  // Les props changent pendant le geste : le répondeur lit leurs dernières valeurs
  const live = useRef({ court, cell, onMove })
  live.current = { court, cell, onMove }

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
      onPanResponderGrant: () => setMoving(true),
      onPanResponderMove: (_, g) => setDrag({ dx: g.dx, dy: g.dy }),
      onPanResponderRelease: (_, g) => {
        const { court: c, cell: size, onMove: move } = live.current
        const x = (c.mapX ?? 0) + Math.round(g.dx / size)
        const y = (c.mapY ?? 0) + Math.round(g.dy / size)
        setMoving(false)
        if (x === c.mapX && y === c.mapY) return setDrag({ dx: 0, dy: 0 })
        setDrag({ dx: (x - (c.mapX ?? 0)) * size, dy: (y - (c.mapY ?? 0)) * size })
        move(x, y)
      },
      onPanResponderTerminate: () => {
        setMoving(false)
        setDrag({ dx: 0, dy: 0 })
      },
    }),
  ).current

  return (
    <View
      {...responder.panHandlers}
      accessibilityLabel={`${court.name}, à faire glisser`}
      style={[
        styles.court,
        moving && styles.moving,
        !court.active && styles.off,
        {
          left: (court.mapX ?? 0) * cell + drag.dx,
          top: (court.mapY ?? 0) * cell + drag.dy,
          width: w * cell,
          height: h * cell,
        },
      ]}
    >
      <Text style={styles.label} numberOfLines={1}>
        {court.name}
      </Text>
      <View style={[styles.tools, court.mapVertical && styles.toolsVertical]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pivoter ${court.name}`}
          onPress={onRotate}
          hitSlop={4}
          style={styles.tool}
        >
          <Text style={styles.toolText}>↻</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retirer ${court.name} du plan`}
          onPress={onRemove}
          hitSlop={4}
          style={styles.tool}
        >
          <Text style={[styles.toolText, styles.danger]}>✕</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  cell: {
    position: 'absolute',
    borderWidth: 0.5,
    borderColor: colors.grisTexte,
    opacity: 0.4,
  },
  target: { opacity: 0.9, borderColor: colors.piste },
  court: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 3,
    justifyContent: 'space-between',
    cursor: 'grab',
    userSelect: 'none',
  },
  moving: { zIndex: 2, cursor: 'grabbing', opacity: 0.85, borderColor: colors.piste },
  off: { borderStyle: 'dashed' },
  label: { fontFamily: fonts.monoBold, fontSize: 10, color: colors.encre },
  ink: { color: colors.papier },
  tools: { flexDirection: 'row', justifyContent: 'flex-end', gap: 2 },
  toolsVertical: { flexDirection: 'column', alignItems: 'flex-end' },
  tool: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.encre,
    backgroundColor: colors.papier,
  },
  toolText: { fontSize: 11, lineHeight: 13, color: colors.encre },
  danger: { color: colors.alerte },
  tray: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1.5, borderColor: colors.encre, paddingHorizontal: 10, paddingVertical: 6 },
  on: { backgroundColor: colors.encre },
})

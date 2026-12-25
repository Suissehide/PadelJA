import type { ReactNode } from 'react'
import { View, type ViewStyle } from 'react-native'
import { useTheme } from './theme'
import { rules } from './tokens'

/** Axes isométriques : x (longueur, 20 m) vers le bas à droite, y (largeur, 10 m) vers le bas à gauche. */
const A = Math.cos(Math.PI / 6)
const B = 0.5
const L = 20
const W = 10

type P3 = [number, number, number]
const iso = ([x, y, z]: P3): [number, number] => [(x - y) * A, (x + y) * B - z]
const mix = (p: number, c: number, q: number, t: number) =>
  (1 - t) ** 2 * p + 2 * (1 - t) * t * c + t ** 2 * q
const bezier = (p: P3, c: P3, q: P3, t: number): P3 => [
  mix(p[0], c[0], q[0], t),
  mix(p[1], c[1], q[1], t),
  mix(p[2], c[2], q[2], t),
]

/** Coup joué au fond gauche, rebond près du fond droit, sortie par-dessus la vitre (« por tres »). */
const SHOT: P3[] = [
  ...Array.from({ length: 9 }, (_, i) =>
    bezier([4, 3, 1], [10, 5, 5], [16.5, 6.5, 0], (i + 1) / 10),
  ),
  ...Array.from({ length: 9 }, (_, i) =>
    bezier([16.5, 6.5, 0], [20.6, 7.4, 13], [25, 8.4, 0.3], (i + 1) / 10),
  ),
]
const LANDING: P3 = [25.2, 8.5, 0]

/** Parois : vitre (3 m au fond, puis 3 m et 2 m sur les côtés) et grillage jusqu'à 4 m ou 3 m. */
type Wall = { from: [number, number]; to: [number, number]; z0: number; z1: number; glass: boolean }
const side = (y: number): Wall[] => [
  { from: [0, y], to: [2, y], z0: 0, z1: 3, glass: true },
  { from: [0, y], to: [2, y], z0: 3, z1: 4, glass: false },
  { from: [2, y], to: [4, y], z0: 0, z1: 2, glass: true },
  { from: [2, y], to: [4, y], z0: 2, z1: 3, glass: false },
  { from: [4, y], to: [16, y], z0: 0, z1: 3, glass: false },
  { from: [16, y], to: [18, y], z0: 0, z1: 2, glass: true },
  { from: [16, y], to: [18, y], z0: 2, z1: 3, glass: false },
  { from: [18, y], to: [20, y], z0: 0, z1: 3, glass: true },
  { from: [18, y], to: [20, y], z0: 3, z1: 4, glass: false },
]
const back = (x: number): Wall[] => [
  { from: [x, 0], to: [x, W], z0: 0, z1: 3, glass: true },
  { from: [x, 0], to: [x, W], z0: 3, z1: 4, glass: false },
]
/** Peintes de l'arrière vers l'avant : les vitres de devant laissent voir la piste. */
const FAR = [...back(0), ...side(0)]
const NEAR = [...side(W), ...back(L)]

const CORNERS: P3[] = [
  [0, 0, 4],
  [L, 0, 4],
  [0, W, 4],
  [0, W, 0],
  [L, W, 0],
  [LANDING[0] + 1, LANDING[1], 0],
  [20.6, 7.4, 7],
]
const xs = CORNERS.map((p) => iso(p)[0])
const ys = CORNERS.map((p) => iso(p)[1])
const MIN_X = Math.min(...xs)
const MIN_Y = Math.min(...ys)
const SPAN_X = Math.max(...xs) - MIN_X
const SPAN_Y = Math.max(...ys) - MIN_Y

/**
 * Illustration des pages d'erreur, en perspective isométrique : la piste bleue avec ses vitres
 * et son grillage, la balle qui rebondit au fond puis sort par-dessus la vitre et retombe dehors.
 */
export function OffCourt({
  width = 420,
  label = 'Une balle sortie de la piste par-dessus la vitre du fond',
}: {
  width?: number
  label?: string
}) {
  const c = useTheme()
  const s = width / SPAN_X
  const height = Math.ceil(SPAN_Y * s) + 2
  const at = (p: P3) => {
    const [x, y] = iso(p)
    return [(x - MIN_X) * s, (y - MIN_Y) * s] as const
  }
  /** Rectangle local (w × h px) placé par son centre et déformé par `transform`. */
  const plane = (center: P3, w: number, h: number, transform: ViewStyle['transform']) => {
    const [cx, cy] = at(center)
    return {
      position: 'absolute',
      left: cx - w / 2,
      top: cy - h / 2,
      width: w,
      height: h,
      transform,
    } as ViewStyle
  }
  const mesh = Math.max(4, s * 0.5)
  const wall = ({ from, to, z0, z1, glass }: Wall, near: boolean): ReactNode => {
    const alongX = from[1] === to[1]
    const len = Math.abs(alongX ? to[0] - from[0] : to[1] - from[1]) * s
    const h = (z1 - z0) * s
    const center: P3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (z0 + z1) / 2]
    const skew = alongX ? '30deg' : '-30deg'
    const style = plane(center, len, h, [{ skewY: skew }, { scaleX: A }])
    const key = `${from.join('-')}-${to.join('-')}-${z0}`
    if (glass)
      return (
        <View
          key={key}
          style={[
            style,
            {
              backgroundColor: c.blanc,
              opacity: near ? 0.4 : 0.9,
              borderWidth: 1,
              borderTopWidth: rules.ligne,
              borderColor: c.encre,
            },
          ]}
        >
          <View
            style={{
              position: 'absolute',
              left: '28%',
              top: '20%',
              width: 1.5,
              height: '50%',
              backgroundColor: c.grisClair,
              transform: [{ rotate: alongX ? '-20deg' : '20deg' }],
            }}
          />
        </View>
      )
    return (
      <View
        key={key}
        style={[style, { borderTopWidth: rules.ligne, borderColor: c.encre, overflow: 'hidden' }]}
      >
        {Array.from({ length: Math.floor(len / mesh) }, (_, i) => Math.round((i + 1) * mesh)).map(
          (x) => (
            <View
              key={x}
              style={{
                position: 'absolute',
                left: x,
                top: 0,
                bottom: 0,
                width: 1,
                backgroundColor: c.grisClair,
                opacity: near ? 0.3 : 1,
              }}
            />
          ),
        )}
      </View>
    )
  }
  const line = (style: ViewStyle, key: string) => (
    <View key={key} style={[{ position: 'absolute', backgroundColor: c.blanc }, style]} />
  )
  const service = (6.95 / L) * 100
  const ball = Math.max(10, s * 0.75)
  const [bx, by] = at([LANDING[0], LANDING[1], 0])
  return (
    <View style={{ width, height }} accessibilityRole="image" accessibilityLabel={label}>
      {/* Sol de la piste, vu de dessus puis basculé */}
      <View
        style={[
          plane([L / 2, W / 2, 0], L * s, W * s, [
            { scaleX: A * Math.SQRT2 },
            { scaleY: B * Math.SQRT2 },
            { rotate: '45deg' },
          ]),
          { backgroundColor: c.piste },
        ]}
      >
        {line({ left: `${50 - service}%`, top: 0, bottom: 0, width: 2 }, 'sl')}
        {line({ left: `${50 + service}%`, top: 0, bottom: 0, width: 2 }, 'sr')}
        {line({ left: `${50 - service}%`, right: `${50 - service}%`, top: '50%', height: 2 }, 'c')}
      </View>
      {FAR.map((w) => wall(w, false))}
      {/* Filet */}
      <View
        style={[
          plane([L / 2, W / 2, 0.46], W * s, 0.92 * s, [{ skewY: '-30deg' }, { scaleX: A }]),
          { backgroundColor: c.encre, opacity: 0.75, borderTopWidth: 2, borderColor: c.blanc },
        ]}
      />
      {/* Ombre et balle dehors */}
      <View
        style={{
          position: 'absolute',
          left: bx - ball * 0.75,
          top: by - ball * 0.2,
          width: ball * 1.5,
          height: ball * 0.5,
          borderRadius: ball,
          backgroundColor: c.grisFond,
        }}
      />
      {SHOT.map((p, i) => {
        const [x, y] = at(p)
        const d = Math.max(4, s * 0.28)
        return (
          <View
            key={`t${p.map((v) => v.toFixed(2)).join('-')}`}
            style={{
              position: 'absolute',
              left: x - d / 2,
              top: y - d / 2,
              width: d,
              height: d,
              borderRadius: d / 2,
              backgroundColor: c.alerte,
              opacity: 0.35 + (0.65 * i) / SHOT.length,
            }}
          />
        )
      })}
      {NEAR.map((w) => wall(w, true))}
      <View
        style={{
          position: 'absolute',
          left: bx - ball / 2,
          top: by - ball,
          width: ball,
          height: ball,
          borderRadius: ball / 2,
          backgroundColor: c.alerte,
        }}
      />
    </View>
  )
}

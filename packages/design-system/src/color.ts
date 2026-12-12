/** Couleur en teinte (0-360), saturation et valeur (0-1), comme dans les sélecteurs graphiques. */
export type Hsv = { h: number; s: number; v: number }

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export function hexToHsv(hex: string): Hsv {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255) as [
    number,
    number,
    number,
  ]
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = (h * 60 + 360) % 360
  }
  return { h, s: max ? d / max : 0, v: max }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (k: number) => {
    const x = (k + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(x, 4 - x, 1))
  }
  return `#${[f(5), f(3), f(1)]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** Teintes proposées dans le sélecteur : toutes lisibles avec du texte blanc (≥ 4,5:1). */
export const COLOR_PRESETS = [
  { color: '#0068ad', name: 'Bleu piste' },
  { color: '#1d4ed8', name: 'Bleu roi' },
  { color: '#4338ca', name: 'Indigo' },
  { color: '#1e3a5f', name: 'Marine' },
  { color: '#0e7490', name: 'Cyan' },
  { color: '#0f766e', name: 'Sarcelle' },
  { color: '#00603a', name: 'Vert club' },
  { color: '#15803d', name: 'Vert' },
  { color: '#3f6212', name: 'Olive' },
  { color: '#a34400', name: 'Orange brûlé' },
  { color: '#b45309', name: 'Ambre' },
  { color: '#ab1f24', name: 'Rouge' },
  { color: '#be123c', name: 'Framboise' },
  { color: '#9d174d', name: 'Fuchsia' },
  { color: '#5d3c96', name: 'Violet' },
  { color: '#6d28d9', name: 'Pourpre' },
  { color: '#57534e', name: 'Taupe' },
  { color: '#111111', name: 'Encre' },
] as const

/**
 * Tokens du design system (maquettes « PadelJA — Design »). Angles droits, encre sur papier,
 * une seule couleur : le bleu piste pour ce qui est en direct, appelé ou qualifié ; l'orange pour le retard et le forfait.
 * Valeurs oklch des maquettes converties en hex (React Native ne lit pas oklch partout).
 */
export const colors = {
  piste: '#0068ad', // oklch(0.5 0.14 245)
  pisteHover: '#00599c', // oklch(0.45 0.14 245)
  /** Bleu foncé des menus (menu du club, menu du tournoi, barre joueur) : maquette Web · Joueur en couleur, JC-B. */
  menu: '#004c80',
  menuHover: '#003d66',
  encre: '#111111',
  papier: '#F2EFE8',
  blanc: '#FFFFFF',
  alerte: '#ae3200', // oklch(0.5 0.17 40)
  grisFond: '#D9D6CF',
  grisTexte: '#555555',
  grisClair: '#999999',
} as const

/** Mode sombre (le soir, en salle) : mêmes rôles, couleurs éclaircies pour garder ≥ 7:1 sur le fond nuit. */
export const colorsNuit = {
  ...colors,
  piste: '#5eaceb', // oklch(0.72 0.12 245)
  encre: '#F2EFE8',
  papier: '#111111',
  /** Surface (champs, cartes) : gris nuit, pas blanc. */
  blanc: '#1E1E1E',
  grisFond: '#2E2E2E',
  grisTexte: '#B5B1A8',
  alerte: '#f88f4f', // oklch(0.75 0.15 50)
} as const

export type Palette = { [K in keyof typeof colors]: string }

/** Noms des polices chargées par l'app (@expo-google-fonts). */
export const fonts = {
  display: 'Anton_400Regular',
  mono: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium',
  monoBold: 'IBMPlexMono_600SemiBold',
} as const

/** Échelle typographique : Anton pour heures, pistes, paires, scores ; Plex Mono pour données et libellés. */
export const type = {
  page: 112,
  section: 64,
  heure: 48,
  sousTitre: 32,
  paire: 26,
  texte: 15,
  donnee: 14,
  libelle: 12,
} as const

/** Grille de 8 px. */
export const space = [0, 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 64] as const

/** Filets : 4 px sous les en-têtes, 1,5 px entre les lignes (2 px en plein soleil). */
export const rules = { section: 4, ligne: 1.5, soleil: 2 } as const

/** Luminance relative WCAG d'une couleur #RRGGBB. */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Rapport de contraste WCAG entre deux couleurs (1 à 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Cible tactile minimale (une main, au bord des pistes). */
export const touch = 48

/**
 * Thème TV (écran 50 pouces à 10 m) : corps minimal de 40 px, soit environ 25 mm de capitale en 1080p.
 * ponytail: valeurs tirées de la règle « 25 mm de hauteur de caractère par 10 m » ; à valider sur l'écran du club pilote.
 */
export const typeTV = {
  page: 160,
  heure: 96,
  paire: 64,
  score: 96,
  texte: 40,
  libelle: 32,
} as const

/** Assombrit (ou éclaircit) une couleur #RRGGBB d'un facteur 0 à 1. */
function shade(hex: string, f: number) {
  const n = Number.parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f),
  )
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Couleur du club injectée à la place du bleu piste, ajustée jusqu'à garder ≥ 4,5:1 avec le blanc (aplat)
 * et avec le fond (texte) : une couleur claire est assombrie, jamais refusée.
 */
export function clubPalette(base: Palette, club?: string | null): Palette {
  if (!club || !/^#[0-9a-fA-F]{6}$/.test(club)) return base
  const night = luminance(base.papier) < 0.2
  const ok = (c: string) =>
    contrastRatio(c, base.papier) >= 4.5 && (night || contrastRatio(c, base.blanc) >= 4.5)
  let piste = club
  for (let i = 1; i <= 20 && !ok(piste); i++) piste = shade(club, night ? i / 20 : -i / 20)
  return { ...base, piste, pisteHover: shade(piste, night ? 0.1 : -0.1) }
}

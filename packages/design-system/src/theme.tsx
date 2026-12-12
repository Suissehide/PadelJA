import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { useColorScheme } from 'react-native'
import { clubPalette, colors, colorsNuit, type Palette } from './tokens'

const ThemeContext = createContext<Palette>(colors)

/** Palette active : clair (plein soleil) ou sombre selon le système, couleur du club injectée. */
export function ThemeProvider({
  children,
  mode,
  club,
}: {
  children: ReactNode
  mode?: 'clair' | 'sombre'
  club?: string | null
}) {
  const system = useColorScheme()
  const dark = (mode ?? (system === 'dark' ? 'sombre' : 'clair')) === 'sombre'
  const palette = useMemo(() => clubPalette(dark ? colorsNuit : colors, club), [dark, club])
  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)

/**
 * Cadre de focus d'un champ : 3 px dessiné à l'intérieur de la boîte (décalage négatif), par-dessus
 * la bordure. Il ne déborde pas, donc un parent qui rogne (ScrollView, modale, panneau latéral) ne
 * le coupe plus à gauche et à droite.
 */
export const focusRing = (color: string) =>
  ({ outlineColor: color, outlineWidth: 3, outlineOffset: -3, outlineStyle: 'solid' }) as const

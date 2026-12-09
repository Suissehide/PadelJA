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

import { View } from 'react-native'
import { useTheme } from './theme'
import { rules } from './tokens'

/**
 * Illustration des pages d'erreur : une piste de padel vue de dessus (20 × 10 m), et la balle
 * sortie du cadre, avec sa trajectoire. Lignes à l'encre, balle orange (la faute).
 */
export function OffCourt({ width = 320 }: { width?: number }) {
  const c = useTheme()
  const h = width / 2
  const service = (width * 6.95) / 20
  const ball = Math.max(14, width * 0.055)
  const line = { position: 'absolute' as const, backgroundColor: c.encre }
  // Trajectoire : du fond de la piste vers l'extérieur, en haut à droite
  const trail = [0.18, 0.34, 0.5, 0.66, 0.82].map((k, i) => ({
    left: width * (0.62 + 0.36 * k) - 3,
    top: h * (0.72 - 0.84 * k) - 3,
    opacity: 0.2 + i * 0.15,
  }))
  return (
    <View
      style={{ width: width + ball, height: h + ball, paddingTop: ball, paddingRight: ball }}
      accessibilityRole="image"
      accessibilityLabel="Une balle sortie de la piste"
    >
      <View style={{ width, height: h, borderWidth: rules.section, borderColor: c.encre }}>
        {/* Filet */}
        <View style={[line, { left: width / 2 - 3, top: -10, bottom: -10, width: 3 }]} />
        {/* Lignes de service et ligne médiane */}
        {[width / 2 - service, width / 2 + service].map((x) => (
          <View key={x} style={[line, { left: x - 1, top: 0, bottom: 0, width: rules.ligne }]} />
        ))}
        <View
          style={[
            line,
            { left: width / 2 - service, width: service * 2, top: h / 2 - 1, height: rules.ligne },
          ]}
        />
        {trail.map((d) => (
          <View
            key={d.left}
            style={{
              position: 'absolute',
              left: d.left,
              top: d.top,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: c.alerte,
              opacity: d.opacity,
            }}
          />
        ))}
      </View>
      <View
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: ball,
          height: ball,
          borderRadius: ball / 2,
          backgroundColor: c.alerte,
        }}
      />
    </View>
  )
}

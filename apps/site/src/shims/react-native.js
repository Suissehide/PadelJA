/**
 * `react-native` côté site : react-native-web, plus les modules natifs absents du web.
 * react-native-svg ≥ 15.16 importe TurboModuleRegistry (son du toucher Android, jamais appelé sur le web) :
 * sans ce bouchon, Turbopack refuse l'import au build.
 */
export * from 'react-native-web'

export const TurboModuleRegistry = {
  get: () => null,
  getEnforcing: (name) => {
    throw new Error(`Module natif ${name} indisponible sur le web`)
  },
}

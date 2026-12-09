import { Alert, Platform } from 'react-native'

/** Confirmation oui / non, boîte du navigateur sur le web, alerte native sinon. */
export function confirm(title: string, text: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${text}`))
  return new Promise((resolve) =>
    Alert.alert(title, text, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Confirmer', onPress: () => resolve(true) },
    ]),
  )
}

import { Alert, Platform } from 'react-native'
import { tr } from '@/lib/i18n'

/** Confirmation oui / non, boîte du navigateur sur le web, alerte native sinon. */
export function confirm(title: string, text: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${text}`))
  return new Promise((resolve) =>
    Alert.alert(title, text, [
      { text: tr('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: tr('common.confirm'), onPress: () => resolve(true) },
    ]),
  )
}

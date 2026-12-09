import * as Print from 'expo-print'
import { Platform } from 'react-native'

/** Impression d'un document HTML : boîte d'impression du navigateur sur le web, PDF natif sinon (hors ligne). */
export async function printHtml(html: string) {
  if (Platform.OS !== 'web') return Print.printAsync({ html })
  const frame = document.createElement('iframe')
  frame.style.display = 'none'
  document.body.appendChild(frame)
  const doc = frame.contentWindow?.document
  if (!doc) return
  doc.open()
  doc.write(html)
  doc.close()
  frame.contentWindow?.focus()
  frame.contentWindow?.print()
  setTimeout(() => frame.remove(), 1000)
}

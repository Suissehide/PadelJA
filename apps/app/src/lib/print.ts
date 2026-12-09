import * as Print from 'expo-print'
import { Platform, Share } from 'react-native'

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

/** CSV (BOM pour Excel FR) : téléchargé sur le web, partagé sur mobile. */
export async function saveCsv(fileName: string, csv: string) {
  const content = `﻿${csv}`
  if (Platform.OS !== 'web') return Share.share({ title: fileName, message: content })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  a.download = fileName
  a.click()
}

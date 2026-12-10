/** Impression d'un document HTML : boîte d'impression du navigateur. */
export async function printHtml(html: string) {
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

/** CSV (BOM pour Excel FR) : téléchargé. */
export async function saveCsv(fileName: string, csv: string) {
  const content = `﻿${csv}`
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  a.download = fileName
  a.click()
}

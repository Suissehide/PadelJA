import { academyQuestions, calcExercise } from '@padelja/fft-rules'
import { translateAcademy } from '@padelja/shared'
import { describe, expect, it } from 'vitest'

/** Les questions sont générées : une nouvelle tournure sans traduction doit se voir ici. */
describe("traduction des questions de l'Académie", () => {
  const texts = [
    ...academyQuestions().flatMap((q) => [q.question, ...q.choices, q.explanation]),
    ...Array.from({ length: 60 }, (_, i) => calcExercise(`graine-${i}`)).flatMap((e) => [
      e.question,
      e.explanation,
    ]),
  ]
  // Codes, nombres et durées, identiques dans les trois langues
  const neutral = /^(\d+|\d+ (min|h)|\d+ h \d+|[A-F]\d?|P\d+|U\d+)$/
  const french = /\b(paire|matchs|joueur|avant|jeux|décisif|repos|toutes|soit|ans)\b/i

  it.each(['en', 'es'] as const)('%s : aucune phrase laissée en français', (locale) => {
    const missing = [...new Set(texts)].filter((text) => {
      const out = translateAcademy(locale, text)
      if (neutral.test(text)) return out !== text
      return french.test(out) || (out === text && !/^(No|\d+ points\.)$/.test(out))
    })
    expect(missing).toEqual([])
  })

  it('le français ne change pas', () => {
    expect(texts.filter((t) => translateAcademy('fr', t) !== t)).toEqual([])
  })
})

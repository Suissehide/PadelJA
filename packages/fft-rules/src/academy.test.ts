import { describe, expect, it } from 'vitest'
import { academyQuestions, calcExercise, examQuestions } from './academy'

describe('Académie JA (PJA-94)', () => {
  const qs = academyQuestions()
  it('au moins 150 questions sourcées, ids uniques, une seule bonne réponse parmi des choix distincts', () => {
    expect(qs.length).toBeGreaterThanOrEqual(150)
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length)
    for (const q of qs) {
      expect(q.source).toMatch(/Guide de la compétition/)
      expect(new Set(q.choices).size).toBe(q.choices.length)
      expect(q.choices.length).toBeGreaterThanOrEqual(2)
      expect(q.choices[q.answer]).toBeDefined()
    }
    const a2 = qs.find((q) => q.id === 'repos-A2')
    expect(a2?.choices[a2?.answer ?? 0]).toBe('90 min')
  })
  it('examen blanc : 20 questions, tous les thèmes, reproductible', () => {
    const exam = examQuestions('graine')
    expect(exam).toHaveLength(20)
    expect(new Set(exam.map((q) => q.theme)).size).toBe(6)
    expect(examQuestions('graine').map((q) => q.id)).toEqual(exam.map((q) => q.id))
  })
  it('exercice de calcul cohérent', () => {
    const ex = calcExercise('x')
    expect(ex.answer).toBeGreaterThanOrEqual(0)
    expect(ex.question).toMatch(/paires/)
  })
})

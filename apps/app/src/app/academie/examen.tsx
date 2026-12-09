import { examQuestions } from '@padelja/fft-rules'
import { Link } from 'expo-router'
import { useMemo } from 'react'
import { Text } from 'react-native'
import { Quiz } from '@/components/Quiz'
import { SitePage, site } from '@/components/Site'

/** Examen blanc (PJA-94) : 20 questions réparties sur tous les thèmes, 20 minutes. */
export default function AcademyExam() {
  const questions = useMemo(() => examQuestions(String(Date.now())), [])
  return (
    <SitePage
      page="academie-examen"
      title="Examen blanc de juge-arbitre padel"
      description="Examen blanc de 20 questions chronométré pour s'entraîner à l'examen de juge-arbitre de padel FFT."
    >
      <Text style={site.kicker}>ACADÉMIE JA · EXAMEN BLANC</Text>
      <Text style={site.h1}>Examen blanc</Text>
      <Quiz questions={questions} seconds={20 * 60} name="examen" />
      <Link href="/academie" style={site.p}>
        ← Académie JA
      </Link>
    </SitePage>
  )
}

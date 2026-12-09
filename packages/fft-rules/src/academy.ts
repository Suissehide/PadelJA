import { pointsFor, sharedRankPoints } from './points'
import { getRules } from './rules'
import { rng, shuffle } from './seeding'
import type { MatchFormatCode } from './types'

/**
 * Académie JA (PJA-94) : questions générées depuis le référentiel de la saison, donc justes par
 * construction et à jour à chaque changement de saison. Chaque question cite sa source.
 */
export type AcademyTheme = 'formats' | 'repos' | 'homologation' | 'points' | 'jeunes' | 'arbitrage'
export type AcademyQuestion = {
  id: string
  theme: AcademyTheme
  question: string
  choices: string[]
  answer: number
  explanation: string
  source: string
}

export const ACADEMY_THEMES: Record<AcademyTheme, string> = {
  formats: 'Formats de match',
  repos: 'Repos et horaires',
  homologation: 'Homologation',
  points: 'Barème de points',
  jeunes: 'Jeunes et âges',
  arbitrage: 'Juge-arbitre',
}

const yesNo = ['Oui', 'Non']
const min = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`)

/** Bonne réponse + 3 leurres pris parmi `pool`, dans un ordre stable propre à la question. */
function choice(id: string, right: string, pool: readonly string[]) {
  const random = rng(id)
  const wrong = shuffle(
    [...new Set(pool)].filter((v) => v !== right),
    random,
  ).slice(0, 3)
  const choices = shuffle([right, ...wrong], random)
  return { choices, answer: choices.indexOf(right) }
}

export function academyQuestions(version?: string): AcademyQuestion[] {
  const r = getRules(version)
  const ch1 = `${r.source} (règles générales)`
  const ch2 = `Guide de la compétition padel FFT, chapitre II (barèmes), saison ${r.version}`
  const out: AcademyQuestion[] = []
  const add = (
    q: Omit<AcademyQuestion, 'choices' | 'answer' | 'source'> & { source?: string },
    right: string,
    pool: readonly string[],
  ) => out.push({ source: ch1, ...q, ...choice(q.id, right, pool) })

  const formats = Object.values(r.formats)
  const labels = formats.map((f) => f.label)
  const rests = formats.map((f) => min(f.restMin))
  for (const f of formats) {
    add(
      {
        id: `format-${f.code}`,
        theme: 'formats',
        question: `Que désigne le format ${f.code} ?`,
        explanation: `${f.code} : ${f.label}.`,
      },
      f.label,
      labels,
    )
    add(
      {
        id: `format-${f.code}-code`,
        theme: 'formats',
        question: `Quel format correspond à « ${f.label} » ?`,
        explanation: `C'est le format ${f.code}.`,
      },
      f.code,
      formats.map((x) => x.code),
    )
    add(
      {
        id: `format-${f.code}-pd`,
        theme: 'formats',
        question: `Le format ${f.code} se joue-t-il avec le point décisif à 40-40 ?`,
        explanation: `${f.code} : ${f.label}.`,
      },
      f.decidingPoint ? 'Oui' : 'Non',
      yesNo,
    )
    if (f.restMin > 0)
      add(
        {
          id: `repos-${f.code}`,
          theme: 'repos',
          question: `Repos minimum d'une paire après un match au format ${f.code} ?`,
          explanation: `Après un match ${f.code}, au moins ${min(f.restMin)} de repos.`,
        },
        min(f.restMin),
        rests,
      )
  }
  const hours = ['6 h', '7 h', '8 h', '9 h', '10 h']
  add(
    {
      id: 'horaire-debut',
      theme: 'repos',
      question: 'À quelle heure, au plus tôt, peut commencer un match ?',
      explanation: `Pas de match avant ${r.firstStartHour} h.`,
    },
    `${r.firstStartHour} h`,
    hours,
  )
  add(
    {
      id: 'horaire-fin',
      theme: 'repos',
      question: 'À partir de quelle heure aucun match ne peut plus commencer ?',
      explanation: `Aucun match ne commence à ${r.lastStartHour % 24} h ou après.`,
    },
    r.lastStartHour === 24 ? 'Minuit' : `${r.lastStartHour} h`,
    ['22 h', '23 h', 'Minuit', '1 h'],
  )
  add(
    {
      id: 'repos-jours',
      theme: 'repos',
      question: "Repos minimum entre le dernier match d'une journée et le premier du lendemain ?",
      explanation: `${min(r.restBetweenDaysMin)} entre deux journées.`,
    },
    min(r.restBetweenDaysMin),
    ['8 h', '10 h', '12 h', '9 h', '6 h'],
  )
  add(
    {
      id: 'repos-e',
      theme: 'repos',
      question: 'Au format E, au bout de combien de matchs consécutifs une pause est-elle due ?',
      explanation: `Une pause tous les ${r.formatERestEvery} matchs E consécutifs.`,
    },
    String(r.formatERestEvery),
    ['2', '3', '4', '5'],
  )

  const n = (v: number) => String(v)
  add(
    {
      id: 'homol-paires',
      theme: 'homologation',
      question: "Nombre minimum de paires pour qu'une épreuve soit homologuée ?",
      explanation: `En dessous de ${r.minPairsForHomologation} paires, l'épreuve n'est pas homologuée (0 point).`,
    },
    n(r.minPairsForHomologation),
    ['3', '4', '6', '8', '5'],
  )
  add(
    {
      id: 'homol-matchs',
      theme: 'homologation',
      question:
        'Combien de matchs une paire doit-elle pouvoir jouer au minimum (formats standards) ?',
      explanation: `${r.minMatchesPerPair.standard} matchs minimum, ${r.minMatchesPerPair.shortFormats} en formats courts.`,
    },
    n(r.minMatchesPerPair.standard),
    ['2', '3', '4', '5'],
  )
  add(
    {
      id: 'homol-matchs-courts',
      theme: 'homologation',
      question: 'Et en formats courts, combien de matchs minimum par paire ?',
      explanation: `${r.minMatchesPerPair.shortFormats} matchs minimum en formats courts.`,
    },
    n(r.minMatchesPerPair.shortFormats),
    ['3', '4', '5', '6'],
  )
  add(
    {
      id: 'homol-categories',
      theme: 'homologation',
      question: "Laquelle de ces catégories n'existe pas cette saison ?",
      explanation: `Catégories : ${r.categories.join(', ')}.`,
    },
    'P150',
    ['P150', ...r.categories],
  )

  const groups = r.ageGroups.filter((g) => g.group.startsWith('U'))
  const ranges = r.ageGroups.map((g) =>
    g.maxAge === null ? `${g.minAge} ans et plus` : `${g.minAge}-${g.maxAge} ans`,
  )
  for (const g of groups)
    add(
      {
        id: `age-${g.group}`,
        theme: 'jeunes',
        question: `Quels âges (dans l'année sportive) couvre la catégorie ${g.group} ?`,
        explanation: `${g.group} : ${g.minAge} à ${g.maxAge} ans.`,
      },
      `${g.minAge}-${g.maxAge} ans`,
      ranges,
    )
  add(
    {
      id: 'age-min',
      theme: 'jeunes',
      question: 'Âge minimum pour jouer en compétition ?',
      explanation: `${r.minCompetitionAge} ans minimum.`,
    },
    `${r.minCompetitionAge} ans`,
    ['7 ans', '8 ans', '9 ans', '10 ans', '11 ans'],
  )
  const allCodes = formats.map((f) => f.code)
  const banned = allCodes.filter((c) => !r.youthFormats.includes(c))
  for (const c of banned)
    add(
      {
        id: `jeunes-format-${c}`,
        theme: 'jeunes',
        question: 'Lequel de ces formats est interdit en jeunes ?',
        explanation: `Formats autorisés en jeunes : ${r.youthFormats.join(', ')}.`,
      },
      c,
      r.youthFormats as readonly MatchFormatCode[],
    )

  const cats = r.categories
  for (const [level, max] of Object.entries(r.japMaxCategory))
    add(
      {
        id: `jap-${level}`,
        theme: 'arbitrage',
        question: `Jusqu'à quelle catégorie un ${level} peut-il être juge-arbitre ?`,
        explanation: `${level} : ${max ?? 'toutes catégories'}.`,
      },
      max ?? 'Toutes',
      [...cats, 'Toutes'],
    )

  // Barèmes : vainqueur et finaliste, par catégorie et par tranche de paires
  for (const cat of cats) {
    const brackets = r.points.fixed[cat] ? [16] : r.points.pairBrackets
    for (const max of brackets) {
      const pairs = Math.max(r.minPairsForHomologation, Math.min(max, 64))
      for (const rank of [1, 2, 3]) {
        const pts = pointsFor(cat, rank, { pairs })
        const pool = [1, 2, 3, 4, 5]
          .map((k) => pointsFor(cat, k, { pairs }))
          .concat(
            brackets.map((b) =>
              pointsFor(cat, rank, { pairs: Math.max(r.minPairsForHomologation, Math.min(b, 64)) }),
            ),
            [pts + 5, pts * 2, Math.round(pts / 2)],
          )
        add(
          {
            id: `points-${cat}-${pairs}-${rank}`,
            theme: 'points',
            question: `${cat} messieurs à ${pairs} paires : combien de points pour chaque joueur ${['de la paire vainqueur', 'de la paire finaliste', 'de la paire classée 3e'][rank - 1]} ?`,
            explanation: `${pts} points.`,
            source: ch2,
          },
          n(pts),
          pool.map(n),
        )
      }
    }
  }
  return out
}

/** Examen blanc : `count` questions tirées au sort, réparties entre les thèmes. */
export function examQuestions(seed: string, count = 20, version?: string) {
  const random = rng(seed)
  const byTheme = new Map<AcademyTheme, AcademyQuestion[]>()
  for (const q of shuffle(academyQuestions(version), random))
    byTheme.set(q.theme, [...(byTheme.get(q.theme) ?? []), q])
  const out: AcademyQuestion[] = []
  while (out.length < count && [...byTheme.values()].some((l) => l.length))
    for (const list of byTheme.values()) {
      const q = list.shift()
      if (q && out.length < count) out.push(q)
    }
  return shuffle(out, random)
}

/** Exercice de calcul JAP : points d'un rang partagé (perdants d'un tour), réponse numérique. */
export function calcExercise(seed: string, version?: string) {
  const r = getRules(version)
  const random = rng(seed)
  const cats = r.categories.filter((c) => !r.points.fixed[c])
  const cat = cats[Math.floor(random() * cats.length)] ?? 'P100'
  const pairs = 8 + Math.floor(random() * 25)
  const rounds = [
    { label: 'perdants des demi-finales', from: 3, to: 4 },
    { label: 'perdants des quarts de finale', from: 5, to: 8 },
    { label: 'perdants des huitièmes de finale', from: 9, to: 16 },
  ].filter((x) => x.to <= pairs)
  const round = rounds[Math.floor(random() * rounds.length)] ?? rounds[0]
  if (!round) throw new Error('Aucun tour possible')
  const answer = sharedRankPoints(cat, round.from, round.to, { pairs })
  return {
    question: `${cat} messieurs, ${pairs} paires classées, sans matchs de classement : combien de points pour chaque joueur des ${round.label} (${round.from}e-${round.to}e) ?`,
    answer,
    explanation: `Un rang partagé prend le rang le moins favorable : ${round.to}e place à ${pairs} paires, soit ${answer} points.`,
    source: `Guide de la compétition padel FFT, chapitre II (barèmes), saison ${r.version}`,
  }
}

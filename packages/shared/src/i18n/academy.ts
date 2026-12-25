import { type Locale, phraseTranslator, translateLabel } from './index'

/**
 * Questions de l'Académie JA (packages/fft-rules/src/academy.ts), composées en français depuis le
 * référentiel : `[français, anglais, espagnol]`. À part de PHRASES : « {code} : {label}. » est trop
 * large pour les messages de l'app. Une question absente reste en français.
 */
export const ACADEMY_PHRASES: readonly (readonly [string, string, string])[] = [
  ['Oui', 'Yes', 'Sí'],
  ['Non', 'No', 'No'],
  ['Minuit', 'Midnight', 'Medianoche'],
  ['Toutes', 'All', 'Todas'],
  ['toutes catégories', 'all categories', 'todas las categorías'],
  ['{n} ans', '{n} years old', '{n} años'],
  ['{n} ans et plus', '{n} and over', '{n} años o más'],
  ['Que désigne le format {code} ?', 'What is format {code}?', '¿Qué es el formato {code}?'],
  [
    '{code} : 1 super jeu décisif à {n} points.',
    '{code}: 1 super tie-break to {n} points.',
    '{code}: 1 súper tie-break a {n} puntos.',
  ],
  ['{code} : {label}.', '{code}: {label}.', '{code}: {label}.'],
  [
    'Quel format correspond à « {label} » ?',
    'Which format is “{label}”?',
    '¿Qué formato corresponde a «{label}»?',
  ],
  ["C'est le format {code}.", 'It is format {code}.', 'Es el formato {code}.'],
  [
    'Le format {code} se joue-t-il avec le point décisif à 40-40 ?',
    'Is format {code} played with a golden point at 40-40?',
    '¿El formato {code} se juega con punto de oro en 40-40?',
  ],
  [
    "Repos minimum d'une paire après un match au format {code} ?",
    'Minimum rest for a pair after a match in format {code}?',
    '¿Descanso mínimo de una pareja tras un partido en formato {code}?',
  ],
  [
    'Après un match {code}, au moins {rest} de repos.',
    'After a match in format {code}, at least {rest} of rest.',
    'Tras un partido {code}, al menos {rest} de descanso.',
  ],
  [
    'À quelle heure, au plus tôt, peut commencer un match ?',
    'What is the earliest time a match can start?',
    '¿A qué hora, como muy pronto, puede empezar un partido?',
  ],
  ['Pas de match avant {n} h.', 'No match before {n}:00.', 'Ningún partido antes de las {n} h.'],
  [
    'À partir de quelle heure aucun match ne peut plus commencer ?',
    'From what time can no match start?',
    '¿A partir de qué hora ya no puede empezar ningún partido?',
  ],
  [
    'Aucun match ne commence à {n} h ou après.',
    'No match starts at {n}:00 or later.',
    'Ningún partido empieza a las {n} h o después.',
  ],
  [
    "Repos minimum entre le dernier match d'une journée et le premier du lendemain ?",
    'Minimum rest between the last match of one day and the first of the next?',
    '¿Descanso mínimo entre el último partido de un día y el primero del siguiente?',
  ],
  ['{rest} entre deux journées.', '{rest} between two days.', '{rest} entre dos jornadas.'],
  [
    'Au format E, au bout de combien de matchs consécutifs une pause est-elle due ?',
    'In format E, after how many matches in a row is a break due?',
    'En formato E, ¿tras cuántos partidos consecutivos corresponde una pausa?',
  ],
  [
    'Une pause tous les {n} matchs E consécutifs.',
    'One break every {n} format E matches in a row.',
    'Una pausa cada {n} partidos E consecutivos.',
  ],
  [
    "Nombre minimum de paires pour qu'une épreuve soit homologuée ?",
    'Minimum number of pairs for an event to be approved?',
    '¿Número mínimo de parejas para que una prueba esté homologada?',
  ],
  [
    "En dessous de {n} paires, l'épreuve n'est pas homologuée (0 point).",
    'Below {n} pairs, the event is not approved (0 points).',
    'Con menos de {n} parejas, la prueba no está homologada (0 puntos).',
  ],
  [
    'Combien de matchs une paire doit-elle pouvoir jouer au minimum (formats standards) ?',
    'How many matches must a pair be able to play at least (standard formats)?',
    '¿Cuántos partidos debe poder jugar una pareja como mínimo (formatos estándar)?',
  ],
  [
    '{n} matchs minimum, {short} en formats courts.',
    'At least {n} matches, {short} in short formats.',
    'Mínimo {n} partidos, {short} en formatos cortos.',
  ],
  [
    'Et en formats courts, combien de matchs minimum par paire ?',
    'And in short formats, how many matches at least per pair?',
    'Y en formatos cortos, ¿cuántos partidos como mínimo por pareja?',
  ],
  [
    '{n} matchs minimum en formats courts.',
    'At least {n} matches in short formats.',
    'Mínimo {n} partidos en formatos cortos.',
  ],
  [
    "Laquelle de ces catégories n'existe pas cette saison ?",
    'Which of these categories does not exist this season?',
    '¿Cuál de estas categorías no existe esta temporada?',
  ],
  ['Catégories : {list}.', 'Categories: {list}.', 'Categorías: {list}.'],
  [
    "Quels âges (dans l'année sportive) couvre la catégorie {group} ?",
    'Which ages (in the sports year) does category {group} cover?',
    '¿Qué edades (en el año deportivo) abarca la categoría {group}?',
  ],
  ['{group} : {a} à {b} ans.', '{group}: ages {a} to {b}.', '{group}: de {a} a {b} años.'],
  [
    'Âge minimum pour jouer en compétition ?',
    'Minimum age to play in competition?',
    '¿Edad mínima para jugar en competición?',
  ],
  ['{n} ans minimum.', '{n} years minimum.', '{n} años como mínimo.'],
  [
    'Lequel de ces formats est interdit en jeunes ?',
    'Which of these formats is not allowed for juniors?',
    '¿Cuál de estos formatos está prohibido en categorías de menores?',
  ],
  [
    'Formats autorisés en jeunes : {list}.',
    'Formats allowed for juniors: {list}.',
    'Formatos permitidos en menores: {list}.',
  ],
  [
    "Jusqu'à quelle catégorie un {level} peut-il être juge-arbitre ?",
    'Up to which category can a {level} be the referee?',
    '¿Hasta qué categoría puede ser juez árbitro un {level}?',
  ],
  [
    '{cat} messieurs à {n} paires : combien de points pour chaque joueur {who} ?',
    '{cat} men with {n} pairs: how many points for each player {who}?',
    '{cat} masculino con {n} parejas: ¿cuántos puntos para cada jugador {who}?',
  ],
  ['de la paire vainqueur', 'in the winning pair', 'de la pareja ganadora'],
  ['de la paire finaliste', 'in the runner-up pair', 'de la pareja finalista'],
  ['de la paire classée 3e', 'in the pair finishing 3rd', 'de la pareja clasificada 3.ª'],
  ['{n} points.', '{n} points.', '{n} puntos.'],
  [
    '{cat} messieurs, {n} paires classées, sans matchs de classement : combien de points pour chaque joueur des {who} ({from}e-{to}e) ?',
    '{cat} men, {n} pairs ranked, without placement matches: how many points for each of the {who} (places {from}-{to})?',
    '{cat} masculino, {n} parejas clasificadas, sin partidos de clasificación: ¿cuántos puntos para cada jugador de los {who} (puestos {from}-{to})?',
  ],
  ['perdants des demi-finales', 'losing semi-finalists', 'perdedores de semifinales'],
  ['perdants des quarts de finale', 'losing quarter-finalists', 'perdedores de cuartos de final'],
  [
    'perdants des huitièmes de finale',
    'players losing in the round of 16',
    'perdedores de octavos de final',
  ],
  [
    'Un rang partagé prend le rang le moins favorable : {to}e place à {n} paires, soit {pts} points.',
    'A shared rank takes the least favourable place: place {to} with {n} pairs, so {pts} points.',
    'Un puesto compartido toma el menos favorable: puesto {to} con {n} parejas, es decir, {pts} puntos.',
  ],
]

const phrase = phraseTranslator(ACADEMY_PHRASES, translateLabel)

/** Question, choix ou explication de l'Académie dans la langue voulue ; tel quel s'il n'est pas connu. */
export const translateAcademy = (locale: Locale, text: string) =>
  phrase(locale, text) ?? translateLabel(locale, text)

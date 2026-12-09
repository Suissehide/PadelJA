import { simplify } from './normalize'

export type Layout = 'pair-per-row' | 'player-per-row'

/**
 * Gabarit d'export : pour chaque champ, les intitulés de colonne possibles. L'écran de
 * correspondance (PJA-19) enregistre un gabarit inconnu en prenant les intitulés exacts du fichier.
 * Champs : lastName, firstName, licence, ranking, sex, birth (suffixés 1 et 2 en « une paire par
 * ligne »), status, et pair (numéro de paire) en « un joueur par ligne ».
 */
export type Template = {
  id: string
  layout: Layout
  columns: Record<string, string[]>
  /** Champs requis, si différents de ceux de la disposition (tableur sans licence : PJA-112). */
  required?: string[]
}

const REQUIRED: Record<Layout, string[]> = {
  'pair-per-row': ['lastName1', 'firstName1', 'licence1', 'lastName2', 'firstName2', 'licence2'],
  'player-per-row': ['lastName', 'firstName', 'licence', 'pair'],
}

const PLAYER: Record<string, string[]> = {
  lastName: ['nom'],
  firstName: ['prenom'],
  licence: ['licence', 'n licence', 'numero de licence', 'num licence', 'licence fft'],
  ranking: ['classement', 'clt', 'rang', 'classement fft', 'cl'],
  sex: ['sexe', 'genre'],
  birth: ['date de naissance', 'naissance', 'annee de naissance', 'ne le', 'millesime'],
}
const STATUS = ['statut', 'etat', 'liste', 'type inscription', 'type']

/** « nom » → « nom j1 », « nom joueur 1 », « nom 1 », « j1 nom »… */
const suffixed = (aliases: string[], i: number) =>
  aliases.flatMap((a) => [
    `${a} j${i}`,
    `${a} joueur ${i}`,
    `${a} ${i}`,
    `j${i} ${a}`,
    `joueur ${i} ${a}`,
  ])

// ponytail: intitulés supposés, à recaler sur les vrais exports MOJA (PJA-4) par une nouvelle version
export const BUILTIN_TEMPLATES: Template[] = [
  {
    id: 'moja-paires-v1',
    layout: 'pair-per-row',
    columns: {
      ...Object.fromEntries(
        [1, 2].flatMap((i) => Object.entries(PLAYER).map(([k, a]) => [`${k}${i}`, suffixed(a, i)])),
      ),
      status: STATUS,
    },
  },
  {
    id: 'moja-joueurs-v1',
    layout: 'player-per-row',
    columns: {
      ...PLAYER,
      status: STATUS,
      pair: ['paire', 'n paire', 'equipe', 'n equipe', 'numero equipe', 'binome', 'id equipe'],
    },
  },
  // Tableur tenu à la main par le club (PJA-112) : joueur puis partenaire, licence facultative
  {
    id: 'tableur-v1',
    layout: 'pair-per-row',
    required: ['lastName1', 'lastName2'],
    columns: {
      lastName1: ['nom', 'nom joueur', 'joueur', 'last name', 'surname'],
      firstName1: ['prenom', 'prenom joueur', 'first name'],
      licence1: ['licence', 'n licence', 'licence joueur'],
      ranking1: ['classement', 'clt', 'classement joueur'],
      birth1: ['annee de naissance', 'naissance', 'date de naissance'],
      sex1: ['sexe', 'genre'],
      lastName2: ['nom partenaire', 'partenaire', 'partenaire nom', 'nom du partenaire', 'partner'],
      firstName2: ['prenom partenaire', 'partenaire prenom', 'prenom du partenaire'],
      licence2: ['licence partenaire', 'partenaire licence', 'licence du partenaire'],
      ranking2: ['classement partenaire', 'clt partenaire'],
      birth2: ['naissance partenaire', 'annee de naissance partenaire'],
      sex2: ['sexe partenaire'],
      status: STATUS,
    },
  },
]

/** Index de colonne de chaque champ du gabarit dans cette ligne d'en-tête, ou null si un champ requis manque. */
export function matchHeader(template: Template, header: unknown[]): Record<string, number> | null {
  const cells = header.map(simplify)
  const found: Record<string, number> = {}
  for (const [field, aliases] of Object.entries(template.columns)) {
    const wanted = aliases.map(simplify)
    const i = cells.findIndex((c) => c && wanted.includes(c))
    if (i >= 0) found[field] = i
  }
  return (template.required ?? REQUIRED[template.layout]).every((f) => f in found) ? found : null
}

import { drawTrees } from './draw-trees'
import {
  formatMoney,
  INTL,
  type Locale,
  type MessageKey,
  translate,
  translateLabel,
  type Vars,
} from './i18n'
import {
  DEFAULT_JA_EXPENSES,
  type DrawMatch,
  type DrawView,
  type JaReport,
  type TournamentRanking,
} from './schemas/draws'
import type { PoolsView } from './schemas/pools'
import type { RegistrationDetail } from './schemas/registrations'

/** Informations affichées sur les documents imprimés. */
export type PrintOptions = { rankings: boolean; scores: boolean; blank: boolean }
type Player = Pick<
  RegistrationDetail['players'][number],
  'firstName' | 'lastName' | 'birthYear' | 'ranking'
>

/** Mention affichée à la place du nom d'un joueur opposé à l'affichage public. */
export const HIDDEN_NAME = 'Joueur masqué'
/** Mention traduite dans un nom de paire déjà composé (« Joueur masqué / LEROY »). */
export const translateHidden = (locale: Locale, names: string) =>
  names.replaceAll(HIDDEN_NAME, translate(locale, 'visuel.joueurMasque'))

/**
 * Nom d'un joueur, fonction unique de toutes les surfaces (PJA-52). Par défaut, vue publique (page du
 * tournoi, « ma paire », TV, convocations, impressions affichées) : moins de 15 ans dans l'année réduit
 * à « Prénom N. », joueur opposé à l'affichage remplacé par « Joueur masqué ». `pub: false` pour les
 * écrans du JAP, connectés, qui gardent le nom.
 */
export function printName(
  p: Player & { hideName?: boolean },
  pub = true,
  year = new Date().getFullYear(),
) {
  if (!pub) return p.lastName
  if (p.hideName) return HIDDEN_NAME
  return p.birthYear && year - p.birthYear < 15
    ? `${p.firstName} ${p.lastName.charAt(0)}.`
    : p.lastName
}

const esc = (s: string | number) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  )

/** Libellé imprimable de chaque paire (noms masqués, classements en option). */
export function teamLabels(
  regs: Pick<RegistrationDetail, 'teamId' | 'players'>[],
  o: PrintOptions,
) {
  return new Map(
    regs.map((r) => [
      r.teamId,
      r.players
        .map((p) => printName(p) + (o.rankings && p.ranking ? ` (${p.ranking})` : ''))
        .join(' / '),
    ]),
  )
}

const score = (s: { a: number; b: number }[] | null, o: PrintOptions) =>
  o.scores && !o.blank && s ? s.map((x) => `${x.a}-${x.b}`).join(' ') : ''

function page(title: string, subtitle: string, body: string, locale: Locale = 'fr') {
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4;margin:10mm}body{font:10px/1.3 'IBM Plex Mono',monospace;color:#111}
h1{font:700 22px Arial Narrow,Arial,sans-serif;margin:0}h2{font-size:11px;margin:10px 0 4px;letter-spacing:.06em}
p.sub{margin:2px 0 8px;color:#555}table{width:100%;border-collapse:collapse}
td,th{border-bottom:1px solid #111;padding:2px 4px;text-align:left;vertical-align:top}th{font-size:9px}
.r{text-align:right}.trees{display:flex;flex-wrap:wrap;gap:4mm 6mm}.trees>div{break-inside:avoid}.heads,.n{display:flex}.n{align-items:center}
.heads h2{box-sizing:border-box;width:var(--w);padding:0 2mm}
.c{position:relative;box-sizing:border-box;width:var(--w);padding:1px 2mm}.m{border:1px solid #111;padding:1px 3px;break-inside:avoid}
.f{position:relative}.f::after{content:"";position:absolute;right:-.5px;border-right:1px solid #111}
.f:first-child::after{top:50%;bottom:0}.f:last-child::after{top:0;bottom:50%}
.in::before,.out::after{content:"";position:absolute;top:50%;width:2mm;border-top:1px solid #111;margin-top:-.5px}.in::before{left:0}.out::after{right:0}
.m div{display:flex;justify-content:space-between;min-height:12px}.w{font-weight:700}</style></head>
<body><h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p>${body}</body></html>`
}

/** Liste des inscrits : WC numérotées, statut. */
export function registrationsHtml(
  title: string,
  regs: Pick<
    RegistrationDetail,
    'teamId' | 'players' | 'status' | 'seed' | 'wildcardNumber' | 'waitlistRank'
  >[],
  o: PrintOptions,
  locale: Locale = 'fr',
) {
  const labels = teamLabels(regs, o)
  const status = (r: (typeof regs)[number]) =>
    r.status === 'WILDCARD'
      ? `WC${r.wildcardNumber ?? ''}`
      : r.status === 'WAITLIST'
        ? translate(locale, 'print.attente', { n: r.waitlistRank })
        : r.status === 'QUALIFYING'
          ? translate(locale, 'print.qualif')
          : r.seed
            ? translate(locale, 'print.ts', { n: r.seed })
            : ''
  const rows = regs
    .filter((r) => r.status !== 'WITHDRAWN')
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td><td>${esc(labels.get(r.teamId) ?? '')}</td><td>${esc(status(r))}</td></tr>`,
    )
  return page(
    title,
    translate(locale, 'print.liste'),
    `<table><tr><th>#</th><th>${translate(locale, 'print.paire')}</th><th>${translate(locale, 'print.statut')}</th></tr>${rows.join('')}</table>`,
    locale,
  )
}

/** Tableau : un arbre par série (principal, puis classement 3-4, 5-8…), les matchs reliés d'un tour à l'autre. */
export function drawHtml(
  title: string,
  draw: DrawView,
  labels: Map<string, string>,
  o: PrintOptions,
  locale: Locale = 'fr',
) {
  const name = (id: string | null, fallback: string | null, bye: boolean) =>
    id
      ? o.blank
        ? ''
        : (labels.get(id) ?? fallback ?? '')
      : bye
        ? translate(locale, 'print.exempt')
        : ''
  const side = (id: string | null, team: string | null, other: string | null, m: DrawMatch) =>
    `<div class="${m.winnerId && m.winnerId === id ? 'w' : ''}"><span>${esc(name(id, team, m.status === 'NOT_PLAYED' && !!other))}</span>`
  const box = (m: DrawMatch) =>
    `<div class="m">${side(m.teamAId, m.teamA, m.teamBId, m)}</div>${side(m.teamBId, m.teamB, m.teamAId, m)}<span>${esc(score(m.score, o))}</span></div></div>`
  /** Match `k` du tour `r`, précédé des deux matchs qui l'alimentent. */
  const node = (tree: DrawMatch[][], r: number, k: number): string => {
    const m = tree[r]?.[k]
    if (!m) return ''
    const feeders = r
      ? [2 * k, 2 * k + 1].map((i) => `<div class="f">${node(tree, r - 1, i)}</div>`).join('')
      : ''
    const links = `${r ? ' in' : ''}${r < tree.length - 1 ? ' out' : ''}`
    return `<div class="n">${feeders ? `<div>${feeders}</div>` : ''}<div class="c${links}">${box(m)}</div></div>`
  }
  const trees = drawTrees(draw.matches)
  // Même largeur de colonne partout : le plus long arbre tient dans la page (190 mm utiles)
  const width = Math.min(60, Math.floor(190 / Math.max(1, ...trees.map((t) => t.length))))
  const body = `<div class="trees" style="--w:${width}mm">${trees
    .map((tree) => {
      const heads = tree.map(
        (list) => `<h2>${esc(translateLabel(locale, list[0]?.label ?? ''))}</h2>`,
      )
      const last = tree.length - 1
      return `<div><div class="heads">${heads.join('')}</div>${(tree[last] ?? []).map((_, k) => node(tree, last, k)).join('')}</div>`
    })
    .join('')}</div>`
  return page(
    title,
    translate(locale, 'print.tableau', { format: draw.format, size: draw.size }),
    body,
    locale,
  )
}

/** Feuilles de poule : grille des résultats et classement. */
export function poolsHtml(
  title: string,
  view: PoolsView,
  labels: Map<string, string>,
  o: PrintOptions,
  locale: Locale = 'fr',
) {
  const body = view.pools
    .map((pool) => {
      const ids = pool.teams.map((t) => t.teamId)
      const cell = (a: string, b: string) => {
        if (a === b) return '<td style="background:#d9d6cf"></td>'
        const m = pool.matches.find(
          (x) => (x.teamAId === a && x.teamBId === b) || (x.teamAId === b && x.teamBId === a),
        )
        if (!m?.score || !o.scores || o.blank) return '<td></td>'
        const s = m.teamAId === a ? m.score : m.score.map((x) => ({ a: x.b, b: x.a }))
        return `<td>${esc(score(s, o))}</td>`
      }
      const standing = new Map(pool.standings.map((s) => [s.teamId, s]))
      const rows = ids.map((a) => {
        const st = standing.get(a)
        const tail =
          o.blank || !st
            ? '<td></td><td></td>'
            : `<td class="r">${st.points}</td><td class="r">${st.rank}</td>`
        return `<tr><td>${esc(o.blank ? '' : (labels.get(a) ?? ''))}</td>${ids.map((b) => cell(a, b)).join('')}${tail}</tr>`
      })
      const head = ids.map((_, i) => `<th>${i + 1}</th>`).join('')
      return `<h2>${esc(translateLabel(locale, pool.name).toUpperCase())}</h2><table><tr><th>${translate(locale, 'print.paire')}</th>${head}<th class="r">Pts</th><th class="r">${translate(locale, 'print.rang')}</th></tr>${rows.join('')}</table>`
    })
    .join('')
  return page(title, translate(locale, 'print.poules'), body, locale)
}

/** Classement final par épreuve, avec les points FFT. */
export function rankingHtml(title: string, ranking: TournamentRanking, locale: Locale = 'fr') {
  const body = ranking.events
    .filter((e) => e.rows.length)
    .map((e) => {
      const rows = e.rows.map(
        (r) =>
          `<tr><td>${r.from === r.to ? r.from : `${r.from}-${r.to}`}</td><td>${esc(
            r.players.map((p) => printName({ ...p, ranking: null })).join(' / '),
          )}</td><td class="r">${r.points}</td></tr>`,
      )
      return `<h2>${esc(translate(locale, 'print.paires', { label: translateLabel(locale, e.label).toUpperCase(), n: e.pairs }))}</h2><table><tr><th>${translate(locale, 'print.rang')}</th><th>${translate(locale, 'print.paire')}</th><th class="r">${translate(locale, 'print.points')}</th></tr>${rows.join('')}</table>`
    })
    .join('')
  return page(title, translate(locale, 'print.classement'), body, locale)
}

/** Poste proposé d'office dans la note de frais, traduit ; un poste écrit par le JA reste tel quel. */
export const expenseLabel = (locale: Locale, label: string) =>
  DEFAULT_JA_EXPENSES.lines.some((l) => l.label === label) ? translateLabel(locale, label) : label

/** « 03/12/2026 au 04/12/2026 », composé par l'API, dans la langue voulue. */
export const translateDates = (locale: Locale, dates: string) => {
  const [a, b] = dates.split(' au ')
  return a && b ? translate(locale, 'visuel.dates', { a, b }) : dates
}

/** Rapport du JA (PJA-64) : incidents, litiges, forfaits. Le JA choisit la langue du document (français pour la FFT). */
export function jaReportHtml(r: JaReport, locale: Locale = 'fr') {
  const t = (key: MessageKey, vars?: Vars) => translate(locale, key, vars)
  const when = (iso: string) =>
    new Date(iso).toLocaleString(INTL[locale], {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  const row = (cells: string[], tag = 'td') =>
    `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`
  const table = (head: string[], rows: string[]) =>
    `<table>${row(head, 'th')}${rows.join('')}</table>`
  const head = [
    r.club,
    translateDates(locale, r.dates),
    ...(r.homologation ? [t('rapportPdf.homologation', { n: r.homologation })] : []),
    t('rapportPdf.ja', { name: r.referee }),
  ].join(' · ')
  const incidents = r.incidents.length
    ? table(
        [
          t('rapportPdf.heure'),
          t('rapportPdf.type'),
          t('rapportPdf.contexte'),
          t('rapportPdf.description'),
        ],
        r.incidents.map((i) =>
          row([
            when(i.at),
            t(i.kind === 'DISPUTE' ? 'rapport.litige' : 'rapport.incident'),
            esc(translateLabel(locale, i.context)),
            esc(i.text),
          ]),
        ),
      )
    : `<p>${t('rapportPdf.aucunIncident')}</p>`
  const forfeits = r.forfeits.length
    ? table(
        [
          t('rapportPdf.heure'),
          t('rapportPdf.epreuve'),
          t('rapportPdf.paire'),
          t('rapportPdf.justifie'),
          t('rapportPdf.motif'),
        ],
        r.forfeits.map((f) =>
          row([
            when(f.at),
            esc(translateLabel(locale, f.event)),
            esc(f.team),
            f.justified ? t('rapportPdf.oui') : `<b>${t('rapportPdf.non')}</b>`,
            esc(f.reason ?? ''),
          ]),
        ),
      )
    : `<p>${t('rapportPdf.aucunForfait')}</p>`
  const balls = r.balls
    ? `<h2>${t('rapportPdf.balles')}</h2><p>${[
        t('rapportPdf.boites', { n: r.balls.opened, estimate: r.balls.estimate }),
        ...(r.balls.costCents === null
          ? []
          : [
              t('rapportPdf.cout', {
                amount: formatMoney(locale, r.balls.costCents, { cents: true }),
              }),
            ]),
      ].join(' · ')}</p>`
    : ''
  return page(
    t('rapportPdf.titre', { name: r.tournament }),
    head,
    `<h2>${t('rapport.incidentsLitiges')}</h2>${incidents}<h2>${t('rapportPdf.forfaits')}</h2>${forfeits}${balls}<h2>${t('rapportPdf.signatureJa')}</h2><p style="height:20mm"></p>`,
    locale,
  )
}

/** Note de frais du JA (PJA-64), dans la langue choisie ; les postes proposés d'office sont traduits. */
export function jaExpensesHtml(r: JaReport, locale: Locale = 'fr') {
  const t = (key: MessageKey, vars?: Vars) => translate(locale, key, vars)
  const euros = (cents: number) => formatMoney(locale, cents, { cents: true })
  const lines = r.expenses.lines.filter((l) => l.quantity > 0)
  const total = lines.reduce((s, l) => s + Math.round(l.quantity * l.unitCents), 0)
  return page(
    t('fraisPdf.titre', { name: r.tournament }),
    [r.club, translateDates(locale, r.dates), t('rapportPdf.ja', { name: r.referee })].join(' · '),
    `<table><tr><th>${t('fraisPdf.poste')}</th><th class="r">${t('fraisPdf.quantite')}</th><th class="r">${t('fraisPdf.prixUnitaire')}</th><th class="r">${t('fraisPdf.montant')}</th></tr>${lines
      .map(
        (l) =>
          `<tr><td>${esc(expenseLabel(locale, l.label))}</td><td class="r">${l.quantity}</td><td class="r">${euros(l.unitCents)}</td><td class="r">${euros(Math.round(l.quantity * l.unitCents))}</td></tr>`,
      )
      .join(
        '',
      )}<tr><td class="w">${t('fraisPdf.total')}</td><td></td><td></td><td class="r w">${euros(total)}</td></tr></table>
<h2>${t('fraisPdf.signatures')}</h2><div class="cols"><div><p>${t('fraisPdf.leJa')}</p><p style="height:20mm"></p></div><div><p>${t('fraisPdf.leClub')}</p><p style="height:20mm"></p></div></div>`,
    locale,
  )
}

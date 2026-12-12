import { b, board, button, esc, h2, mailPage, note, p, rows } from './mail'
import type { MonthlyReport } from './schemas/clubs'

const euros = (c: number) => `${(c / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`
const delta = (a: number, b: number) =>
  b ? ` (${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)} %)` : ''

/** Bilan du mois en HTML (e-mail et impression PDF depuis l'app ; sans `url`, pas de bouton). */
export function monthlyReportHtml(r: MonthlyReport, url: string) {
  const c = r.current
  const prev = r.previous
  const pct = (x: number) => `${Math.round(x * 100)} %`
  const [y, m] = r.month.split('-').map(Number) as [number, number]
  const month = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return mailPage({
    title: `Bilan de ${month}`,
    context: r.club,
    preheader: `${c.tournaments} tournois, ${c.teams} paires, ${euros(c.onlineCents + c.onSiteCents)} encaissés.`,
    body: `${p(`Le mois de ${b(r.club)}, comparé au mois précédent.`)}
${board(`${c.teams} paires`, `${c.tournaments} tournois, remplissage moyen ${pct(c.fill)}`)}
${rows([
  ['Tournois', `${c.tournaments}${delta(c.tournaments, prev.tournaments)}`],
  ['Paires inscrites', `${c.teams}${delta(c.teams, prev.teams)}`],
  ['Remplissage moyen', `${pct(c.fill)}${prev.fill ? ` (${pct(prev.fill)} avant)` : ''}`],
  ['Encaissé en ligne', `${euros(c.onlineCents)}${delta(c.onlineCents, prev.onlineCents)}`],
  ['Encaissé sur place', `${euros(c.onSiteCents)}${delta(c.onSiteCents, prev.onSiteCents)}`],
  [
    'Visiteurs des pages en direct',
    `${c.visitors.toLocaleString('fr-FR')}${delta(c.visitors, prev.visitors)}`,
  ],
])}
${r.categories.length ? `${h2('Remplissage par catégorie')}${rows(r.categories.map((x) => [x.label, `${x.teams} / ${x.capacity}`]))}` : ''}
${r.sponsors.length ? `${h2('Sponsors')}${rows(r.sponsors.map((s) => [s.name, `${s.views.toLocaleString('fr-FR')} vues, ${Math.round(s.tvSeconds / 60)} min TV, ${s.clicks} clics`]))}` : ''}
${url ? button(url, 'Ouvrir l’espace club') : ''}
${url ? note('Le bilan s’imprime en PDF depuis l’espace club.') : ''}`,
    footer: url
      ? `Tu reçois ce bilan le 1er de chaque mois parce que tu es administrateur de ${esc(r.club)}. Désactivable dans les réglages du club.`
      : undefined,
  })
}

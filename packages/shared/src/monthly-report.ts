import type { MonthlyReport } from './schemas/clubs'

const euros = (c: number) => `${(c / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const delta = (a: number, b: number) =>
  b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)} %` : ''

/** Bilan du mois en HTML (e-mail et impression PDF depuis l'app). */
export function monthlyReportHtml(r: MonthlyReport, url: string) {
  const c = r.current
  const p = r.previous
  const line = (label: string, a: string, d: string) =>
    `<tr><td>${label}</td><td style="text-align:right"><b>${a}</b></td><td style="text-align:right;color:#555">${d}</td></tr>`
  return `<div style="font:15px/1.5 system-ui,sans-serif;color:#111;max-width:640px">
<h1 style="font:400 30px/1.1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0">Bilan de ${esc(r.month)}</h1>
<p style="color:#555">${esc(r.club)} · comparé au mois précédent</p>
<table style="width:100%;border-collapse:collapse">
${line('Tournois', String(c.tournaments), delta(c.tournaments, p.tournaments))}
${line('Paires inscrites', String(c.teams), delta(c.teams, p.teams))}
${line('Remplissage moyen', `${Math.round(c.fill * 100)} %`, p.fill ? `${Math.round(p.fill * 100)} % avant` : '')}
${line('Encaissé en ligne', euros(c.onlineCents), delta(c.onlineCents, p.onlineCents))}
${line('Encaissé sur place', euros(c.onSiteCents), delta(c.onSiteCents, p.onSiteCents))}
${line('Visiteurs des pages en direct', String(c.visitors), delta(c.visitors, p.visitors))}
</table>
${r.categories.length ? `<h2 style="font-size:16px">Remplissage par catégorie</h2><table style="width:100%">${r.categories.map((x) => `<tr><td>${esc(x.label)}</td><td style="text-align:right">${x.teams} / ${x.capacity}</td></tr>`).join('')}</table>` : ''}
${r.sponsors.length ? `<h2 style="font-size:16px">Sponsors</h2><table style="width:100%">${r.sponsors.map((s) => `<tr><td>${esc(s.name)}</td><td style="text-align:right">${s.views} vues · ${Math.round(s.tvSeconds / 60)} min TV · ${s.clicks} clics</td></tr>`).join('')}</table>` : ''}
<p><a href="${url}">Voir et imprimer le bilan dans l'espace club →</a></p>
<p style="color:#555;font-size:13px">Désactivable dans les réglages du club.</p></div>`
}

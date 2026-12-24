/**
 * Gabarit des e-mails transactionnels : encre sur papier, comme l'app. Un seul élément fort par e-mail,
 * le panneau d'affichage (l'heure de convocation, le code, le montant) en Anton sur aplat d'encre ;
 * tout le reste en IBM Plex Mono, aligné à gauche dans une colonne de 560 px.
 * Mise en page en tableaux et styles en ligne : Gmail retire les <style> de l'en-tête, Outlook ignore
 * flex et les marges. Les polices viennent de Google Fonts quand le client les charge (Apple Mail, iOS),
 * sinon Impact et la mono du système prennent le relais.
 */

const C = {
  piste: '#0068ad',
  encre: '#111111',
  papier: '#F2EFE8',
  blanc: '#FFFFFF',
  alerte: '#ae3200',
  grisFond: '#D9D6CF',
  grisTexte: '#555555',
} as const

const DISPLAY = "Anton,Impact,'Arial Narrow Bold',sans-serif"
const MONO = "'IBM Plex Mono',Menlo,Consolas,'Courier New',monospace"

export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  )

/** Espaces insécables du français avant ? ! : ; % et € (pas de « ? » seul en début de ligne). */
const nb = (html: string) => html.replace(/ ([?!:;%€])/g, '\u00a0$1')

/** Paragraphe de texte courant. Le contenu est du HTML déjà échappé (utiliser `b()` pour l'emphase). */
export const p = (html: string) =>
  `<p class="pj-ink" style="margin:0 0 16px;font:400 15px/1.6 ${MONO};color:${C.encre}">${nb(html)}</p>`

/** Mise en avant d'une donnée dans un paragraphe (nom de tournoi, rôle, paire). */
export const b = (s: string) => `<b style="font-weight:600">${esc(s)}</b>`

/** Mention discrète sous l'action : validité d'un lien, vendeur, conseil de sécurité. */
export const note = (html: string) =>
  `<p class="pj-muted" style="margin:0 0 16px;font:400 12px/1.6 ${MONO};color:${C.grisTexte}">${nb(html)}</p>`

/**
 * Panneau d'affichage : la donnée que l'on vient chercher dans l'e-mail, lisible d'un coup d'œil.
 * `big` en Anton (heure, code, montant), `small` en mono dessous. `tone` alerte pour un litige ou un délai.
 */
export function board(
  big: string,
  small?: string,
  opts: { tone?: 'encre' | 'alerte'; spaced?: boolean } = {},
) {
  const bg = opts.tone === 'alerte' ? C.alerte : C.encre
  const track = opts.spaced ? 'letter-spacing:12px;' : 'letter-spacing:1px;'
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
<tr><td class="${opts.tone === 'alerte' ? 'pj-board-alerte' : 'pj-board'}" bgcolor="${bg}" style="background:${bg};padding:20px 24px 18px">
<div class="pj-board-big" style="font:400 56px/1 ${DISPLAY};${track}color:${C.papier}">${esc(big)}</div>
${small ? `<div class="pj-board-small" style="margin-top:10px;font:500 14px/1.5 ${MONO};color:${C.papier}">${nb(esc(small))}</div>` : ''}
</td></tr></table>`
}

/** Bouton d'action : aplat bleu piste, libellé en Anton. Tableau pour qu'Outlook garde la zone cliquable. */
export const button = (url: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px">
<tr><td class="pj-button" bgcolor="${C.piste}" style="background:${C.piste}">
<a href="${esc(url)}" style="display:inline-block;padding:16px 28px;font:400 20px/1 ${DISPLAY};letter-spacing:.5px;color:${C.blanc};text-decoration:none;text-transform:uppercase">${esc(label)}</a>
</td></tr></table>`

/** Lien texte, pour une action secondaire ou un e-mail interne au club. */
export const link = (url: string, label: string) =>
  `<a href="${esc(url)}" class="pj-link" style="color:${C.piste};font-weight:600;text-decoration:underline">${esc(label)}</a>`

/** Lignes libellé / valeur séparées par un filet de 1,5 px (reçu, bilan). `total` sur la dernière ligne. */
export function rows(lines: [label: string, value: string][], opts: { total?: boolean } = {}) {
  const tr = lines
    .map(([label, value], i) => {
      const last = opts.total && i === lines.length - 1
      const rule = last ? `border-top:4px solid ${C.encre}` : `border-top:1.5px solid ${C.encre}`
      const weight = last ? 600 : 400
      return `<tr>
<td class="pj-ink pj-rule" style="${rule};padding:10px 12px 10px 0;font:${weight} 14px/1.4 ${MONO};color:${C.encre}">${esc(label)}</td>
<td class="pj-ink pj-rule" align="right" style="${rule};padding:10px 0;font:${weight} 14px/1.4 ${MONO};color:${C.encre};white-space:nowrap">${esc(value)}</td>
</tr>`
    })
    .join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border-bottom:1.5px solid ${C.encre}" class="pj-rule">${tr}</table>`
}

/** Liste à puces carrées (motifs d'une inscription à valider). */
export const list = (items: string[]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">${items
    .map(
      (x) =>
        `<tr><td valign="top" style="padding:7px 12px 0 0"><div class="pj-square" style="width:6px;height:6px;background:${C.encre}"></div></td><td class="pj-ink" style="padding:0 0 6px;font:400 15px/1.6 ${MONO};color:${C.encre}">${esc(x)}</td></tr>`,
    )
    .join('')}</table>`

/** Message d'une personne (adjoint, juge-arbitre), cité tel quel avec son auteur. */
export const quote = (text: string, author: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">
<tr><td class="pj-quote" style="border-left:4px solid ${C.encre};padding:4px 0 4px 16px">
<div class="pj-ink" style="font:400 15px/1.6 ${MONO};color:${C.encre};white-space:pre-line">${esc(text)}</div>
<div class="pj-muted" style="margin-top:6px;font:400 12px/1.5 ${MONO};color:${C.grisTexte}">${esc(author)}</div>
</td></tr></table>`

/** Petit titre de section (bilan mensuel). */
export const h2 = (s: string) =>
  `<h2 class="pj-ink" style="margin:28px 0 8px;font:400 22px/1.1 ${DISPLAY};color:${C.encre};text-transform:uppercase">${esc(s)}</h2>`

const DARK = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){
  .pj-bg{background:#111111!important}
  .pj-ink,.pj-title,.pj-brand{color:#F2EFE8!important}
  .pj-muted{color:#B5B1A8!important}
  .pj-rule{border-color:#F2EFE8!important}
  .pj-head{border-bottom-color:#F2EFE8!important}
  .pj-foot{border-top-color:#2E2E2E!important}
  .pj-quote{border-left-color:#F2EFE8!important}
  .pj-square{background:#F2EFE8!important}
  .pj-board{background:#F2EFE8!important}
  .pj-board .pj-board-big,.pj-board .pj-board-small{color:#111111!important}
  .pj-board-alerte{background:#f88f4f!important}
  .pj-board-alerte .pj-board-big,.pj-board-alerte .pj-board-small{color:#111111!important}
  .pj-button{background:#5eaceb!important}
  .pj-button a{color:#111111!important}
  .pj-link{color:#5eaceb!important}
}
@media (max-width:600px){
  .pj-pad{padding:24px 20px 32px!important}
  .pj-title{font-size:30px!important}
  .pj-board-big{font-size:44px!important}
}`

/**
 * Page complète d'un e-mail. `title` en Anton sous le filet, `context` à droite de la marque (club ou
 * tournoi concerné), `preheader` affiché dans la liste des messages, `footer` dit pourquoi on reçoit l'e-mail.
 */
export function mailPage(m: {
  title: string
  body: string
  preheader?: string
  context?: string
  footer?: string
  /** Langue du contenu, pour les lecteurs d'écran et la traduction automatique des messageries. */
  lang?: string
}) {
  const pre = m.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(m.preheader)}${'&#8199;&#65279;&#847; '.repeat(40)}</div>`
    : ''
  return `<!DOCTYPE html>
<html lang="${m.lang ?? 'fr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(m.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<style>${DARK}</style></head>
<body class="pj-bg" style="margin:0;padding:0;background:${C.papier};-webkit-text-size-adjust:100%">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="pj-bg" bgcolor="${C.papier}" style="background:${C.papier}">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td class="pj-pad" align="left" style="padding:40px 24px 48px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="pj-head" style="border-bottom:4px solid ${C.encre}">
<tr><td class="pj-brand" style="padding:0 0 10px;font:400 22px/1 ${DISPLAY};color:${C.encre};text-transform:uppercase;letter-spacing:.5px">Padel JA</td>
${m.context ? `<td class="pj-muted" align="right" style="padding:0 0 10px;font:500 12px/1.3 ${MONO};color:${C.grisTexte}">${esc(m.context)}</td>` : ''}</tr>
</table>
<h1 class="pj-title" style="margin:28px 0 20px;font:400 36px/1.05 ${DISPLAY};color:${C.encre};text-transform:uppercase">${esc(m.title)}</h1>
${m.body}
${
  m.footer
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px"><tr><td class="pj-foot pj-muted" style="border-top:1.5px solid ${C.grisFond};padding-top:14px;font:400 12px/1.6 ${MONO};color:${C.grisTexte}">${nb(m.footer)}</td></tr></table>`
    : ''
}
</td></tr></table>
</td></tr></table>
</body></html>`
}

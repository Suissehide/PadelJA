// Fiche de relecture des tableaux pour le JAP pilote : node scripts/draw-review.mjs > ../../docs/tableaux-fft.md
import {
  drawSize,
  drawTemplate,
  generateDraw,
  minMatchesPerTeam,
  playDraw,
  qualifyingFormats,
} from '../dist/index.js'

const lines = [
  '# Tableaux générés : fiche de relecture',
  '',
  'Généré par `packages/fft-rules/scripts/draw-review.mjs`. Pour chaque nombre de paires : taille du tableau,',
  'exempts (face aux meilleures paires), matchs joués et minimum de matchs par paire (favori gagnant).',
  'En TMC, le guide FFT impose 3 matchs minimum (formats A à D) : les lignes marquées ⚠ ne le garantissent pas,',
  'il faut alors des poules (PJA-23) ou le gabarit FFT officiel correspondant.',
  '',
  '| Paires | Tableau | Exempts | TDL/TEE : matchs | TMC : matchs | TMC : min. par paire |',
  '|---|---|---|---|---|---|',
]
for (let n = 4; n <= 48; n++) {
  const ids = Array.from({ length: n }, (_, i) => i + 1)
  const size = drawSize(n)
  const count = (format) => {
    const { template, placement } = generateDraw(format, ids.map(String), 'relecture')
    return playDraw(template, placement, (a, b) => (Number(a) < Number(b) ? a : b)).played.length
  }
  const min = minMatchesPerTeam(drawTemplate('TMC', size), n)
  lines.push(
    `| ${n} | ${size} | ${size - n} | ${count('TDL')} | ${count('TMC')} | ${min}${min < 3 ? ' ⚠' : ''} |`,
  )
}
lines.push(
  '',
  '## Qualifications + tableau final (12 à 47 paires)',
  '',
  'Combinaisons qui donnent 3 matchs à chaque paire (vérifié sur des déroulés simulés). Notation :',
  'final F places dont Q qualifiés entrants, sections de qualification de S places.',
  '',
  '| Paires | Combinaisons (F / Q / S) |',
  '|---|---|',
)
for (let n = 12; n <= 47; n++) {
  const f = qualifyingFormats(n)
  lines.push(
    `| ${n} | ${f.length ? f.map((x) => `${x.finalSize} / ${x.qualifiers} / ${x.sectionSize}`).join(' · ') : 'aucune : poules ou TMC'} |`,
  )
}
console.log(lines.join('\n'))

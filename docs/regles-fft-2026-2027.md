# Règles FFT 2026-2027 : fiche de relecture pour le JAP pilote

Ce que Padel JA applique, codé dans `packages/fft-rules` (version `2026-2027`).
Source : *Guide de la compétition padel FFT, chapitre I « Règles générales », année sportive 2027, MAJ juillet 2026*.
Coche chaque ligne juste, corrige celles qui ne le sont pas.

## Catégories de tournoi

P25, P50, P100, P250, P500, P1000, P2000, P3000. Il n'y a pas de P1500 en 2027.

| Niveau JAP | Peut diriger |
|---|---|
| JAP1 | P25 à P100 |
| JAP2 | P25 à P2000 |
| JAP3 | Toutes les catégories |

## Catégories d'âge

L'âge est l'année sportive moins l'année de naissance. L'année sportive 2027 va du 1er septembre 2026 au 31 août 2027.

| Catégorie | Âge | Nés en (saison 2027) |
|---|---|---|
| U10 | 9-10 ans | 2017-2018 |
| U12 | 11-12 ans | 2015-2016 |
| U14 | 13-14 ans | 2013-2014 |
| U16 | 15-16 ans | 2011-2012 |
| U18 | 17-18 ans | 2009-2010 |
| Seniors | 19-44 ans | 1983-2008 |
| +45 | 45-54 ans | 1973-1982 |
| +55 | 55 ans et plus | 1972 et avant |

- La compétition est interdite à 8 ans et moins.
- Un U10 ne joue qu'en U10, U12 ou U14.
- Un +55 peut jouer en +45 ou en seniors ; un +45 peut jouer en seniors.
- Les jeunes plus âgés peuvent jouer dans une catégorie supérieure. Les autres sur-classements et le certificat médical (tableau page 6 du guide) restent à valider par le JAP.
- Genres : Messieurs, Dames, Mixte (une femme et un homme). Les dames en épreuve messieurs dépendent du cahier des charges.

## Formats de match

Les jeunes jouent uniquement avec point décisif : A2, B2, C2, D2, ou le format E.

| Format | Composition | Durée par défaut (planning) | Repos minimum après |
|---|---|---|---|
| A1 | 3 sets à 6 jeux, jeu décisif à 6-6 | 2 h | 1 h 30 |
| A2 | Comme A1, avec point décisif | 1 h 45 | 1 h 30 |
| B1 | 2 sets à 6 jeux, jeu décisif à 6-6, super jeu décisif à 10 au 3e set | 1 h 30 | 1 h |
| B2 | Comme B1, avec point décisif | 1 h 15 | 1 h |
| C1 | 2 sets à 4 jeux, jeu décisif à 4-4, super jeu décisif à 10 au 3e set | 1 h | 30 min |
| C2 | Comme C1, avec point décisif | 50 min | 30 min |
| D1 | 1 set à 9 jeux, jeu décisif à 8-8 | 50 min | 30 min |
| D2 | Comme D1, avec point décisif | 45 min | 30 min |
| E | 1 super jeu décisif à 10 points | 15 min | 15 min après 3 matchs E consécutifs |
| F | 1 set à 4 jeux, jeu décisif à 3-3, point décisif | 25 min | 15 min |

La FFT ne fixe pas de durée de match. Les durées ci-dessus sont des valeurs de départ, réglables par épreuve. **À valider en priorité.**

## Repos et horaires

- Le repos peut être réduit si le JAP est d'accord, avec l'accord écrit des 4 joueurs.
- Aucun match ne commence avant 7 h ni après minuit.
- Au moins 12 h de repos entre deux journées.

## Nombre de matchs par jour et par joueur

| Matchs dans la journée | Règle |
|---|---|
| 2 | Formats au choix |
| 3 | Pas de E ni de F ; 2 matchs maximum en A1 ou A2 |
| 4 | Pas de E ni de F ; au moins 1 match en C ou D ; 2 matchs maximum en A |
| 5 | Pas de A, de E ni de F ; au moins 3 matchs en C ou D ; 2 matchs maximum en B |
| 6 | Uniquement C1, C2, D1 ou D2 |
| 7 ou plus | E ou F conseillés ; 2 matchs maximum en C ou D |

Lecture appliquée par l'app pour 7 matchs ou plus : seuls E, F et au plus 2 matchs C/D sont acceptés. **À confirmer**, car le guide dit « conseillés ».

## Nombre de matchs et de paires

- Proposer au moins 3 matchs par paire (formats A à D), ou 5 en formats E et F.
- Proposer tous les matchs de classement de la phase finale.
- En dessous de 4 paires, l'épreuve se joue mais n'est pas homologuée.

## Format minimum par tour et balles neuves (PJA-137)

Source : chapitre III « Cahiers des charges des tournois », MAJ juillet 2026, pages 12 et 15 (seniors), 1-2 (jeunes), 20 (+45, +55).
Codé dans `specs` du référentiel (`season-2026-2027.ts`) : une nouvelle saison porte les siens.

| Catégorie | Premiers tours, poules, qualifications | Derniers tours | Classement | 3 balles neuves |
|---|---|---|---|---|
| P25 | tous formats | tous formats | tous formats | par piste |
| P50 | D2 | D2 | D2 | par piste |
| P100 | D2 | D2 | D2 | par piste, puis par match dès les demies (3e place comprise) |
| P250 | D2 | finale : B2 | D2 | par piste, puis par match dès les demies (3e place comprise) |
| P500 | D2 | demies et finale : B2 | D2 | par match (classement : jusqu'aux perdants des quarts) |
| P1000 | B2 | dès les 8es : A2 | D2 | par match |
| P2000, P3000 | B1 | dès les 8es : A1 | B1 | par match, et changement au 3e set en A1 (à compter à la main) |

- « D2 » veut dire « tout sauf E et F ». Un format plus long que le minimum est toujours gardé.
- Le guide interdit aussi A et B en P25 : l'app ne le contrôle pas.
- Jeunes : mêmes minima ; 3 balles par piste seulement, jamais par match.
- **À confirmer** : les poules suivent la règle des premiers tours (le guide ne parle que du tableau et des qualifications).

## Barème de points (PJA-16)

Source : chapitre II « Classements, barèmes et assimilations », MAJ juillet 2026, pages 24 à 29.
Les tableaux sont recopiés tels quels dans `packages/fft-rules/src/points-2026-2027.ts`.

- **P25 à P250** : le vainqueur prend toujours la valeur de la catégorie. Les rangs suivants dépendent du nombre de paires ayant participé (tranches 4-8, 9-12, 13-16, 17-20, 21-24, 25-28, 29 et plus). À partir de 29 paires, le rang 32 vaut pour tous les rangs suivants.
- **P500 à P3000** : barème unique. Les P500 et P1000 ont un barème dames distinct.
- **Ex aequo** : les paires non départagées prennent le rang le moins favorable. Exemple : 4 poules de 4, les quatre 3es sont classés 12es.
- **Moins de 4 paires** : l'épreuve n'est pas homologuée et ne rapporte aucun point.
- **À confirmer** : les mixtes en P500 et P1000 suivent pour l'instant le barème messieurs.

## Poules, absences et abandons (guide 2027, p. 43 et 52 à 56)

- **Points de poule** : victoire 2, défaite 1, disqualification −1, W.O. −2.
- **Égalité** : différence de sets, puis de jeux, puis résultats entre les paires concernées, puis tirage au sort. La confrontation directe passe donc après les sets et les jeux.
- **Score forfaitaire** selon le format : 6-0 6-0 (A, B), 4-0 4-0 (C), 9-0 (D), 4-0 (F), 1-0 (E). Le guide dit « en fonction du format de jeu » sans donner les chiffres : **à confirmer**.
- **W.O. non justifié en poule** : dernière de la poule, score forfaitaire sur toutes ses parties, même jouées, aucun point et absente du fichier de résultats.
- **W.O. justifié en poule** : seules les parties non disputées sont perdues, la paire garde son rang et ses points.
- **W.O. non justifié en tableau** : plus de match ensuite, dernier rang du tour précédent (rang 16 pour une absence en quart). Le JAP peut réintégrer la paire en annulant son W.O. suivant.
- **W.O. non justifié en match de classement** : dernier rang du tour avec 3 matchs joués, sinon dernier rang du tableau. Pas de sanction à partir du P1000.
- **W.O. justifié en tableau** : la paire continue et prend les points de son rang final.
- **Match non disputé** (météo) : les deux paires prennent le rang le moins favorable qu'elles pouvaient atteindre.
- **À confirmer** (le guide n'en parle pas) : après un abandon, le vainqueur reçoit les jeux qui manquaient (3-2 devient 6-2 6-0) ; une disqualification compte comme un score forfaitaire ; un super jeu décisif compte comme un set de 1 jeu à 0.

## Sortie de poules

- Les 2 premiers de chaque poule entrent dans le tableau final, une fois tous les matchs de poule terminés.
- Le 1er de la poule A est en bas, celui de la poule B en haut, les autres sont tirés au sort par chapeau. Les exempts vont aux mieux classées, et deux paires d'une même poule sont dans des moitiés opposées.
- **À confirmer** : deux qualifiés par poule, et les 1ers rangés par ordre de poule. Le guide ne détaille pas ce placement.

## Hors de cette fiche

- Les gabarits de tableaux (TMC, poules, têtes de série).

(() => {
const R = (t, p, ev, a, b, s, status, statusLabel) => ({ t, p, ev, a, b, s, status, statusLabel, live: status === 'direct' });
const board = [
  R('09:00','P1','P100 M · Poule A','Dupont / Martin','Leroy / Garcia','3-6 4-6','termine','TERMINÉ'),
  R('10:20','P2','P100 M · Poule C','Roux / Lambert','Faure / Girard','6-4 3-6 5-4','direct','● EN JEU'),
  R('11:00','P1','P25 D · Poule A','Marchand / Rey','Colin / Vidal','4-3','direct','● EN JEU'),
  R('11:00','P4','P100 M · Poule A','Leroy / Garcia','Mercier / Noël','2-6 6-4 3-1','direct','● EN JEU'),
  R('11:40','P3','P100 M · Poule D','Guerin / Boyer','Simon / Laurent','','appele','APPELÉ'),
  R('11:55','P4','P25 D · Poule B','Masson / Roche','Hubert / Lemoine','','retard','+12 MIN'),
  R('12:10','P1','P100 M · Poule B','Picard / Roger','Bonnet / Fabre','','attente',"À L'HEURE"),
  R('12:40','P3','P25 D · Poule C','Arnaud / Joly','Brun / Gauthier','','attente',"À L'HEURE"),
  R('13:00','P1','P100 M · Quart','Dupont / Martin','Picard / Roger','','attente',"À L'HEURE")
];
const T = (n, k = true) => ({ n, k, u: !k });
const M = (where, a, b, sa = '', sb = '') => ({ where, a: a.n, ak: a.k, au: a.u, b: b.n, bk: b.k, bu: b.u, sa, sb });
window.PADEL = {
  board,
  upcoming: board.filter(r => !r.live && r.status !== 'termine'),
  courts: [
    { n:'1', ev:'P25 D · Poule A', a:'Marchand / Rey', b:'Colin / Vidal', sa:'4', sb:'3', live:true, free:false },
    { n:'2', ev:'P100 M · Poule C · set 3', a:'Roux / Lambert', b:'Faure / Girard', sa:'6 3 5', sb:'4 6 4', live:true, free:false },
    { n:'3', ev:'Appelés 11:42 · pas encore sur la piste', a:'Guerin / Boyer', b:'Simon / Laurent', sa:'', sb:'', live:false, free:true },
    { n:'4', ev:'P100 M · Poule A · set 3', a:'Leroy / Garcia', b:'Mercier / Noël', sa:'2 6 3', sb:'6 4 1', live:true, free:false }
  ],
  todo: [
    { k:'PISTE 3 · DEPUIS 4 MIN', t:'Paires absentes de la piste', d:'Guerin / Boyer et Simon / Laurent appelés à 11:42', cta:'RAPPELER', urgent:true, calm:false },
    { k:'SCORE À VALIDER', t:'Bonnet / Fabre – André / Morel', d:'4-6 6-3 10-7 saisi par l\'arbitre', cta:'VALIDER', urgent:false, calm:true },
    { k:'RETARD +12 MIN', t:'8 paires à prévenir', d:'Matchs de 11:55 à 13:00 décalés', cta:'PRÉVENIR', urgent:true, calm:false },
    { k:'FORFAIT SIGNALÉ', t:'Caron / Dumas · Poule A', d:'Dernier match de poule, sans incidence sur la qualification', cta:'CONFIRMER', urgent:false, calm:true }
  ],
  standings: [
    { rk:'1', p:'Leroy / Garcia', v:'2', d:'0', sets:'4-0', jeux:'24-11', q:true },
    { rk:'2', p:'Dupont / Martin', v:'2', d:'1', sets:'4-2', jeux:'33-24', q:true },
    { rk:'3', p:'Mercier / Noël', v:'1', d:'1', sets:'2-2', jeux:'21-17', q:false },
    { rk:'4', p:'Caron / Dumas', v:'0', d:'3', sets:'0-6', jeux:'15-36', q:false }
  ],
  pmatches: [
    { a:'Leroy / Garcia', b:'Mercier / Noël', s:'2-6 6-4 3-1', st:'PISTE 4 · EN JEU', live:true, done:false },
    { a:'Dupont / Martin', b:'Mercier / Noël', s:'6-4 7-5', st:'10:20 · PISTE 1', live:false, done:true },
    { a:'Leroy / Garcia', b:'Caron / Dumas', s:'6-3 6-2', st:'10:20 · PISTE 4', live:false, done:true },
    { a:'Dupont / Martin', b:'Caron / Dumas', s:'6-1 6-4', st:'09:40 · PISTE 1', live:false, done:true },
    { a:'Mercier / Noël', b:'Caron / Dumas', s:'6-2 6-3', st:'09:00 · PISTE 4', live:false, done:true },
    { a:'Dupont / Martin', b:'Leroy / Garcia', s:'3-6 4-6', st:'09:00 · PISTE 1', live:false, done:true }
  ],
  bracket: [
    { title:'QUARTS', matches:[
      M('13:00 · PISTE 1', T('Dupont / Martin'), T('Picard / Roger')),
      M('13:00 · PISTE 2', T('Leroy / Garcia'), T('2e Poule C', false)),
      M('13:00 · PISTE 3', T('1er Poule C', false), T('2e Poule D', false)),
      M('13:00 · PISTE 4', T('1er Poule D', false), T('2e Poule B', false)) ] },
    { title:'DEMIES', matches:[
      M('14:20 · PISTE 1', T('Vainq. Q1', false), T('Vainq. Q2', false)),
      M('14:20 · PISTE 2', T('Vainq. Q3', false), T('Vainq. Q4', false)) ] },
    { title:'FINALE', matches:[ M('16:00 · CENTRALE', T('Vainq. D1', false), T('Vainq. D2', false)) ] }
  ],
  paires: [
    { n:'01', p:'Leroy / Garcia', pts:'1 840', lic:'4512 087 · 4520 113', pres:true, abs:false, paye:'PAYÉ' },
    { n:'02', p:'Dupont / Martin', pts:'1 655', lic:'3398 412 · 3401 007', pres:true, abs:false, paye:'PAYÉ' },
    { n:'03', p:'Roux / Lambert', pts:'1 610', lic:'5120 334 · 5099 871', pres:true, abs:false, paye:'PAYÉ' },
    { n:'04', p:'Picard / Roger', pts:'1 480', lic:'2287 650 · 2290 118', pres:true, abs:false, paye:'PAYÉ' },
    { n:'05', p:'Faure / Girard', pts:'1 395', lic:'6011 245 · 6011 246', pres:true, abs:false, paye:'SUR PLACE' },
    { n:'06', p:'Mercier / Noël', pts:'1 320', lic:'4471 903 · 4478 220', pres:true, abs:false, paye:'PAYÉ' },
    { n:'07', p:'Bonnet / Fabre', pts:'1 210', lic:'3810 554 · 3822 019', pres:true, abs:false, paye:'PAYÉ' },
    { n:'08', p:'Guerin / Boyer', pts:'1 175', lic:'5530 761 · 5534 902', pres:false, abs:true, paye:'PAYÉ' },
    { n:'09', p:'Simon / Laurent', pts:'1 090', lic:'2954 338 · 2961 470', pres:false, abs:true, paye:'SUR PLACE' },
    { n:'10', p:'André / Morel', pts:'980', lic:'6620 015 · 6624 381', pres:true, abs:false, paye:'PAYÉ' }
  ],
  convoc: [
    { p:'Dupont / Martin', h:'12:45', piste:'P1', st:'LUE', lue:true, env:false, todo:false },
    { p:'Picard / Roger', h:'12:45', piste:'P1', st:'LUE', lue:true, env:false, todo:false },
    { p:'Leroy / Garcia', h:'12:45', piste:'P2', st:'ENVOYÉE', lue:false, env:true, todo:false },
    { p:'Roux / Lambert', h:'12:45', piste:'P2', st:'À ENVOYER', lue:false, env:false, todo:true },
    { p:'Faure / Girard', h:'12:45', piste:'P3', st:'À ENVOYER', lue:false, env:false, todo:true },
    { p:'Guerin / Boyer', h:'12:45', piste:'P3', st:'ENVOYÉE', lue:false, env:true, todo:false },
    { p:'Bonnet / Fabre', h:'12:45', piste:'P4', st:'LUE', lue:true, env:false, todo:false },
    { p:'Simon / Laurent', h:'12:45', piste:'P4', st:'À ENVOYER', lue:false, env:false, todo:true }
  ],
  moja: [
    { t:'Licences vérifiées', d:'32 joueurs, toutes valides pour la saison 2026-2027', ok:true, ko:false },
    { t:'Scores saisis', d:'18 matchs sur 42, 24 restants', ok:false, ko:true },
    { t:'Forfaits justifiés', d:'1 forfait à confirmer : Caron / Dumas', ok:false, ko:true },
    { t:'Classement final par épreuve', d:'Disponible après la finale', ok:false, ko:true },
    { t:'Juge-arbitre et homologation', d:'JA n° 0482 731 · tournoi P100-2026-1187', ok:true, ko:false }
  ],
  parcours: [
    { r:'POULE A · 09:00', adv:'Leroy / Garcia', s:'3-6 4-6', win:false, lose:true },
    { r:'POULE A · 09:40', adv:'Caron / Dumas', s:'6-1 6-4', win:true, lose:false },
    { r:'POULE A · 10:20', adv:'Mercier / Noël', s:'6-4 7-5', win:true, lose:false }
  ]
};
})();

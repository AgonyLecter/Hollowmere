'use strict';
// 28. Le erbe spontanee: d'inverno nascono davvero (agrifoglio, radice d'inverno, vischio…), quelle di un'altra
// stagione appassiscono e non occupano i posti delle nuove, e ognuna ha la sua stellina che luccica.
// In primavera ogni specie si trova (3 per specie, non 12 in tutto); con la falce cadono i semi, che si piantano.
const { openGame, newGame, skipScenes } = require('./helpers');
module.exports = async function (t, { browser }) {
  const { page, errors } = await openGame(browser);
  await newGame(page, 'Ada', 'f');
  await page.evaluate(() => {
    freeStart(3);
  });
  await skipScenes(page, { until: () => !!(G.st.free && !G.cut && !UI.busy()) });
  const r = await page.evaluate(() => {
    const st = G.st,
      W = st.free;
    while (seasonOf(st) !== 1) st.day++;
    // l'autunno ha lasciato a terra tanti funghi mai raccolti
    for (let i = 0; i < 12; i++) W.debris[fkey(10 + i, 36)] = 'w_funghi';
    const tipi = {};
    for (let d = 0; d < 20; d++) {
      st.day++;
      wildMorning(st);
      for (const [k, v] of Object.entries(W.debris))
        if (v.startsWith('w_')) {
          tipi[v.slice(2)] = (tipi[v.slice(2)] || 0) + 1;
          if (d % 2) delete W.debris[k]; // un giorno sì e uno no il giocatore passa e raccoglie
        }
    }
    return {
      funghi: Object.values(W.debris).filter(v => v === 'w_funghi').length,
      tipi
    };
  });
  t.eq('i funghi dell’autunno, d’inverno, appassiscono', r.funghi, 0);
  t.true('d’inverno nasce l’agrifoglio', (r.tipi.agrifoglio || 0) >= 5);
  t.true('d’inverno nasce la radice d’inverno', (r.tipi.radice || 0) >= 5);
  t.true('d’inverno nasce il vischio', (r.tipi.vischio || 0) >= 5);
  const aiuto = await page.evaluate(() => {
    const st = G.st,
      R = {};
    R.dove = doveTesto('agrifoglio');
    R.html = doveMat('oro', 5);
    AIUTO_DOVE.on = false;
    R.spento = doveMat('oro', 5);
    AIUTO_DOVE.on = true;
    const a0 =
      countItem('agrifoglio') +
      (st.mailbox || []).filter(m => m.item === 'agrifoglio').reduce((x, m) => x + m.n, 0);
    delete st.flags.scuseSelvatici;
    Ext.run('partitaCaricata', st);
    Ext.run('partitaCaricata', st);
    R.dono =
      countItem('agrifoglio') +
      (st.mailbox || []).filter(m => m.item === 'agrifoglio').reduce((x, m) => x + m.n, 0) -
      a0;
    return R;
  });
  t.true('l’aiuto dice dove si trova l’agrifoglio (d’inverno)', /inverno/.test(aiuto.dove));
  t.true('e dove si trova l’oro che manca', /miniera/.test(aiuto.html) && /Brom/.test(aiuto.html));
  t.eq('spento nelle Opzioni, l’aiuto tace', aiuto.spento, '');
  t.eq('il dono di scuse arriva una volta sola: 20 agrifogli', aiuto.dono, 20);
  const pv = await page.evaluate(() => {
    const st = G.st,
      W = st.free,
      R = {};
    while (seasonOf(st) !== 2) st.day++;
    for (const k in W.debris) if (W.debris[k].startsWith('w_')) delete W.debris[k];
    wildMorning(st);
    const qui = Object.values(W.debris).filter(v => v.startsWith('w_'));
    R.tutte = WILD[2].every(id => qui.includes('w_' + id));
    R.tarassaco = qui.filter(v => v === 'w_tarassaco').length;
    R.spugnole = qui.filter(v => v === 'w_spugnole').length;
    // la falce sul tarassaco: a volte cadono i semi; a mano no
    goMap('main', 9, 31, 0, true);
    if (G.tour) tourEnd();
    st.energy = 1e9;
    const semi = () =>
      countItem('s_tarassaco') +
      (st.mailbox || []).filter(m => m.item === 's_tarassaco').reduce((x, m) => x + m.n, 0);
    const prova = (attrezzo, volte) => {
      if (attrezzo && !countItem(attrezzo)) addItem(attrezzo, 1);
      const s0 = semi();
      for (let i = 0; i < volte; i++) {
        W.debris['10,30'] = 'w_tarassaco';
        rebuildMaps();
        G.map = G.maps.main;
        st.sel = attrezzo ? st.inv.findIndex(s => s && s.id === attrezzo) : st.inv.findIndex(s => !s);
        freeAct(10, 30);
      }
      return semi() - s0;
    };
    R.mano = prova(null, 30);
    R.falce = prova('falce', 40);
    W.debris['10,30'] = 'w_tarassaco';
    rebuildMaps();
    G.map = G.maps.main;
    R.mira = freeAimOk({ id: 'falce' }, 10, 30);
    R.negozio = shopItems().some(id => ITEMS[id].selv);
    R.seme = ITEMS.s_tarassaco && ITEMS.s_tarassaco.crop === 'tarassaco' && cropInSeason('tarassaco', 2);
    R.figure = !!(CROPIMG.tarassaco && CROPIMG.tarassaco[3] && ICON.s_tarassaco);
    R.alberi = !ITEMS.s_castagne && !ITEMS.s_tartufo;
    return R;
  });
  t.true('in primavera nascono tutte le specie della stagione', pv.tutte);
  t.true('il tarassaco si trova (almeno 3)', pv.tarassaco >= 3);
  t.true('le spugnole si trovano (almeno 3)', pv.spugnole >= 3);
  t.eq('raccolto a mano, il tarassaco non dà semi', pv.mano, 0);
  t.true('con la falce, a volte, i semi di tarassaco', pv.falce > 0);
  t.true('la falce mira anche le erbe spontanee', pv.mira);
  t.true('i semi del tarassaco si piantano in primavera', pv.seme);
  t.true('la pianta e la bustina sono disegnate', pv.figure);
  t.true('niente semi per castagne e tartufo', pv.alberi);
  t.true('da Agatha i semi selvatici non si vendono', !pv.negozio);
  t.eq('selvatici: nessun errore', errors.join('\n'), '');
  await page.close();
};

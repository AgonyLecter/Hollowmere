'use strict';
// 25. Allevamento e casa: più specie nella stessa casa danno tutti i loro prodotti, «Prendi tutto», le pecore
// danno lana e latte, il colorante tinge la pecora e la sua lana; la lana colorata al telaio dà colori e lo
// scialle; finita la storia i mobili del nonno si spostano, il letto decide dove ci si sveglia e si rifà con la lana.
const { openGame, newGame, skipScenes } = require('./helpers');
module.exports = async function (t, { browser }) {
  const { page, errors } = await openGame(browser);
  await newGame(page, 'Ada', 'f');
  await page.evaluate(() => {
    freeStart(3);
  });
  await skipScenes(page, { until: () => !!(G.st.free && !G.cut && !UI.busy()) });
  await page.evaluate(() => {
    const S = guidesSeen(G.st);
    for (const g of GUIDES) S[g.id] = 1;
    window.__vuoi = [];
    window.__auto = setInterval(() => {
      if (!UI.dlgOpen) return;
      if (UI._typ) return UI.finishType();
      const B = [...document.querySelectorAll('#dchoices button')];
      if (B.length) (B.find(x => window.__vuoi.some(v => x.textContent.includes(v))) || B[0]).click();
      else UI.advance();
    }, 60);
  });

  // ---------- più specie, tutti i prodotti ----------
  const stalle = await page.evaluate(async () => {
    const st = G.st;
    st.time = 10 * 60;
    st.weather = 'sereno';
    st.free.built['20,30'] = { id: 'pollaio', lv: 1 };
    st.free.built['26,30'] = { id: 'ovile', lv: 1 };
    st.free.animals = [
      { kind: 'gallina', name: 'Pina', home: '20,30', love: 9, pet: true },
      { kind: 'anatra', name: 'Gigia', home: '20,30', love: 9, pet: true },
      { kind: 'pecora', name: 'Fiocco', home: '26,30', love: 9, pet: true },
      { kind: 'pecora', name: 'Lola', home: '26,30', love: 9, pet: true }
    ];
    rebuildMaps();
    G.map = G.maps.main;
    goMap('main', 27, 34, 3, true);
    spawnFarmAnimals();
    await sleep(200);
    // il colorante sulla pecora al pascolo
    giveItem('colorante_blu', 1);
    const e = G.fanimals.find(e => e.a.name === 'Fiocco');
    e.dentro = false;
    e.x = 27 * 16 + 8;
    e.y = 33 * 16 + 10;
    setPos(G.player, 27, 34, 3);
    const C = [];
    Ext.run('mira', C, G.player.x, G.player.y - 14, G.map);
    const sc = C.find(c => c.k === 'ext');
    const fum = sc && sc.fumetto().t;
    if (sc) sc.act();
    const tinto = !!Ext.intercetta('pelo', e.a, animalImg('pecora', false, 0), false);
    for (let i = 0; i < 10; i++) {
      for (const a of st.free.animals) a.pet = true;
      animalsMorning(st);
    }
    const P = { ...st.free.built['20,30'].dentro },
      O = { ...st.free.built['26,30'].dentro };
    barnMenu('20,30');
    await sleep(100);
    const pile = document.querySelectorAll('#mbox .stl-pila').length;
    document.querySelector('#mbox [data-tutto]').click();
    await sleep(100);
    const vuoto = !Object.keys(st.free.built['20,30'].dentro).length;
    UI.close();
    return {
      fum,
      colore: e.a.colore,
      tinto,
      P,
      O,
      pile,
      vuoto,
      uova: countItem('uovo'),
      anatra: countItem('uovo_anatra')
    };
  });
  t.true(
    'gallina e anatra nello stesso pollaio: uova e uova d’anatra',
    stalle.P.uovo > 0 && stalle.P.uovo_anatra > 0
  );
  t.true(
    'la schermata mostra una pila per ogni prodotto e «Prendi tutto» li prende tutti',
    stalle.pile === 2 && stalle.vuoto && stalle.uova > 0 && stalle.anatra > 0
  );
  t.true(
    'col colorante in mano, davanti a una pecora: «Tingi di blu»',
    stalle.fum === 'Tingi di blu' && stalle.colore === 'blu'
  );
  t.true('la pecora tinta si disegna del suo colore', stalle.tinto);
  t.true(
    'la pecora tinta dà lana blu, l’altra lana bianca, e tutte e due il latte',
    stalle.O.lana_blu > 0 && stalle.O.lana > 0 && stalle.O.latte_pecora > 0
  );

  // ---------- il telaio con la lana ----------
  const telaio = await page.evaluate(async () => {
    const st = G.st;
    giveItem('lana_blu', 2);
    giveItem('lana', 3);
    window.__vuoi = [];
    telaioMenu();
    await sleep(100);
    document.querySelector('#mbox [data-tl="l_blu"]').click();
    await sleep(100);
    document.querySelector('#mbox [data-tl="acc:scialle"]').click();
    await sleep(100);
    UI.close();
    const O = avOwn(st);
    st.avatar = Object.assign(avOf(st), { shawl: 'l_blu', calze: 'l_blu' });
    const L = avLook(st.g, avOf(st));
    return {
      col: !!O.col.l_blu,
      scialle: !!O.acc.scialle,
      shawl: L.shawl,
      calze: L.calze,
      resto: countItem('lana_blu')
    };
  });
  t.true('al telaio la lana blu diventa il colore «Lana blu»', telaio.col && telaio.resto === 0);
  t.true(
    'con la lana si lavora lo scialle, e si indossa del colore scelto (anche le calze)',
    telaio.scialle && telaio.shawl === '#3456b8' && telaio.calze === '#3456b8'
  );

  // ---------- la casa tutta tua ----------
  const casa = await page.evaluate(async () => {
    const st = G.st;
    goMap('house', 6, 7, 3, true);
    await sleep(200);
    const I = st.free.inside,
      mobili = Object.values(I).map(f => f.id);
    const nonno = [
      'letto_nonno',
      'camino_nonno',
      'ritratto_nonno',
      'cassa_nonno',
      'scaffale_nonno',
      'tavolo_nonno',
      'tappeto_nonno'
    ].every(id => mobili.includes(id));
    const fisso = G.map.objs.some(o => o.kind === 'bed');
    // il letto va accanto alla finestra in fondo
    delete I['1,3'];
    I['10,6'] = { id: 'letto_nonno' };
    houseRebuild();
    const sveglia = svegliaPos(st);
    giveItem('lana_blu', 2);
    window.__vuoi = ['Rifai il letto', 'Lana blu'];
    await lettoMenu(G.map.objs.find(o => o.fid === 'letto_nonno'));
    const col = st.free.lettoCol,
      img = FREEIMG.letto_nonno !== IMG.bed;
    // il camino cucina ancora e si porta dietro il fuoco
    const camino = G.map.objs.find(o => o.fid === 'camino_nonno');
    return {
      nonno,
      fisso,
      sveglia,
      col,
      img,
      fuoco: camino && camino.anim === 'fire' && G.map.lights.length > 0
    };
  });
  t.true(
    'finita la storia i mobili del nonno sono mobili come gli altri (e quelli fissi non ci sono più)',
    casa.nonno && !casa.fisso
  );
  t.true('spostato il letto, ci si sveglia accanto a lui', casa.sveglia[0] === 9 && casa.sveglia[1] === 6);
  t.true(
    'due matasse di lana blu rifanno il letto: la coperta cambia colore',
    casa.col === 'blu' && casa.img
  );
  t.true('il camino spostabile si porta dietro fuoco e luce', !!casa.fuoco);
  // a letto: le parole seguono la coperta rifatta (non più «coperte gialle»), e il letto grande è il letto grande
  const aLetto = await page.evaluate(async () => {
    const st = G.st,
      col = st.free.lettoCol,
      ora = st.time,
      say = UI.say,
      detti = [];
    UI.say = (id, t, mood, opts) => {
      detti.push(t);
      return Promise.resolve(Array.isArray(opts) ? opts.length - 1 : 0);
    };
    try {
      st.time = 19 * 60;
      const letto = { fid: 'letto_nonno' };
      await ACT.bed(lettoAct(letto));
      st.free.lettoCol = null;
      await ACT.bed(lettoAct(letto));
      await ACT.bed(lettoAct({ fid: 'letto' }));
    } finally {
      UI.say = say;
      st.free.lettoCol = col;
      st.time = ora;
    }
    return detti;
  });
  t.true(
    'a letto, la coperta rifatta si vede anche nelle parole; senza, sono le coperte gialle del nonno',
    /coperta blu/.test(aLetto[0]) &&
      !/gialle/.test(aLetto[0]) &&
      /gialle/.test(aLetto[1]) &&
      /^Il letto grande/.test(aLetto[2]),
    aLetto
  );
  // girare i mobili e l'ingombro che segue il disegno
  const gira = await page.evaluate(async () => {
    const st = G.st,
      I = st.free.inside;
    G.cut = 0;
    bmOpen();
    G.bm.mode = 'ruota';
    G.bm.x = 10;
    G.bm.y = 6;
    bmAction();
    const letto = I['10,6'] && I['10,6'].r;
    // il tappeto: tre caselle per due, come il suo disegno; girato diventa due per tre
    const fp = furnFp('tappeto_nonno'),
      fp1 = furnFp('tappeto_nonno', 1),
      tap = G.map.objs.find(o => o.fid === 'tappeto_nonno'),
      dentro = tap.dx >= 0 && tap.dx + iw(tap.img) <= houseSize(st).w * 16;
    bmClose();
    return { letto, fp, fp1, dentro };
  });
  t.true('«Ruota» gira il letto dov’è', gira.letto === 1);
  t.true(
    'il tappeto occupa le caselle del suo disegno (e girato scambia i lati), senza uscire dalla stanza',
    gira.fp.join() === '3,2' && gira.fp1.join() === '2,3' && gira.dentro
  );
  // la neve sulle piccole costruzioni: si posa piano su quello che non usi, cade quando lo usi, mai sul fuoco
  const neve = await page.evaluate(async () => {
    const st = G.st;
    goMap('main', 30, 30, 0, true);
    st.free.built['31,30'] = { id: 'banco' };
    st.free.built['33,30'] = { id: 'fornace' };
    rebuildMaps();
    G.map = G.maps.main;
    st.weather = 'neve';
    st.time = 9 * 60;
    Ext.run('mpTick', 2);
    st.time += 60;
    Ext.run('mpTick', 2);
    const un_ora = (st.free.neve || {})['31,30'] || 0;
    for (let i = 0; i < 4; i++) {
      st.time += 60;
      Ext.run('mpTick', 2);
    }
    const tanto = st.free.neve['31,30'],
      fuoco = !st.free.neve['33,30'];
    setPos(G.player, 31, 31, 3);
    freeAct(31, 30);
    UI.close();
    return { un_ora, tanto, fuoco, usato: !st.free.neve['31,30'] };
  });
  t.true(
    'mentre nevica, la neve su un banco non usato cresce piano (non subito bianco)',
    neve.un_ora > 0.1 && neve.un_ora < 0.5 && neve.tanto === 1
  );
  t.true('sulle fonti di calore la neve non si posa', neve.fuoco);
  t.true('usando il banco, la neve cade', neve.usato);
  const mattina = await page.evaluate(async () => {
    window.__vuoi = [];
    await endDay(false);
    await sleep(300);
    return [ptile(G.player)[0], ptile(G.player)[1], G.map.id];
  });
  t.true(
    'la mattina dopo ci si sveglia accanto al letto spostato',
    mattina[0] === 9 && mattina[1] === 6 && mattina[2] === 'house'
  );

  await page.evaluate(() => clearInterval(window.__auto));
  t.eq('allevamento: nessun errore', errors.join('\n'), '');
  await page.close();
};

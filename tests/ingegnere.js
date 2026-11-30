'use strict';
// 23. L'Ingegnere: arriva la mattina dopo il primo automatismo della serra e parcheggia il carro accanto alla
// piazza; la sua bottega vende la chiave e i congegni; con la chiave si monta un congegno sull'incrocio fra le
// zolle (senza toccarle) e lo si smonta; alle 7 gli irrigatori bagnano solo le zolle che coprono, dalle 8 il
// braccio manda il raccolto alla cassa collegata (anche quando non sei lì).
const { openGame, newGame, skipScenes } = require('./helpers');
const carroSulPozzoN = ([ax, ay]) => {
  for (let y = ay - 1; y <= ay + 1; y++)
    for (let x = ax; x < ax + 4; x++) if (x >= 52 && x <= 57 && y >= 17 && y <= 23) return true;
  return false;
};
module.exports = async function (t, { browser }) {
  const { page, errors } = await openGame(browser);
  await newGame(page, 'Ada', 'f');
  await page.evaluate(() => {
    freeStart(3);
  });
  await skipScenes(page, { until: () => !!(G.st.free && !G.cut && !UI.busy()) });
  await page.evaluate(() => {
    goMap('main', 12, 28, 0, true);
  });
  await page.waitForTimeout(800);
  // il primo automatismo della serra: arriva il giorno dopo
  const arrivo = await page.evaluate(() => {
    const st = G.st,
      S = guidesSeen(st);
    for (const g of GUIDES) S[g.id] = 1;
    st.money = 20000;
    st.free.built['20,24'] = { id: 'serra', lv: 1, auto: { irr: 1 } };
    Ext.run('automatismo', '20,24', 'irr');
    const domani = st.free.ing.arriva === st.day + 1;
    st.day++;
    Ext.run('freeMorning', st);
    const I = st.free.ing;
    rebuildMaps();
    G.map = G.maps.main;
    const carro = G.maps.main.objs.find(o => o.kind === 'carroIng');
    st.time = 9 * 60;
    snapNPCs();
    const n = G.npcs.find(x => x.id === 'ingegnere');
    // la sua giornata (la domenica mattina, come tutti, va a messa: qui si guarda quella di tutti i giorni)
    const s = SCHED.ingegnere(st),
      [px, py] = carroPorta(I);
    return {
      domani,
      qui: !!I.qui,
      carro: !!carro,
      davanti: !!s && s.x === px && s.y === py,
      nascosto: n.hidden
    };
  });
  t.true(
    'dopo il primo automatismo della serra l’Ingegnere arriva il giorno dopo',
    arrivo.domani && arrivo.qui
  );
  t.true('il suo carro-officina è accanto alla piazza', arrivo.carro);
  t.true('di giorno lui sta davanti al carro', arrivo.davanti);
  // il carro non si ferma mai sull'angolo del pozzo; e chi ce l'aveva già parcheggiato (prima che il pozzo
  // lasciasse la piazza) se lo ritrova poco più in là, col pozzo al suo posto
  const pozzo = await page.evaluate(() => {
    const I = G.st.free.ing,
      fuori = I.qui.slice();
    I.qui = [54, 21];
    rebuildMaps();
    G.map = G.maps.main;
    const m = G.maps.main,
      c = m.objs.find(o => o.kind === 'carroIng'),
      w = m.objs.find(o => o.kind === 'well');
    const r = { scelto: fuori, ora: I.qui.slice(), pozzo: !!w, carro: !!c, sotto: carroSulPozzo(...I.qui) };
    return r;
  });
  t.true('il posto scelto per il carro non pesta l’angolo del pozzo', !carroSulPozzoN(pozzo.scelto));
  t.true(
    'un carro salvato sul pozzo viene spostato e il pozzo c’è',
    pozzo.pozzo && pozzo.carro && !pozzo.sotto && pozzo.ora.join() !== '54,21'
  );
  // la bottega
  await page.evaluate(() => ingBottega());
  for (const id of ['chiave', 'irr_auto', 'irr_auto2', 'braccio_auto']) {
    await page.click(`#mbox [data-b="${id}"]`);
    await page.waitForTimeout(100);
  }
  const comprati = await page.evaluate(() => {
    UI.close();
    return ['chiave', 'irr_auto', 'irr_auto2', 'braccio_auto'].every(i => countItem(i) === 1);
  });
  t.true('la bottega vende la chiave e i congegni', comprati);
  // un campo e una cassa
  await page.evaluate(() => {
    const st = G.st;
    st.time = 6 * 60 + 30;
    st.free.built['17,24'] = { id: 'cassa', inv: cassaVuota() };
    for (let y = 21; y < 27; y++)
      for (let x = 8; x < 15; x++)
        st.farm[x + ',' + y] = { w: false, c: { t: 'rapa', a: (x + y) % 2 ? 9 : 0, dry: 0 } };
    rebuildMaps();
    G.map = G.maps.main;
  });
  // con la chiave in mano, davanti a un incrocio: il menu, e si monta l'irrigatore grande
  const monta = async (tx, ty, dir, scelta) => {
    await page.evaluate(
      ([tx, ty, dir]) => {
        setPos(G.player, tx, ty, dir);
        G.st.sel = G.st.inv.findIndex(s => s && s.id === 'chiave');
        UI.hotbar();
      },
      [tx, ty, dir]
    );
    await page.waitForTimeout(150);
    await page.keyboard.press('Space');
    await page.waitForSelector('#dchoices > *', { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.locator('#dchoices > *', { hasText: scelta }).first().click();
    await page.waitForTimeout(400);
  };
  await monta(11, 27, 3, 'Irrigatore interrato grande');
  await monta(13, 20, 0, 'Braccio raccoglitore');
  const montati = await page.evaluate(() => {
    const A = G.st.free.auto;
    return {
      irr: A['12,27'] && A['12,27'].t === 'irr2' && countItem('irr_auto2') === 0,
      br:
        A['14,21'] &&
        A['14,21'].propria &&
        G.st.free.built[A['14,21'].cassa] &&
        G.st.free.built[A['14,21'].cassa].braccio === '14,21',
      // la sua cassa: appena fuori dal quadrato di 4×4 (12-15, 19-22), vicina
      vicina: (() => {
        const [x, y] = A['14,21'].cassa.split(',').map(Number),
          fuori = x < 12 || x > 15 || y < 19 || y > 22;
        return fuori && Math.abs(x + 0.5 - 14) <= 4 && Math.abs(y + 0.5 - 21) <= 4;
      })(),
      sullaMappa: !!G.maps.main.objs.find(o => o.kind === 'built' && o.bk === A['14,21'].cassa),
      zolle: Object.keys(G.st.farm).filter(k => !chiaveSerra(k)).length
    };
  });
  t.true('con la chiave si monta un irrigatore sull’incrocio', montati.irr);
  t.true('il braccio arriva con la sua cassa', montati.br);
  t.true('appena fuori dalle zolle che raccoglie', montati.vicina);
  t.true('e la cassa si vede subito', montati.sullaMappa);
  t.eq('montare non toglie nessuna zolla', montati.zolle, 42);
  // alle 7 e alle 8, mentre sei altrove: in un colpo
  const lavoro = await page.evaluate(async () => {
    const st = G.st;
    await goMap('house', 5, 5, 0, true);
    st.time = 7 * 60 + 1;
    Ext.run('mpTick', 0.016);
    const dentro = (x, y) => x >= 10 && x <= 13 && y >= 25 && y <= 28;
    let giuste = 0,
      sbagliate = 0;
    for (const k in st.farm) {
      if (chiaveSerra(k)) continue; // le aiuole della serra le bagnano i suoi irrigatori
      const [x, y] = k.split(',').map(Number);
      if (st.farm[k].w) dentro(x, y) ? giuste++ : sbagliate++;
    }
    st.time = 8 * 60 + 1;
    Ext.run('mpTick', 0.016);
    const rape = (st.free.built[st.free.auto['14,21'].cassa].inv.find(s => s && s.id === 'rapa') || { n: 0 })
      .n;
    let restano = 0;
    for (let y = 19; y <= 22; y++)
      for (let x = 12; x <= 15; x++) {
        const f = st.farm[x + ',' + y];
        if (f && f.c && cropStage(f.c) === 3) restano++;
      }
    await goMap('main', 12, 28, 0, true);
    return { giuste, sbagliate, rape, restano };
  });
  t.eq('alle 7 l’irrigatore grande bagna le sue 8 zolle', lavoro.giuste, 8);
  t.eq('e nessun’altra', lavoro.sbagliate, 0);
  t.true('dalle 8 il braccio manda il raccolto alla cassa', lavoro.rape > 0);
  t.eq('e nella sua area non resta niente di maturo', lavoro.restano, 0);
  // smontare: torna nello zaino
  await monta(11, 27, 3, 'Smonta');
  const smontato = await page.evaluate(() => !G.st.free.auto['12,27'] && countItem('irr_auto2') === 1);
  t.true('con la chiave si smonta, e torna nello zaino', smontato);
  // chi aveva un braccio collegato a una cassa lontana: ricaricando la Valle riceve la sua cassa, una volta
  const vecchio = await page.evaluate(() => {
    const st = G.st,
      A = st.free.auto;
    st.free.built['40,30'] = { id: 'cassa', inv: cassaVuota() };
    A['10,24'] = { t: 'braccio', cassa: '40,30' };
    rebuildMaps();
    G.map = G.maps.main;
    const c = A['10,24'],
      b = st.free.built[c.cassa];
    rebuildMaps();
    return {
      propria: !!(c.propria && b && b.braccio === '10,24' && c.cassa !== '40,30'),
      una: Object.values(st.free.built).filter(q => q.braccio === '10,24').length
    };
  });
  t.true('un braccio con la cassa lontana riceve la sua, accanto', vecchio.propria);
  t.eq('e una sola, anche rifacendo la mappa', vecchio.una, 1);
  // smontando il braccio la sua cassa vuota sparisce
  await monta(13, 20, 0, 'Smonta');
  const viaCassa = await page.evaluate(
    () => !G.st.free.auto['14,21'] && !Object.values(G.st.free.built).some(b => b.braccio === '14,21')
  );
  t.true('smontato il braccio, la sua cassa vuota sparisce', viaCassa);
  // il robottino: si posa, si programma con la chiave e porta le cose da una cassa all'altra
  const robot = await page.evaluate(async () => {
    const st = G.st,
      R = {};
    st.money += 5000;
    ingBottega();
    document.querySelector('[data-b="robot_auto"]').click();
    UI.close();
    R.comprato = countItem('robot_auto') === 1;
    // un posto delle tue terre con 7×4 caselle libere: il robottino in mezzo, le casse ai lati
    const m = G.maps.main,
      libera = (x, y) => robotPosaQui(x, y) && !st.farm[x + ',' + y] && !st.free.built[x + ',' + y];
    let P = null;
    for (let y = 8; y < 40 && !P; y++)
      for (let x = 6; x < 90 && !P; x++) {
        let ok = true;
        for (let dy = -1; dy <= 2 && ok; dy++)
          for (let dx = -3; dx <= 3 && ok; dx++) ok = libera(x + dx, y + dy);
        if (ok) P = [x, y];
      }
    const [px, py] = P;
    R.P = P;
    R.ka = px - 3 + ',' + py;
    R.kb = px + 3 + ',' + py;
    st.free.built[R.ka] = { id: 'cassa', inv: cassaVuota() };
    st.free.built[R.kb] = { id: 'cassa', inv: cassaVuota() };
    st.free.built[R.ka].inv[0] = { id: 'legna', n: 45 };
    st.free.built[R.ka].inv[1] = { id: 'pietra', n: 7 };
    rebuildMaps();
    G.map = G.maps.main;
    st.time = 9 * 60;
    setPos(G.player, px, py + 1, 3);
    st.sel = st.inv.findIndex(s => s && s.id === 'robot_auto');
    G.toolA = null;
    doAction();
    const r = st.free.robot && st.free.robot[0];
    R.posato = !!r && r.x === px && r.y === py && countItem('robot_auto') === 0;
    return R;
  });
  t.true('l’Ingegnere vende il robottino', robot.comprato);
  t.true('il robottino si posa davanti a te', robot.posato);
  const scegli = async testo => {
    await page.waitForSelector('#dchoices > *', { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.locator('#dchoices > *', { hasText: testo }).first().click();
    await page.waitForTimeout(300);
  };
  const programma = async () => {
    await page.evaluate(([px, py]) => {
      setPos(G.player, px, py + 1, 3);
      G.st.sel = G.st.inv.findIndex(s => s && s.id === 'chiave');
      UI.hotbar();
    }, robot.P);
    await page.waitForTimeout(150);
    await page.keyboard.press('Space');
  };
  await programma();
  await scegli('Prende da');
  await scegli('legna');
  await programma();
  await scegli('Porta a');
  await scegli('(vuota)');
  const giri = await page.evaluate(({ ka, kb }) => {
    const st = G.st,
      r = st.free.robot[0],
      A = st.free.built[ka].inv,
      B = st.free.built[kb].inv,
      n = (I, id) => I.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0),
      R = { da: r.da, a: r.a, primo: n(B, 'legna') };
    // un'ora dopo, mentre sei altrove: i giri si fanno lo stesso
    st.time += 60;
    Ext.run('mpTick', 0.016);
    R.legnaA = n(A, 'legna');
    R.legnaB = n(B, 'legna');
    R.pietraB = n(B, 'pietra');
    // di notte si ferma
    const prima = n(B, 'pietra');
    st.time = 23 * 60;
    Ext.run('mpTick', 0.016);
    st.time = 23 * 60 + 50;
    Ext.run('mpTick', 0.016);
    R.notte = n(B, 'pietra') === prima;
    return R;
  }, robot);
  t.eq('programmato: prende dalla cassa con la legna', giri.da, robot.ka);
  t.eq('e porta in quella vuota', giri.a, robot.kb);
  t.true('appena programmato fa subito un giro', giri.primo > 0);
  t.true('in un’ora sposta tutta la legna', giri.legnaA === 0 && giri.legnaB === 45);
  t.eq('e anche la pietra (porta tutto)', giri.pietraB, 7);
  t.true('di notte il robottino si ferma', giri.notte);
  // una cosa sola, e la cassa d'arrivo piena
  const solo = await page.evaluate(({ ka, kb }) => {
    const st = G.st,
      r = st.free.robot[0],
      A = st.free.built[ka].inv,
      B = st.free.built[kb].inv;
    A[0] = { id: 'rapa', n: 5 };
    A[1] = { id: 'patata', n: 5 };
    r.cosa = 'patata';
    st.time = 10 * 60;
    r.ultimo = st.day * 1440 + st.time;
    st.time += 30;
    Ext.run('mpTick', 0.016);
    const rapaFerma = A[0] && A[0].id === 'rapa' && A[0].n === 5,
      patataVia = !A[1];
    for (let i = 0; i < B.length; i++) B[i] = { id: 'sasso_' + i, n: 1 };
    A[2] = { id: 'patata', n: 3 };
    st.time += 20;
    Ext.run('mpTick', 0.016);
    return { rapaFerma, patataVia, pieno: r.pieno === 1 && A[2].n === 3 };
  }, robot);
  t.true('con «una cosa sola» lascia il resto', solo.rapaFerma);
  t.true('e porta solo quella', solo.patataVia);
  t.true('con la cassa d’arrivo piena si ferma, senza perdere niente', solo.pieno);
  // finito il giro, il robottino torna al suo posto (qui lo si rimette subito lì)
  await page.evaluate(() => (ROBOT_ANIM.length = 0));
  await programma();
  await scegli('Smonta');
  const viaRobot = await page.evaluate(() => !G.st.free.robot.length && countItem('robot_auto') === 1);
  t.true('con la chiave il robottino si smonta e torna nello zaino', viaRobot);
  t.eq('ingegnere: nessun errore', errors.join('\n'), '');
  await page.close();
};

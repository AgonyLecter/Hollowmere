'use strict';
// ================= IL ROBOTTINO A MOLLA =================
// Un altro automatismo dell'Ingegnere: un piccolo automa di rame e ottone, con la caldaietta sulla schiena, il
// comignolo che sbuffa, un oblò verde per occhio e la chiave di carica che gira sul fianco. Si posa a terra (in mano
// e tasto azione davanti a una casella libera) e si programma con la chiave inglese: da quale cassa prendere, in
// quale cassa portare e cosa (tutto, o una cosa sola). Dalle 6 alle 22, ogni 10 minuti, fa un giro: prende fino a
// ROBOT_CARICO oggetti e li porta. Se la cassa d'arrivo è piena si ferma (un «!» sopra la testa).
// Come per i bracci, quello che conta si decide subito (a ogni passo dell'orologio, anche se sei altrove): quando sei
// vicino lo vedi camminare fra le casse, ma l'animazione mostra soltanto, così uscendo a metà non si perde niente.
// Stato: st.free.robot = [{ x, y, da, a, cosa, ultimo }] (casella dove sta, chiavi delle due casse, oggetto o null,
// minuto assoluto dell'ultimo giro).

const ROBOT_PASSO = 10, // minuti di gioco fra un giro e l'altro
  ROBOT_CARICO = 20, // quanti oggetti porta per giro
  ROBOT_GIRI_MAX = 40, // giri recuperati in un colpo (dopo che sei stato altrove)
  ROBOT_RAGGIO = 20, // le casse fra cui sceglie, intorno a lui
  ROBOT_VEL = 34; // pixel al secondo, quando lo vedi

Object.assign(ITEMS, {
  robot_auto: {
    n: 'Robottino a molla',
    t: 'congegno',
    d: 'Un piccolo automa di rame. Posalo a terra e programmalo con la chiave inglese: porta le cose da una cassa all’altra.'
  }
});
ING_SHOP.push(['robot_auto', 2400]);
ING_SPIEGA.push(
  'E poi c’è <b>lui</b>, il mio <b>robottino a molla</b>. Lo posi a terra, gli tocchi la testa con la chiave e gli dici da quale cassa prendere e in quale portare. Ogni dieci minuti fa il suo giro. Non chiede niente. Solo olio, ogni tanto. Scherzo: nemmeno quello.'
);

const robotSt = st => ((st || G.st).free.robot = (st || G.st).free.robot || []);
const robotCassa = (st, k) => {
  const b = k && st.free.built[k];
  return b && b.id === 'cassa' ? b : null;
};
const minutoAssoluto = st => st.day * 1440 + st.time;

// ---------- il lavoro: un giro ----------
// prende dalla cassa di partenza (la prima pila giusta) e infila nella cassa d'arrivo; quello che non ci sta resta
function robotGiro(st, r) {
  const A = robotCassa(st, r.da),
    B = robotCassa(st, r.a);
  if (!A || !B || r.da === r.a) return null;
  if (!Array.isArray(A.inv)) A.inv = cassaVuota();
  if (!Array.isArray(B.inv)) B.inv = cassaVuota();
  const i = A.inv.findIndex(s => s && s.n > 0 && (!r.cosa || s.id === r.cosa));
  if (i < 0) {
    r.pieno = 0;
    return null;
  }
  const p = A.inv[i],
    n = Math.min(p.n, ROBOT_CARICO),
    s = { id: p.id, n },
    resto = zInfila(B.inv, s),
    portati = n - resto;
  if (!portati) {
    r.pieno = 1;
    return null;
  }
  r.pieno = 0;
  p.n -= portati;
  if (p.n <= 0) A.inv[i] = null;
  return { id: p.id, n: portati };
}
// l'orologio: ogni ROBOT_PASSO minuti di lavoro, un giro (fino a ROBOT_GIRI_MAX in un colpo)
function robotLavora(st) {
  const L = robotSt(st),
    ora = minutoAssoluto(st),
    lavoro = st.time >= 6 * 60 && st.time < 22 * 60;
  for (let j = 0; j < L.length; j++) {
    const r = L[j];
    if (!r.ultimo || !lavoro || ora < r.ultimo) {
      r.ultimo = ora;
      continue;
    }
    const giri = Math.floor((ora - r.ultimo) / ROBOT_PASSO);
    if (giri <= 0) continue;
    r.ultimo += giri * ROBOT_PASSO;
    let ultimo = null;
    for (let g = 0; g < Math.min(giri, ROBOT_GIRI_MAX); g++) {
      const fatto = robotGiro(st, r);
      if (!fatto) break;
      ultimo = fatto;
    }
    if (ultimo && robotVisto(r)) robotAnima(j, r, ultimo.id);
  }
}
Ext.on('mpTick', dt => {
  try {
    const st = G.st;
    if (!st || !isFree(st) || G.visit || G.mode !== 'game' || !st.free.robot || !st.free.robot.length) return;
    robotLavora(st);
    robotTick(Math.min(0.05, dt));
  } catch (e) {
    segnala(e, 'robottino');
  }
});

// ---------- quello che si vede: il robottino che cammina fra le casse ----------
const ROBOT_ANIM = []; // per indice: { x, y, fase, strada, i, carico, t } (non si salva)
const robotVisto = r =>
  G.map &&
  G.map.id === 'main' &&
  G.mode === 'game' &&
  Math.hypot(r.x * 16 + 8 - G.player.x, r.y * 16 + 8 - G.player.y) < 320;
function robotA(j, r) {
  let R = ROBOT_ANIM[j];
  if (!R || R.casa !== r.x + ',' + r.y)
    R = ROBOT_ANIM[j] = {
      x: r.x * 16 + 8,
      y: r.y * 16 + 12,
      fase: 'riposo',
      strada: [],
      carico: null,
      t: 0,
      dir: 1,
      casa: r.x + ',' + r.y
    };
  return R;
}
// una strada a caselle (in ampiezza, sulla mappa della Valle) da (x0, y0) a una casella accanto alla cassa k
function robotStrada(m, x0, y0, k) {
  const [cx, cy] = k.split(',').map(Number),
    mete = new Set(
      [
        [cx, cy + 1],
        [cx - 1, cy],
        [cx + 1, cy],
        [cx, cy - 1]
      ]
        .filter(([x, y]) => m.inb(x, y) && !m.solid(x, y))
        .map(([x, y]) => x + ',' + y)
    ),
    passa = (x, y) => m.inb(x, y) && !m.solid(x, y);
  if (!mete.size) return null;
  const da = new Map([[x0 + ',' + y0, null]]),
    coda = [[x0, y0]];
  for (let q = 0; q < coda.length && q < 6000; q++) {
    const [x, y] = coda[q];
    if (mete.has(x + ',' + y)) {
      const L = [];
      for (let p = x + ',' + y; p; p = da.get(p)) L.unshift(p.split(',').map(Number));
      return L;
    }
    for (const [dx, dy] of [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0]
    ]) {
      const nx = x + dx,
        ny = y + dy,
        nk = nx + ',' + ny;
      if (da.has(nk) || !passa(nx, ny)) continue;
      da.set(nk, x + ',' + y);
      coda.push([nx, ny]);
    }
  }
  return null;
}
function robotAnima(j, r, id) {
  const R = robotA(j, r);
  if (R.fase !== 'riposo') {
    R.ancora = id; // finito questo giro, ne fa un altro (si vede che lavora)
    return;
  }
  const m = G.maps.main,
    [hx, hy] = [r.x, r.y],
    vaiA = robotStrada(m, hx, hy, r.da),
    poiB = vaiA && robotStrada(m, vaiA[vaiA.length - 1][0], vaiA[vaiA.length - 1][1], r.a),
    torna = poiB && robotStrada(m, poiB[poiB.length - 1][0], poiB[poiB.length - 1][1], hx + ',' + (hy - 1));
  if (!vaiA || !poiB) return; // non c'è strada: lavora lo stesso, solo non lo vedi camminare
  R.tappe = [
    { strada: vaiA, poi: 'prende', id },
    { strada: poiB, poi: 'posa', id },
    { strada: torna ? torna.concat([[hx, hy]]) : [[hx, hy]], poi: 'riposo' }
  ];
  robotProssima(R);
}
function robotProssima(R) {
  const T = R.tappe && R.tappe.shift();
  if (!T) {
    R.fase = 'riposo';
    if (R.ancora) {
      const id = R.ancora;
      R.ancora = null;
      const j = ROBOT_ANIM.indexOf(R),
        r = robotSt()[j];
      if (r) robotAnima(j, r, id);
    }
    return;
  }
  R.fase = 'cammina';
  R.strada = T.strada;
  R.i = 0;
  R.poi = T.poi;
  R.idTappa = T.id;
}
function robotTick(dt) {
  const L = robotSt();
  for (let j = 0; j < L.length; j++) {
    const r = L[j],
      R = ROBOT_ANIM[j];
    if (!R) continue;
    if (!(G.map && G.map.id === 'main')) {
      ROBOT_ANIM[j] = null;
      continue;
    }
    R.t += dt;
    if (R.fase === 'cammina') {
      const p = R.strada[R.i];
      if (!p) {
        R.fase = R.poi;
        R.t = 0;
        if (R.poi === 'prende') {
          R.carico = R.idTappa;
          AU.play('chiave');
        } else if (R.poi === 'posa') {
          R.carico = null;
          AU.play('pop');
          G.parts.push({ k: 'spark', x: R.x, y: R.y - 18, vx: 0, vy: -12, t: 0, life: 0.5, c: '#ffd070' });
        }
        continue;
      }
      const tx = p[0] * 16 + 8,
        ty = p[1] * 16 + 12,
        dx = tx - R.x,
        dy = ty - R.y,
        d = Math.hypot(dx, dy),
        v = ROBOT_VEL * dt;
      if (Math.abs(dx) > 0.5) R.dir = dx > 0 ? 1 : -1;
      if (d <= v) {
        R.x = tx;
        R.y = ty;
        R.i++;
      } else {
        R.x += (dx / d) * v;
        R.y += (dy / d) * v;
      }
    } else if (R.fase === 'prende' || R.fase === 'posa') {
      if (R.t > 0.45) robotProssima(R);
    } else if (R.fase === 'riposo' && R.tappe && R.tappe.length) robotProssima(R);
  }
}

// ---------- il disegno ----------
// Un automa alto un pugno: gambette di ferro, caldaietta di rame coi ribattini, oblò verde, comignolo, chiave di
// carica sul fianco che gira mentre lavora. g è il contesto (anche quello dell'icona), (X, Y) i piedi.
function disegnaRobot(g, X, Y, o = {}) {
  const passo = o.cammina ? Math.floor(o.t * 8) % 2 : 0,
    dir = o.dir || 1,
    R = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(Math.round(X + (dir > 0 ? x : -x - w)), Math.round(Y + y), w, h);
    };
  // ombra
  g.fillStyle = 'rgba(7,5,10,.35)';
  g.fillRect(Math.round(X - 5), Math.round(Y - 1), 10, 2);
  // le gambette
  R(-4, -5 - passo, 3, 5 + passo, '#07050a');
  R(1, -5 - (1 - passo) * (o.cammina ? 1 : 0), 3, 5, '#07050a');
  R(-3, -4 - passo, 1, 3, '#55545a');
  R(2, -4, 1, 3, '#55545a');
  R(-5, -1, 4, 1, '#3a3a44');
  R(1, -1, 4, 1, '#3a3a44');
  // la caldaietta
  R(-6, -15, 12, 10, '#07050a');
  R(-5, -14, 10, 8, '#8a3418');
  R(-5, -14, 10, 2, '#c8862e');
  R(-5, -8, 10, 1, '#5a1e10');
  R(-4, -13, 1, 1, '#ffd070');
  R(3, -13, 1, 1, '#ffd070');
  R(-4, -9, 1, 1, '#d8aa48');
  R(3, -9, 1, 1, '#d8aa48');
  // il manometro sul petto
  R(-2, -12, 4, 3, '#07050a');
  R(-1, -11, 2, 1, '#e8dcc0');
  R(o.cammina ? 0 : -1, -11, 1, 1, '#b0261e');
  // la testa: cupola d'ottone con l'oblò verde
  R(-4, -21, 8, 7, '#07050a');
  R(-3, -20, 6, 5, '#b05a22');
  R(-3, -20, 6, 1, '#d8aa48');
  const occhio = o.pieno ? '#ff7860' : Math.floor((o.t || 0) * 0.7) % 7 === 0 ? '#2e3a22' : '#9af0a0';
  R(-1, -19, 3, 3, '#07050a');
  R(0, -18, 1, 1, occhio);
  // l'antennina
  R(0, -24, 1, 3, '#07050a');
  R(0, -25, 1, 1, '#ffd070');
  // il comignolo sulla schiena
  R(-8, -18, 3, 6, '#07050a');
  R(-7, -17, 1, 5, '#55545a');
  // la chiave di carica sul fianco
  const gira = o.cammina || o.lavora ? Math.floor((o.t || 0) * 6) % 2 : 0;
  R(6, -12, 2, 1, '#07050a');
  R(8, gira ? -14 : -13, 1, gira ? 5 : 3, '#d8aa48');
  // le braccine, alzate se porta qualcosa
  if (o.carico) {
    R(-6, -22, 2, 8, '#07050a');
    R(4, -22, 2, 8, '#07050a');
  } else {
    R(-7, -12, 2, 5, '#07050a');
    R(5, -12, 2, 5, '#07050a');
  }
}
// l'icona (32×32): il robottino ingrandito
Ext.on('arte', () => {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const t = document.createElement('canvas');
  t.width = t.height = 16;
  const tx = t.getContext('2d');
  // disegnato piccolo e ingrandito a pixel interi
  tx.save();
  tx.translate(0, 0);
  disegnaRobot(tx, 8, 15.5, {});
  tx.restore();
  x.drawImage(t, 0, 0, 32, 32);
  ICON.robot_auto = c;
});
Ext.on('listaMondo', (list, m) => {
  if (m.id !== 'main' || !isFree() || !G.st.free.robot) return;
  const L = G.st.free.robot;
  L.forEach((r, j) => {
    const R = ROBOT_ANIM[j],
      x = R ? R.x : r.x * 16 + 8,
      y = R ? R.y : r.y * 16 + 12;
    list.push({
      sy: y,
      draw: () => {
        const cammina = !!(R && R.fase === 'cammina'),
          carico = R && R.carico;
        disegnaRobot(ctx, x, y, {
          cammina,
          lavora: !!(R && R.fase !== 'riposo'),
          dir: R ? R.dir : 1,
          t: G.t + j,
          carico,
          pieno: r.pieno
        });
        if (carico && ICON[carico])
          ctx.drawImage(ICON[carico], Math.round(x - 5), Math.round(y - 33), 10, 10);
        // lo sbuffo del comignolo
        const u = (G.t * 0.8 + j * 0.37) % 1;
        ctx.globalAlpha = (1 - u) * (cammina ? 0.7 : 0.4);
        ctx.fillStyle = '#c8c4cc';
        ctx.beginPath();
        ctx.arc(x - (R ? R.dir : 1) * 6.5, y - 19 - u * 10, 1 + u * 2.5, 0, 7);
        ctx.fill();
        ctx.globalAlpha = 1;
        // da programmare, o fermo perché la cassa d'arrivo è piena
        if (!r.da || !r.a || r.pieno) {
          ctx.fillStyle = r.pieno ? '#ff7860' : '#ffb060';
          ctx.font = '8px "Silkscreen","Pixelify Sans",monospace';
          ctx.textAlign = 'center';
          ctx.fillText(r.pieno ? '!' : '?', x, y - 28 + Math.sin(G.t * 4) * 1.5);
        }
      }
    });
  });
});
// con la chiave in mano: i fili verso le due casse (verde da dove prende, rame dove porta)
Ext.on('drawWorldExtras', m => {
  if (m.id !== 'main' || !isFree() || G.visit || !G.st.free.robot || !robotChiave()) return;
  const st = G.st;
  for (const r of st.free.robot) {
    const X = r.x * 16 + 8,
      Y = r.y * 16 - 6;
    for (const [k, col, lettera] of [
      [r.da, 'rgba(140,230,140,.75)', 'A'],
      [r.a, 'rgba(216,140,60,.85)', 'B']
    ]) {
      if (!robotCassa(st, k)) continue;
      const [ax, ay] = k.split(',').map(Number);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(X + 0.5, Y);
      ctx.lineTo(ax * 16 + 8.5, ay * 16 + 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.font = '8px "Silkscreen","Pixelify Sans",monospace';
      ctx.textAlign = 'center';
      ctx.fillText(lettera, ax * 16 + 8, ay * 16 - 6);
    }
  }
});

// ---------- posarlo e programmarlo ----------
const robotChiave = () => {
  const it = selItem();
  return !!(it && it.id === 'chiave' && G.map && G.map.id === 'main' && isFree() && G.mode === 'game');
};
// il robottino davanti a te (la casella che guardi, o quella dove sei)
function robotDavanti() {
  const L = robotSt(),
    [fx, fy] = frontTile(),
    p = G.player;
  // dov'è adesso (se cammina, non più nella sua casella)
  const dove = (r, i) => {
    const R = ROBOT_ANIM[i];
    return R ? [R.x, R.y] : [r.x * 16 + 8, r.y * 16 + 12];
  };
  return L.findIndex((r, i) => {
    const [x, y] = dove(r, i);
    return (
      (Math.floor(x / 16) === fx && Math.floor((y - 4) / 16) === fy) ||
      Math.hypot(x - (fx * 16 + 8), y - (fy * 16 + 10)) < 10 ||
      Math.hypot(x - p.x, y - p.y) < 6
    );
  });
}
function robotPosaQui(fx, fy) {
  const st = G.st,
    m = G.maps.main;
  return (
    m.inb(fx, fy) &&
    !m.solid(fx, fy) &&
    !m.objAt(fx, fy) &&
    ownedAt(fx, fy) &&
    !robotSt(st).some(r => r.x === fx && r.y === fy)
  );
}
// le casse intorno al robottino (non quelle della serra), dalla più vicina
function robotCasse(r) {
  const st = G.st;
  return Object.entries(st.free.built)
    .filter(([k, b]) => b && b.id === 'cassa' && !chiaveSerra(k))
    .map(([k, b]) => {
      const [x, y] = k.split(',').map(Number),
        dentro = [...new Set((b.inv || []).filter(Boolean).map(s => s.id))];
      return { k, b, d: Math.hypot(x - r.x, y - r.y), dentro };
    })
    .filter(c => c.d <= ROBOT_RAGGIO)
    .sort((a, b) => a.d - b.d);
}
const nomeCassa = (c, r) => {
  const cosa = c.dentro.length
    ? c.dentro
        .slice(0, 2)
        .map(id => ITEMS[id].n.toLowerCase())
        .join(', ') + (c.dentro.length > 2 ? '…' : '')
    : 'vuota';
  const qui = c.k === r.da ? ' ← prende' : c.k === r.a ? ' → porta' : '';
  return c.b.braccio
    ? `Cassa del braccio a ${Math.round(c.d)} caselle (${cosa})${qui}`
    : `Cassa a ${Math.round(c.d)} caselle (${cosa})${qui}`;
};
function robotDescrivi(st, r) {
  if (!robotCassa(st, r.da) || !robotCassa(st, r.a))
    return 'Il robottino aspetta ordini: da quale cassa prendo, in quale porto?';
  const cosa = r.cosa ? ITEMS[r.cosa].n.toLowerCase() : 'tutto';
  return (
    `Il robottino porta ${cosa} da una cassa all’altra, ogni dieci minuti.` +
    (r.pieno ? ' Adesso è fermo: la cassa d’arrivo è piena.' : '')
  );
}
async function robotMenu(j) {
  const st = G.st,
    r = robotSt(st)[j];
  if (!r) return;
  AU.play('chiave');
  const s = await ask(null, robotDescrivi(st, r), [
    'Prende da…',
    'Porta a…',
    r.cosa ? `Porta: ${ITEMS[r.cosa].n}` : 'Porta: tutto',
    'Smonta',
    'Lascia stare'
  ]);
  if (s === 0 || s === 1) {
    const L = robotCasse(r).slice(0, 6);
    if (!L.length)
      return UI.toast(
        `Nessuna cassa entro ${ROBOT_RAGGIO} caselle dal robottino. Costruiscine una al banco da lavoro.`
      );
    const s2 = await ask(
      null,
      s === 0 ? 'Da quale cassa prende?' : 'In quale cassa porta?',
      L.map(c => nomeCassa(c, r)).concat('Lascia stare')
    );
    if (s2 < 0 || s2 >= L.length) return;
    if (s === 0) r.da = L[s2].k;
    else r.a = L[s2].k;
    if (r.da && r.da === r.a) {
      if (s === 0) r.a = null;
      else r.da = null;
    }
    r.pieno = 0;
    r.ultimo = minutoAssoluto(st);
    AU.play('ok');
    UI.toast(
      r.da && r.a
        ? 'Programmato! Il robottino fa tic-tic e si mette in cammino.'
        : s === 0
          ? 'Sa da dove prendere. Adesso digli dove portare.'
          : 'Sa dove portare. Adesso digli da dove prendere.'
    );
    // un primo giro subito, così lo vedi
    if (r.da && r.a) {
      const f = robotGiro(st, r);
      if (f) robotAnima(j, r, f.id);
    }
    NET.save(st);
  } else if (s === 2) {
    const A = robotCassa(st, r.da),
      cose = A ? [...new Set((A.inv || []).filter(Boolean).map(p => p.id))].slice(0, 7) : [];
    const s2 = await ask(
      null,
      cose.length
        ? 'Cosa porta? (tra quello che c’è adesso nella cassa da cui prende)'
        : 'Cosa porta? La cassa da cui prende è vuota: per scegliere una cosa sola, mettici qualcosa.',
      ['Tutto'].concat(
        cose.map(id => ITEMS[id].n),
        'Lascia stare'
      )
    );
    if (s2 === 0) r.cosa = null;
    else if (s2 > 0 && s2 <= cose.length) r.cosa = cose[s2 - 1];
    else return;
    r.pieno = 0;
    AU.play('ok');
    UI.toast(r.cosa ? `Porterà solo: ${ITEMS[r.cosa].n.toLowerCase()}.` : 'Porterà tutto quello che trova.');
    NET.save(st);
  } else if (s === 3) {
    if (!addItem('robot_auto', 1)) return;
    robotSt(st).splice(j, 1);
    ROBOT_ANIM.splice(j, 1);
    AU.play('chiave');
    UI.toast('Il robottino si spegne con un sospiro di vapore: è tornato nello zaino.');
    NET.save(st);
  }
}
Ext.avvolgi('doAction', function (prossimo, ...a) {
  const st = G.st;
  if (!st || !isFree(st) || G.cut || UI.busy() || !G.map || G.map.id !== 'main' || G.mode !== 'game')
    return prossimo(...a);
  const it = selItem();
  // posarlo
  if (it && it.id === 'robot_auto' && !G.visit) {
    const [fx, fy] = frontTile();
    if (!robotPosaQui(fx, fy)) {
      UI.toast('Qui no: il robottino va posato su una casella libera delle tue terre.');
      return;
    }
    removeItem('robot_auto', 1);
    robotSt(st).push({ x: fx, y: fy, da: null, a: null, cosa: null, ultimo: minutoAssoluto(st) });
    AU.play('chiave');
    G.shake = Math.max(G.shake, 0.4);
    UI.hotbar();
    UI.toast(
      st.flags.robotDetto
        ? 'Robottino posato. Programmalo con la chiave inglese.'
        : 'Il robottino apre l’oblò e ti guarda. Prendi la chiave inglese e toccagli la testa: gli dici da quale cassa prendere e dove portare.'
    );
    st.flags.robotDetto = 1;
    NET.save(st);
    return;
  }
  const j = robotSt(st).length ? robotDavanti() : -1;
  if (j < 0) return prossimo(...a);
  if (G.visit) return prossimo(...a);
  if (robotChiave()) {
    if (G.robotOcc) return;
    G.robotOcc = true;
    toolSwing();
    robotMenu(j)
      .catch(e => segnala(e, 'robottino'))
      .finally(() => (G.robotOcc = false));
    return;
  }
  // a mani nude: dice come si fa (ma se hai in mano altro, lascia lavorare l'attrezzo)
  if (!it) {
    UI.toast('Il robottino ticchetta. Si programma con la chiave inglese dell’Ingegnere.');
    return;
  }
  return prossimo(...a);
});
Ext.avvolgi('promptInfo', function (prossimo, ...a) {
  const st = G.st;
  if (!st || !isFree(st) || G.cut || UI.busy() || G.visit || !G.map || G.map.id !== 'main')
    return prossimo(...a);
  const it = selItem();
  if (it && it.id === 'robot_auto') {
    const [fx, fy] = frontTile();
    return { x: fx * 16 + 8, y: fy * 16 - 6, t: robotPosaQui(fx, fy) ? 'Posa' : 'Non qui' };
  }
  if (!robotChiave() || !robotSt(st).length) return prossimo(...a);
  const j = robotDavanti();
  if (j < 0) return prossimo(...a);
  const r = st.free.robot[j],
    R = ROBOT_ANIM[j];
  return { x: R ? R.x : r.x * 16 + 8, y: (R ? R.y : r.y * 16 + 12) - 30, t: 'Programma' };
});

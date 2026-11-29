'use strict';
// ================= I SEMI DELLE ERBE SPONTANEE =================
// Tagliate con la falce, le erbe spontanee (tarassaco, spugnole, ortica, camomilla…) lasciano a volte i loro semi
// (le spore, per i funghi). Si piantano nell'orto nella stagione in cui nascono da sole, o nella serra tutto l'anno.
// Raccolte a mano danno solo l'erba, come prima. La seminatrice (natura_macchine.js) ne fa bustine anche lei.
// Gli alberi (castagne, nocciole, pinoli, sambuco, corbezzoli), il vischio e il tartufo restano solo del bosco.
// Il raccolto arriva da 'raccoltoSelvatico' (free.js), dopo che l'erba è entrata nello zaino.

const SEMI_SELV_NO = ['castagne', 'nocciole', 'pinoli', 'tartufo', 'vischio', 'sambuco', 'corbezzoli'],
  SEMI_SELV_FUNGHI = ['funghi', 'finferli', 'chiodini', 'spugnole'],
  SEMI_SELV_P = 0.3, // la probabilità, con la falce
  SEMI_SELV_P_ESPERTO = 0.15; // in più dal livello 5 di raccolta
// id → stagioni in cui nasce da sola (e quindi in cui si coltiva fuori dalla serra)
const SEMI_SELV = {};
for (const s of [0, 1, 2, 3])
  for (const id of WILD[s] || []) {
    if (SEMI_SELV_NO.includes(id) || !ITEMS[id] || CROPS[id] || ITEMS['s_' + id]) continue;
    (SEMI_SELV[id] = SEMI_SELV[id] || []).push(s);
  }
for (const [id, s] of Object.entries(SEMI_SELV)) {
  const v = ITEMS[id].v || 30,
    nome = ITEMS[id].n.toLowerCase();
  CROPS[id] = { days: Math.max(3, Math.min(8, Math.round(v / 12))), n: ITEMS[id].n, y: [1, 2], s };
  ITEMS['s_' + id] = {
    n: (SEMI_SELV_FUNGHI.includes(id) ? 'Spore di ' : 'Semi di ') + nome,
    t: 'seed',
    crop: id,
    p: Math.max(5, Math.round(v * 0.25)), // non si comprano: il prezzo conta solo per la seminatrice e i conti
    selv: 1,
    d: 'Caduti dalla falce, tagliando le erbe spontanee. Si piantano nella loro stagione, o nella serra.'
  };
}

// da Agatha non si vendono: si trovano solo nella Valle
Ext.avvolgi('shopItems', function (prossimo, ...a) {
  return prossimo(...a).filter(id => !(ITEMS[id] && ITEMS[id].selv));
});

Ext.on('raccoltoSelvatico', (id, attrezzo, fx, fy) => {
  const st = G.st;
  if (!SEMI_SELV[id]) return;
  if (attrezzo !== 'falce') {
    // dopo qualche erba raccolta a mano, una volta sola: con la falce cadono anche i semi
    if ((st.flags.debris || 0) >= 6 && !st.flags.semiSelvDetto) {
      st.flags.semiSelvDetto = 1;
      UI.toast('Tagliate con la falce, le erbe spontanee lasciano a volte i loro semi.');
    }
    return;
  }
  if (Math.random() >= SEMI_SELV_P + (skLv('racc') >= 5 ? SEMI_SELV_P_ESPERTO : 0)) return;
  const sid = 's_' + id,
    n = 1 + (Math.random() < 0.3 ? 1 : 0);
  riponi(sid, n);
  allImpatto(() => floatText(`+${n} ${ITEMS[sid].n}`, fx * 16 + 8, fy * 16 - 14, '#c8e878'));
  if (!st.flags.semiSelv) {
    st.flags.semiSelv = 1;
    UI.toast(
      `${ITEMS[sid].n}! Le erbe spontanee si possono coltivare: nell'orto nella loro stagione, nella serra tutto l'anno.`
    );
  }
});

// la pianta nell'orto: germoglio e foglie come le altre, poi, matura, l'erba stessa fra le foglie
Ext.on('arte', () => {
  const base = CROPIMG.rapa,
    foglie = CROPIMG.lattuga || base;
  if (!base) return;
  const tela = src => {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return [c, x];
  };
  for (const id of Object.keys(SEMI_SELV)) {
    // le erbe nuove di natura_flora.js: la loro icona si disegna dalla ricetta (a questo punto ICON non è ancora quella finale)
    const nw = typeof NAT_WILD_ITEMS !== 'undefined' && NAT_WILD_ITEMS[id],
      ic = nw && nw.ic && typeof natIcon === 'function' ? natIcon(nw.ic) : ICON[id];
    if (!ic) continue;
    const [c, x] = tela(foglie[1]);
    x.drawImage(foglie[1], 0, 0);
    const s = Math.min(12, c.width - 2);
    x.drawImage(ic, Math.floor((c.width - s) / 2), c.height - s - 5, s, s);
    c.top = imgTop(c);
    CROPIMG[id] = [base[0], base[1], foglie[2] || foglie[1], c];
    CROPW[id] = CROPIMG[id].map(typeof colturaAppassita === 'function' ? colturaAppassita : wiltImg);
    // la bustina
    {
      let pk = ic;
      if (typeof CART !== 'undefined' && CART.packet) {
        pk = CART.packet(id);
        const px = pk.getContext('2d');
        px.imageSmoothingEnabled = false;
        px.drawImage(ic, 8, 6, 16, 16);
      }
      ICON['s_' + id] = pk;
    }
  }
});

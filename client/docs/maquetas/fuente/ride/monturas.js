// ---- Monturas (tecla D): ficha del dragopavo, establo y cercado; y modo mercante con la tienda de otro mercante ----
// Razas, colores y capacidades reales (lang rides es: RI, RIA); el sprite 7002 se tiñe con pjDraw igual que los personajes.
// Estadísticas de las monturas, objetos del mercante y precios: de ejemplo.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtN = n => Math.round(n).toLocaleString('es');
  const chat = (g, html) => dispatchEvent(new CustomEvent('hud-chat', { detail: { g, html } }));
  const toast = html => { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };
  const icon = id => `<img src="win/it${id}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const RI = RIDES.ri, CAP = RIDES.cap;
  const sw = r => `<i class="rd-sw" style="background:linear-gradient(135deg,${RI[r].c[0] || '#C9B77A'} 0 50%,${RI[r].c[1] || RI[r].c[0] || '#8a6a3a'} 50% 100%)"></i>`;
  // Monturas de Aldebrand: r = raza (RI), sexo, nivel, xp %, energía, madurez, amor, resistencia, serenidad (-10000..10000), capacidades
  const M = [
    { id: 1, n: 'Trotapavo', r: 9, sex: 0, l: 34, xp: .46, en: [6420, 8000], mad: [100, 100], amor: [3400, 7500], res: [7500, 7500], ser: 1800, cap: [4, 2], fec: false, where: 'me', tired: 120 },
    { id: 2, n: 'Canela', r: 38, sex: 1, l: 12, xp: .2, en: [2100, 3600], mad: [5320, 8000], amor: [500, 7500], res: [800, 7500], ser: -4200, cap: [7], fec: false, where: 'park', act: 'Gana madurez (Dragobebedero)' },
    { id: 3, n: 'Turquesín', r: 15, sex: 0, l: 5, xp: .7, en: [900, 1800], mad: [8000, 8000], amor: [7500, 7500], res: [7500, 7500], ser: 200, cap: [], fec: true, where: 'park', act: 'Lista para reproducirse' },
    { id: 4, n: 'Doradilla', r: 18, sex: 1, l: 61, xp: .1, en: [9800, 12000], mad: [100, 100], amor: [7500, 7500], res: [7500, 7500], ser: 0, cap: [1, 9], fec: true, where: 'stable' },
    { id: 5, n: 'Bribón', r: 3, sex: 0, l: 1, xp: 0, en: [400, 1000], mad: [0, 1000], amor: [0, 7500], res: [0, 7500], ser: -9000, cap: [6], fec: false, where: 'stable' },
    { id: 6, n: 'Pelirrojo', r: 10, sex: 0, l: 22, xp: .55, en: [3000, 5000], mad: [100, 100], amor: [2000, 7500], res: [6000, 7500], ser: 5200, cap: [], fec: false, where: 'cert' }];
  let sel = 1, riding = false, give = 40;
  const mine = () => M.find(m => m.where === 'me');
  const bonus = m => [['Vitalidad', Math.round(m.l * 1.5)], ['Sabiduría', Math.round(m.l * .5)], ['Iniciativa', m.l * 5], ['Pods', m.l * 10 + 1000]];
  const bar = (lbl, [a, b], tip) => `<div class="rd-b" data-tip="<b>${lbl}</b><small>${tip}</small>"><span>${lbl}</span><i><i style="width:${Math.min(100, a / b * 100)}%"></i></i><b>${fmtN(a)} / ${fmtN(b)}</b></div>`;
  function draw(cv, m, dir = 7){ if (!window.pjDraw || !cv) return; window.pjDraw(cv, 7002, RI[m.r].c, dir).then(f => { cv.style.height = Math.round(f.h * (cv.dataset.h || 230) / 389) + 'px'; }).catch(() => {}); }

  // ---------- Ficha de la montura ----------
  function renderD(){
    const m = mine();
    if (!m) { DW.body.innerHTML = `<p class="of-empty">No tienes ninguna montura equipada.<br>Saca una del establo o del cercado.</p><div class="hv-foot"><button class="btn go" data-open-stable>Ir al establo</button></div>`; return; }
    const sp = (m.ser + 10000) / 200;
    DW.body.innerHTML = `<div class="rd">
      <div class="rd-left"><div class="rd-stage"><canvas id="rdCv" data-h="230"></canvas></div>
        <div class="rd-name"><b id="rdName">${esc(m.n)}</b><button class="hv-ib" data-ren aria-label="Renombrar" data-tip="<b>Renombrar</b>">✎</button></div>
        <small class="rd-sub">${esc(RI[m.r].n)} · ${m.sex ? 'hembra' : 'macho'}</small>
        <div class="rd-acts"><button class="btn go" data-ride>${riding ? 'Desmontar' : 'Montar'}</button><button class="btn sec" data-store>Al establo</button></div></div>
      <div class="rd-right"><div class="of-who"><h4>Nivel ${m.l} <span>de 100</span></h4><div class="of-xp"><i style="width:${m.xp * 100}%"></i><span>${Math.round(m.xp * 100)} % del nivel</span></div></div>
        <label class="rd-give"><span>Le das el <b id="rdGive">${give}</b> % de tu XP</span><input type="range" min="0" max="90" step="10" value="${give}" id="rdGiveR" aria-label="Porcentaje de XP para la montura"></label>
        ${bar('Energía', m.en, 'Baja al moverte montado. Se recupera en el cercado y con comida.')}
        ${bar('Madurez', m.mad, 'Sube en el dragobebedero del cercado')}
        ${bar('Amor', m.amor, 'Sube con el acariciador cuando la serenidad es positiva')}
        ${bar('Resistencia', m.res, 'Sube con el fulminador cuando la serenidad es negativa')}
        <div class="rd-ser" data-tip="<b>Serenidad: ${fmtN(m.ser)}</b><small>Agresiva por debajo de -2.000, serena por encima de 2.000</small>"><span>Serenidad</span><div class="rd-sbar"><i class="z1"></i><i class="z2"></i><i class="z3"></i><b style="left:${sp}%"></b></div><small><em>agresiva</em><em>equilibrada</em><em>serena</em></small></div>
        <div class="rd-row"><div><em>Cansancio</em>${m.tired || 0} / 240</div><div><em>Reproducción</em>${m.fec ? 'fecundable' : 'no fecundable'}</div><div><em>Pods</em>${fmtN(m.l * 10 + 1000)}</div></div>
        <h5>Capacidades</h5><div class="rd-caps">${m.cap.length ? m.cap.map(c => `<span class="of-chip" data-tip="<b>${esc(CAP[c].n)}</b><small>${esc(CAP[c].d)}</small>">${esc(CAP[c].n)}</span>`).join('') : '<small class="rd-sub">Sin capacidades</small>'}</div>
        <h5>Bonus al montarla</h5><div class="rd-caps">${bonus(m).map(([n, v]) => `<span class="of-chip">+${fmtN(v)} ${n}</span>`).join('')}</div></div></div>`;
    draw($('rdCv'), m);
  }
  const DW = window.gwMake('mont', 'Montura', 'D', 300, 36, 720, 560, renderD);
  DW.body.addEventListener('click', e => {
    const m = mine();
    if (e.target.closest('[data-ride]')) { riding = !riding; chat('info', riding ? `Montas a <b>${esc(m.n)}</b>. Ganas ${fmtN(m.l * 10 + 1000)} pods y sus bonus.` : `Bajas de <b>${esc(m.n)}</b>.`); return renderD(); }
    if (e.target.closest('[data-store]')) { m.where = 'stable'; riding = false; chat('info', `${esc(m.n)} vuelve al establo.`); renderD(); return window.gwRender('est'); }
    if (e.target.closest('[data-open-stable]')) return window.gwShow('est');
    if (e.target.closest('[data-ren]')) { const b = $('rdName'); b.contentEditable = 'true'; b.focus(); document.getSelection().selectAllChildren(b);
      const done = () => { b.contentEditable = 'false'; const v = b.textContent.trim().slice(0, 16); if (v && v !== m.n) { m.n = v; chat('info', `Tu montura se llama ahora <b>${esc(v)}</b>.`); } renderD(); };
      b.onblur = done; b.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); b.blur(); } ev.stopPropagation(); }; }
  });
  DW.body.addEventListener('input', e => { if (e.target.id === 'rdGiveR') { give = +e.target.value; $('rdGive').textContent = give; } });

  // ---------- Establo y cercado ----------
  const ZONES = [['stable', 'Establo', 'Monturas guardadas, sin cansancio'], ['park', 'Cercado de Astrub', '2 de 10 · objetos de crianza activos'], ['cert', 'Certificados', 'En tu inventario'], ['me', 'Equipada', '']];
  function renderE(){
    const s = M.find(m => m.id === sel) || M[0];
    const col = ([k, t, sub]) => k === 'me' ? '' : `<section class="es-col"><h5>${t} <small>${sub}</small></h5><div class="es-list">${M.filter(m => m.where === k).map(m => `<button class="es-m" data-sel="${m.id}" aria-pressed="${m.id === sel}">${sw(m.r)}<span class="fr-nm"><b>${esc(m.n)}</b><small>${m.sex ? '♀' : '♂'} · nivel ${m.l}${m.act ? ' · ' + esc(m.act) : ''}</small></span>${m.fec ? '<em class="es-fec">fecundable</em>' : ''}</button>`).join('') || '<p class="of-empty">Vacío</p>'}</div></section>`;
    EW.body.innerHTML = `<div class="es">${ZONES.map(col).join('')}
      <section class="es-det"><div class="rd-stage sm"><canvas id="esCv" data-h="150"></canvas></div><b>${esc(s.n)}</b><small>${esc(RI[s.r].n)} · ${s.sex ? 'hembra' : 'macho'} · nivel ${s.l}</small>
        <small>${s.where === 'me' ? 'La llevas equipada' : ZONES.find(z => z[0] === s.where)[1]}</small>
        <div class="es-acts">${s.where !== 'me' ? `<button class="of-btn" data-to="me">Equipar</button>` : ''}${s.where !== 'stable' ? `<button class="of-btn sec" data-to="stable">Al establo</button>` : ''}${s.where !== 'park' ? `<button class="of-btn sec" data-to="park">Al cercado</button>` : ''}${s.where !== 'cert' ? `<button class="of-btn sec" data-to="cert">Certificado</button>` : ''}</div>
        <div class="rd-caps">${s.cap.map(c => `<span class="of-chip" data-tip="<b>${esc(CAP[c].n)}</b><small>${esc(CAP[c].d)}</small>">${esc(CAP[c].n)}</span>`).join('')}</div></section></div>
      <p class="of-note">En el cercado, el dragobebedero da madurez, el acariciador amor (con serenidad positiva), el fulminador resistencia (con serenidad negativa) y los abrevaderos energía.</p>`;
    draw($('esCv'), s);
  }
  const EW = window.gwMake('est', 'Establo y cercado', '', 140, 30, 1000, 560, renderE);
  EW.body.addEventListener('click', e => {
    const s = e.target.closest('[data-sel]'); if (s) { sel = +s.dataset.sel; return renderE(); }
    const t = e.target.closest('[data-to]'); if (t) { const m = M.find(x => x.id === sel), to = t.dataset.to;
      if (to === 'park' && M.filter(x => x.where === 'park').length >= 10) return chat('error', 'El cercado está lleno.');
      if (to === 'me') { const cur = mine(); if (cur) cur.where = 'stable'; riding = false; }
      m.where = to; chat('info', `${esc(m.n)}: ${{ me: 'equipada', stable: 'al establo', park: 'al cercado', cert: 'convertida en certificado' }[to]}.`); renderE(); window.gwRender('mont'); }
  });

  // ---------- Modo mercante ----------
  const fmtTax = items => Math.max(1, Math.ceil(items.reduce((a, x) => a + x.p * x.q, 0) / 1000));
  const STALL = [{ id: 468, q: 100, p: 25 }, { id: 2446, q: 1, p: 52000 }];
  const bagOf = () => WIN.bag.filter(([id]) => !STALL.some(s => s.id === id));
  function renderMe(){
    MEW.body.innerHTML = `<div class="mc">
      <section><h5>Tu bolsa <small>clic para ponerlo en la tienda</small></h5><div class="tl-items mc-g">${bagOf().map(([id, q]) => `<button class="tl-it" data-add="${id}" data-q="${q}" data-tip="<b>${esc(WIN.items[id]?.n || '#' + id)}</b><small>Tienes ${q}</small>">${icon(id)}<b>${q}</b></button>`).join('')}</div></section>
      <section><h5>Tu tienda <small>${STALL.length} de ${Math.min(100, 5 + Math.floor(87 / 10))} huecos (5 + nivel / 10)</small></h5><div class="mc-list">${STALL.map((s, i) => `<div class="sh-r"><span class="of-ic">${icon(s.id)}</span><span class="fr-nm"><b>${esc(WIN.items[s.id]?.n || '#' + s.id)}</b><small>Cantidad ${s.q}</small></span>
          <input data-pr="${i}" inputmode="numeric" value="${s.p}" aria-label="Precio por unidad"><small class="mc-u">por unidad</small><button class="of-btn sec" data-rm="${i}">Quitar</button></div>`).join('') || '<p class="of-empty">Pon objetos a la venta desde la bolsa.</p>'}</div>
        <div class="mc-tax">Valor total: <b>${fmtN(STALL.reduce((a, x) => a + x.p * x.q, 0))}</b> kamas · Tasa de mercante: <b>${fmtN(fmtTax(STALL))}</b> kamas (el 0,1 % del valor, cada vez que activas el modo)</div></section></div>
      <div class="hv-foot"><small class="ex-note">Al activarlo te desconectas y tu personaje se queda en el mapa vendiendo. Lo que vendas te espera al volver.</small><button class="btn go" data-go ${STALL.length ? '' : 'disabled'}>Pasar a modo mercante</button></div>`;
  }
  const MEW = window.gwMake('merc', 'Modo mercante', '', 220, 40, 860, 540, renderMe);
  MEW.body.addEventListener('click', e => {
    const a = e.target.closest('[data-add]'); if (a) { STALL.push({ id: +a.dataset.add, q: +a.dataset.q, p: 100 }); return renderMe(); }
    const r = e.target.closest('[data-rm]'); if (r) { STALL.splice(+r.dataset.rm, 1); return renderMe(); }
    if (e.target.closest('[data-go]')) { const t = fmtTax(STALL); chat('info', `Pagas ${fmtN(t)} kamas de tasa. Aldebrand se queda vendiendo en Astrub (4, -19).`);
      toast('<b>Modo mercante activado</b><span>Te desconectas: tu personaje sigue en el mapa con su tienda</span>'); window.gwHide('merc'); }
  });
  MEW.body.addEventListener('change', e => { const i = e.target.dataset.pr; if (i != null) { STALL[+i].p = Math.max(1, +e.target.value || 1); renderMe(); } });
  // Tienda de otro mercante (Barbanegra)
  const OTHER = [{ id: 7243, q: 1, p: 145000 }, { id: 2018, q: 12, p: 380 }, { id: 312, q: 500, p: 9 }, { id: 441, q: 200, p: 14 }, { id: 1336, q: 40, p: 55 }];
  function renderO(){
    OW.body.innerHTML = `<div class="sh-list">${OTHER.map((s, i) => `<div class="sh-r"><span class="of-ic">${icon(s.id)}</span><span class="fr-nm"><b>${esc(WIN.items[s.id]?.n || '#' + s.id)}</b><small>Quedan ${s.q}</small></span>
        <b class="sh-p">${fmtN(s.p)} K</b><input data-q="${i}" inputmode="numeric" value="1" aria-label="Cantidad"><button class="of-btn" data-buy="${i}" ${s.q ? '' : 'disabled'}>Comprar</button></div>`).join('')}</div>
      <p class="of-note">Barbanegra está en modo mercante: no puede hablar ni bajar precios. Lo que compres pasa a tu bolsa al momento.</p>`;
  }
  const OW = window.gwMake('otro', 'Tienda de Barbanegra (mercante)', '', 380, 70, 560, 470, renderO);
  OW.body.addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (!b) return; const s = OTHER[+b.dataset.buy], q = Math.min(s.q, Math.max(1, +OW.body.querySelector(`[data-q="${b.dataset.buy}"]`).value || 1));
    s.q -= q; chat('info', `Compras <b>${q} × ${esc(WIN.items[s.id]?.n || '#' + s.id)}</b> a Barbanegra por ${fmtN(q * s.p)} kamas.`); renderO(); });

  // ---------- Pestaña #monturas ----------
  const ALL = ['mont', 'est', 'merc', 'otro'];
  function demo(k){ document.querySelectorAll('[data-rd]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rd === k)); }
  document.querySelectorAll('[data-rd]').forEach(b => b.onclick = () => { ALL.forEach(window.gwHide); window.gwShow(b.dataset.rd); demo(b.dataset.rd); });
  document.addEventListener('keydown', e => { if ($('scr-hud').hidden || e.target.closest('input,textarea,select,[contenteditable="true"]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 'd') { e.preventDefault(); DW.el.hidden ? window.gwShow('mont') : window.gwHide('mont'); } }, true);
  window.rdRoute = on => { $('navRd').hidden = !on; ALL.forEach(window.gwHide); if (on) { window.gwShow('mont'); demo('mont'); } };
})();

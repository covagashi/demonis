// ---- Comercio: mercadillo (HDV moderno del sprint 25, referencia Demonis/docs/screenshots/hdv-moderne.png), tienda de PNJ,
// banco e intercambio entre jugadores. Modelos, efectos, condiciones y precios medios reales (item_template, lang items/effects);
// ofertas, ventas e historial de ejemplo. Los filtros miran la referencia natural del modelo (máximo del rango), como en el sprint 25.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtN = n => Math.round(n).toLocaleString('es');
  const chat = (g, html) => dispatchEvent(new CustomEvent('hud-chat', { detail: { g, html } }));
  const toast = html => { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };
  const icon = id => `<img src="win/it${id}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let kamas = 84436;
  const setK = d => { kamas += d; document.querySelectorAll('.hd-who .k').forEach(e => { e.textContent = fmtN(kamas); }); };
  const nameOf = id => WIN.items[id]?.n || SHOP.shop.items.find(x => x.id === id)?.n || Object.values(SHOP.cats).flatMap(c => c.models).find(m => m.id === id)?.n || `#${id}`;
  const bag = new Map(WIN.bag.map(([id, q]) => [id, q]));
  const confirmBox = (html, ok) => { const d = document.createElement('div'); d.className = 'cm-confirm'; d.setAttribute('role', 'alertdialog');
    d.innerHTML = `<div>${html}<div class="cm-cbtn"><button class="btn sec" data-no>Cancelar</button><button class="btn go" data-yes>Aceptar</button></div></div>`; $('scr-hud').appendChild(d);
    d.querySelector('[data-yes]').focus(); d.onclick = e => { if (e.target.closest('[data-yes]')) { d.remove(); ok(); } else if (e.target.closest('[data-no]') || e.target === d) d.remove(); };
    d.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); d.remove(); } }; };

  // ================= Mercadillo =================
  const GROUPS = [['Características principales', [[118, 'Fuerza'], [119, 'Agilidad'], [123, 'Suerte'], [124, 'Sabiduría'], [125, 'Vitalidad'], [126, 'Inteligencia'], [111, 'PA'], [128, 'PM']]],
    ['Características secundarias', [[117, 'Alcance'], [115, 'Golpes críticos'], [112, 'Daños'], [138, '% de daños'], [178, 'Curaciones'], [182, 'Invocaciones'], [174, 'Iniciativa'], [176, 'Prospección'], [158, 'Pods']]],
    ['Daños', [[97, 'Daños tierra'], [98, 'Daños aire'], [99, 'Daños fuego'], [96, 'Daños agua'], [100, 'Daños neutrales'], [91, 'Robo agua'], [95, 'Robo neutral']]],
    ['Resistencias', [[210, '% res. tierra'], [211, '% res. agua'], [212, '% res. aire'], [213, '% res. fuego'], [214, '% res. neutral'], [240, 'Res. tierra'], [241, 'Res. agua'], [242, 'Res. aire'], [243, 'Res. fuego'], [244, 'Res. neutral']]]];
  const NAMEC = Object.fromEntries(GROUPS.flatMap(g => g[1]));
  const H = { cat: 9, lo: 1, hi: 200, q: '', crit: [], open: { 0: true }, sel: null, tab: 'fx', mode: 'buy', mine: [{ id: 468, n: 'Pan de Amakna', lot: 100, p: 2600, h: 31 }, { id: 2446, n: 'Gelocapa', lot: 1, p: 48000, h: 290 }], hist: null };
  const models = () => SHOP.cats[H.cat].models;
  const natural = (m, c) => Math.max(0, ...m.fx.filter(f => f.c === c).map(f => f.mx));
  const visible = () => models().filter(m => m.l >= H.lo && m.l <= H.hi && (!H.q || norm(m.n).includes(norm(H.q))) && H.crit.every(k => natural(m, k.c) >= (k.min || 0) && (k.max == null || natural(m, k.c) <= k.max)));
  function renderH(){
    if (H.mode === 'sell') return renderSell();
    const list = visible(); if (!list.find(m => m.id === H.sel)) H.sel = list[0]?.id ?? null;
    const m = list.find(x => x.id === H.sel) || models().find(x => x.id === H.sel);
    const sheet = !m ? '<div class="hv-sheet"><p class="of-empty">Ningún objeto cumple los filtros.<br>Prueba a quitar alguno o a cambiar el nivel.</p></div>' : `<div class="hv-sheet">
      <div class="hv-title"><b>${esc(m.n)}</b><span>Niv. ${m.l}</span></div>
      <div class="hv-card"><div class="hv-art">${icon(m.id)}<small>${m.pod} pods</small></div>
        <div class="hv-tabs">${[['fx', 'Efectos'], ['cond', 'Condiciones'], ['set', 'Panoplia']].map(([k, t]) => `<button data-ht="${k}" aria-selected="${H.tab === k}">${t}</button>`).join('')}
          <ul class="hv-fx">${H.tab === 'fx' ? m.fx.map(f => `<li class="${f.w ? 'w' : /^-|menos/.test(f.t) ? 'n' : ''}">${esc(f.t)}</li>`).join('') || '<li>Sin efectos</li>'
            : H.tab === 'cond' ? [`Nivel ${m.l} como mínimo`, ...m.cond].map(c => `<li>${esc(c)}</li>`).join('')
            : m.set ? `<li class="w">${esc(m.set.n)}</li>${m.set.items.map(s => `<li>${esc(s.n)}</li>`).join('')}` : '<li>No forma parte de ninguna panoplia</li>'}</ul></div></div>
      <div class="hv-off"><div class="hv-oh"><span></span><span>x1</span><span>x10</span><span>x100</span><span></span></div>
        ${m.offers.length ? m.offers.map((o, i) => `<div class="hv-or">${icon(m.id)}${[1, 10, 100].map(l => `<span class="${o.lot === l ? (i === 0 ? 'best' : '') : 'dash'}">${o.lot === l ? fmtN(o.p) : '-'}</span>`).join('')}<button class="of-btn" data-buy="${i}" ${o.p > kamas ? 'disabled title="No tienes kamas suficientes"' : ''}>Comprar</button></div>`).join('')
          : '<p class="of-empty">Ya no quedan ofertas de este objeto.</p>'}</div>
      <div class="hv-avg">Precio medio: <b>${fmtN(m.avg)}</b> kamas <small>por unidad, últimos 7 días</small></div></div>`;
    HW.body.innerHTML = `<div class="hv">
      <div class="hv-left"><div class="hv-head"><b>Objetos en venta</b><span>Niv.</span><input id="hvLo" inputmode="numeric" value="${H.lo}" aria-label="Nivel mínimo"><span>a</span><input id="hvHi" inputmode="numeric" value="${H.hi}" aria-label="Nivel máximo"></div>
        <label class="hv-cat"><span>Categoría</span><select id="hvCat">${Object.entries(SHOP.cats).map(([k, c]) => `<option value="${k}" ${+k === H.cat ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></label>
        <div class="hv-list" role="listbox" aria-label="Modelos">${list.map(x => `<button role="option" data-m="${x.id}" aria-selected="${x.id === H.sel}">${icon(x.id)}<b>${esc(x.n)}</b><small>${x.l}</small></button>`).join('') || '<p class="of-empty">Sin resultados</p>'}</div>
        <div class="hv-search"><input id="hvQ" placeholder="Buscar por nombre" value="${esc(H.q)}" aria-label="Buscar por nombre"><button class="hv-ib" data-reset data-tip="<b>Restablecer</b><small>Borra búsqueda y filtros, conserva la categoría</small>">↺</button></div>
        <div class="hv-groups">${GROUPS.map(([g, list], gi) => { const cs = H.crit.filter(k => list.some(([c]) => c === k.c));
          return `<div class="hv-g${H.open[gi] ? ' open' : ''}"><button class="hv-gh" data-g="${gi}">${H.open[gi] ? '−' : '+'} ${g}${cs.length ? ` <small>${cs.length}</small>` : ''}</button>
            ${H.open[gi] ? `<div class="hv-gb">${cs.map(k => `<div class="hv-crit"><span>${NAMEC[k.c]}</span><input data-min="${k.c}" inputmode="numeric" value="${k.min ?? ''}" placeholder="mín." aria-label="Mínimo de ${NAMEC[k.c]}"><input data-max="${k.c}" inputmode="numeric" value="${k.max ?? ''}" placeholder="máx." aria-label="Máximo de ${NAMEC[k.c]}"><button data-rm="${k.c}" aria-label="Quitar ${NAMEC[k.c]}">✕</button></div>${k.max != null && k.min != null && k.max < k.min ? '<small class="of-need">El máximo es menor que el mínimo</small>' : ''}`).join('')}
              <select data-add="${gi}" aria-label="Añadir un efecto"><option value="">+ Añadir un efecto</option>${list.filter(([c]) => !H.crit.some(k => k.c === c)).map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}</select></div>` : ''}</div>`; }).join('')}</div>
        <div class="hv-purse">Monedero: <b>${fmtN(kamas)}</b> kamas</div></div>${sheet}</div>
      <div class="hv-foot"><button class="btn go" data-mode="sell">Modo venta</button><button class="btn sec" data-stats ${m ? '' : 'disabled'}>Estadísticas</button></div>`;
  }
  function renderSell(){
    const tax = p => Math.max(1, Math.round(p * .02));
    HW.body.innerHTML = `<div class="hv hv-sellm">
      <div class="hv-left"><div class="hv-head"><b>Tu bolsa</b><small>Clic para ponerlo a la venta</small></div>
        <div class="hv-list">${[...bag].filter(([, q]) => q > 0).map(([id, q]) => `<button data-sel="${id}" aria-selected="${H.sellId === id}">${icon(id)}<b>${esc(nameOf(id))}</b><small>x${q}</small></button>`).join('')}</div></div>
      <div class="hv-sheet">${H.sellId ? (() => { const q = bag.get(H.sellId), lots = [1, 10, 100].filter(l => l <= q); const avg = Object.values(SHOP.cats).flatMap(c => c.models).find(x => x.id === H.sellId)?.avg || 1000;
          return `<div class="hv-title"><b>${esc(nameOf(H.sellId))}</b><span>tienes ${q}</span></div><div class="hv-put">
          <label>Lote<select id="hvLot">${lots.map(l => `<option value="${l}">x${l}</option>`).join('')}</select></label>
          <label>Precio del lote<input id="hvPrice" inputmode="numeric" value="${avg * lots[0]}"></label>
          <p>Precio medio: <b>${fmtN(avg)}</b> por unidad · Tasa de venta: <b id="hvTax">${fmtN(tax(avg * lots[0]))}</b> kamas (2 %), se paga al poner el objeto</p>
          <button class="btn go" data-put>Poner a la venta</button></div>`; })() : '<p class="of-empty">Elige un objeto de tu bolsa.</p>'}
        <h5 class="hv-h5">Tus objetos en venta (${H.mine.length} de 40) <small>se retiran solos a las 336 h</small></h5>
        <div class="hv-mine">${H.mine.map((o, i) => `<div class="hv-mr">${icon(o.id)}<span class="fr-nm"><b>${esc(o.n)}</b><small>Lote x${o.lot} · quedan ${o.h} h</small></span><b>${fmtN(o.p)}</b><button class="of-btn sec" data-take="${i}">Retirar</button></div>`).join('') || '<p class="of-empty">No tienes nada a la venta.</p>'}</div></div></div>
      <div class="hv-foot"><button class="btn go" data-mode="buy">Modo compra</button><button class="btn sec" data-hist>Mis ventas</button></div>`;
  }
  const HW = window.gwMake('hdv', 'Mercadillo de Astrub (nivel máximo 200)', '', 120, 20, 1040, 620, renderH);
  HW.body.addEventListener('click', e => {
    const t = (s) => e.target.closest(s);
    if (t('[data-m]')) { H.sel = +t('[data-m]').dataset.m; H.tab = 'fx'; const st = HW.body.querySelector('.hv-list').scrollTop; renderH(); HW.body.querySelector('.hv-list').scrollTop = st; return; }
    if (t('[data-ht]')) { H.tab = t('[data-ht]').dataset.ht; return renderH(); }
    if (t('[data-g]')) { const g = +t('[data-g]').dataset.g; H.open[g] = !H.open[g]; return renderH(); }
    if (t('[data-rm]')) { H.crit = H.crit.filter(k => k.c !== +t('[data-rm]').dataset.rm); return renderH(); }
    if (t('[data-reset]')) { H.q = ''; H.crit = []; H.lo = 1; H.hi = 200; return renderH(); }
    if (t('[data-mode]')) { H.mode = t('[data-mode]').dataset.mode; return renderH(); }
    if (t('[data-sel]')) { H.sellId = +t('[data-sel]').dataset.sel; return renderH(); }
    if (t('[data-buy]')) { const m = models().find(x => x.id === H.sel), o = m.offers[+t('[data-buy]').dataset.buy];
      return confirmBox(`<b>¿Comprar ${o.lot > 1 ? `${o.lot} × ` : ''}${esc(m.n)}?</b><span>Por ${fmtN(o.p)} kamas. Te quedarán ${fmtN(kamas - o.p)}.</span>`, () => {
        setK(-o.p); m.offers.splice(m.offers.indexOf(o), 1); bag.set(m.id, (bag.get(m.id) || 0) + o.lot); chat('info', `Has comprado <b>${o.lot > 1 ? o.lot + ' × ' : ''}${esc(m.n)}</b> por ${fmtN(o.p)} kamas.`); renderH(); }); }
    if (t('[data-put]')) { const lot = +$('hvLot').value, p = +$('hvPrice').value || 0, tx = Math.max(1, Math.round(p * .02));
      if (p <= 0) return chat('error', 'Pon un precio mayor que cero.'); if (tx > kamas) return chat('error', 'No tienes kamas para pagar la tasa.');
      setK(-tx); bag.set(H.sellId, bag.get(H.sellId) - lot); H.mine.unshift({ id: H.sellId, n: nameOf(H.sellId), lot, p, h: 336 }); chat('info', `Pones a la venta <b>${lot} × ${esc(nameOf(H.sellId))}</b> por ${fmtN(p)} kamas (tasa ${fmtN(tx)}).`);
      if (!bag.get(H.sellId)) H.sellId = null; return renderH(); }
    if (t('[data-take]')) { const o = H.mine.splice(+t('[data-take]').dataset.take, 1)[0]; bag.set(o.id, (bag.get(o.id) || 0) + o.lot); chat('info', `Retiras ${o.lot} × ${esc(o.n)} del mercadillo. La tasa no se devuelve.`); return renderH(); }
    if (t('[data-stats]')) return stats(models().find(x => x.id === H.sel));
    if (t('[data-hist]')) return stats(null);
  });
  HW.body.addEventListener('change', e => {
    if (e.target.id === 'hvCat') { H.cat = +e.target.value; H.sel = null; return renderH(); }
    const a = e.target.dataset.add; if (a != null && e.target.value) { H.crit.push({ c: +e.target.value, min: 1 }); return renderH(); }
    if (e.target.id === 'hvLo' || e.target.id === 'hvHi') { H.lo = Math.max(1, +$('hvLo').value || 1); H.hi = Math.min(200, +$('hvHi').value || 200); return renderH(); }
    const mn = e.target.dataset.min, mx = e.target.dataset.max;
    if (mn || mx) { const k = H.crit.find(x => x.c === +(mn || mx)); const v = e.target.value === '' ? null : +e.target.value; if (mn) k.min = v; else k.max = v; return renderH(); }
  });
  HW.body.addEventListener('input', e => {
    if (e.target.id === 'hvQ') { H.q = e.target.value; const pos = e.target.selectionStart; renderH(); const i = $('hvQ'); i.focus(); i.setSelectionRange(pos, pos); }
    if (e.target.id === 'hvPrice') $('hvTax').textContent = fmtN(Math.max(1, Math.round((+e.target.value || 0) * .02)));
  });
  // Estadísticas (YHM) e historial «Mis ventas» (YHV), con datos de ejemplo
  let SW = null;
  function stats(m){
    const days = 7, base = m ? m.avg : 0, seed = m ? m.id : 7;
    const pts = Array.from({ length: days }, (_, i) => { const r = Math.sin(seed * 9.1 + i * 1.7) * .5 + .5; return { u: m ? 1 + Math.round(r * 9) : 0, p: m ? Math.round(base * (.85 + r * .3)) : 0 }; });
    SW.body.innerHTML = m ? `<div class="hv-stat"><div class="hv-title"><b>${esc(m.n)}</b><span>últimos ${days} días</span></div>
      <svg viewBox="0 0 520 190" class="hv-chart" role="img" aria-label="Precio medio y unidades vendidas por día">
        ${pts.map((p, i) => `<rect x="${30 + i * 70}" y="${170 - p.u * 14}" width="40" height="${p.u * 14}" rx="4" fill="#D2CEAE" stroke="#90866F"/><text x="${50 + i * 70}" y="186" text-anchor="middle" font-size="10" fill="#6B6352">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'][i]}</text>`).join('')}
        <polyline fill="none" stroke="#EF6B27" stroke-width="3" points="${pts.map((p, i) => `${50 + i * 70},${150 - (p.p / base - .85) / .3 * 120}`).join(' ')}"/>
        ${pts.map((p, i) => `<circle cx="${50 + i * 70}" cy="${150 - (p.p / base - .85) / .3 * 120}" r="4" fill="#fff" stroke="#EF6B27" stroke-width="2"><title>${fmtN(p.p)} kamas · ${p.u} vendidos</title></circle>`).join('')}</svg>
      <div class="hv-leg"><span><i style="background:#EF6B27"></i>Precio medio por unidad</span><span><i style="background:#D2CEAE"></i>Unidades vendidas</span></div>
      <div class="of-chips"><span class="of-chip">Vendidos: ${pts.reduce((a, p) => a + p.u, 0)}</span><span class="of-chip">Mínimo: ${fmtN(Math.min(...pts.map(p => p.p)))}</span><span class="of-chip">Máximo: ${fmtN(Math.max(...pts.map(p => p.p)))}</span><span class="of-chip">Origen: jugadores y mercadillo automático</span></div></div>`
      : `<div class="hv-stat"><div class="hv-title"><b>Mis ventas</b><span>página 1</span></div><div class="hv-mine">${[['Pan de Amakna', 100, 2450, 'hoy 11:02'], ['Botas de Sentencia', 1, 61200, 'ayer 22:40'], ['Pan de Amakna', 100, 2500, 'ayer 18:13'], ['Hierro', 10, 380, '17-10 09:55'], ['Gelocapa', 1, 45500, '16-10 21:30']]
        .map(([n, q, k, d]) => `<div class="hv-mr"><span class="fr-nm"><b>${q} × ${esc(n)}</b><small>${d}</small></span><b>+${fmtN(k)}</b></div>`).join('')}</div></div>`;
    SW.el.querySelector('.gw-h').firstChild.textContent = m ? 'Estadísticas ' : 'Mis ventas ';
    window.gwHide('hstat'); window.gwShow('hstat');
  }
  SW = window.gwMake('hstat', 'Estadísticas', '', 620, 120, 560, 380, () => {});

  // ================= Tienda de PNJ =================
  let T = { tab: 'buy', q: {} };
  function renderT(){
    const S = SHOP.shop;
    TW.body.innerHTML = `${`<div class="of-tabs" role="tablist">${[['buy', 'Comprar'], ['sell', 'Vender']].map(([k, n]) => `<button role="tab" data-tt="${k}" aria-selected="${T.tab === k}">${n}</button>`).join('')}</div>`}
      <div class="sh-list">${T.tab === 'buy' ? S.items.map(x => `<div class="sh-r"><span class="of-ic">${icon(x.id)}</span><span class="fr-nm"><b>${esc(x.n)}</b><small>${esc(x.t)} · nivel ${x.l}</small></span>
          <b class="sh-p">${fmtN(x.p)} K</b><input data-q="${x.id}" inputmode="numeric" value="${T.q[x.id] || 1}" aria-label="Cantidad"><button class="of-btn" data-b="${x.id}">Comprar</button></div>`).join('')
        : [...bag].filter(([, q]) => q > 0).map(([id, q]) => { const p = Math.max(1, Math.round((Object.values(SHOP.cats).flatMap(c => c.models).find(m => m.id === id)?.avg || (WIN.items[id]?.l || 1) * 40) / 10));
          return `<div class="sh-r"><span class="of-ic">${icon(id)}</span><span class="fr-nm"><b>${esc(nameOf(id))}</b><small>Tienes ${q}</small></span><b class="sh-p">${fmtN(p)} K</b><input data-q="${id}" inputmode="numeric" value="1" aria-label="Cantidad"><button class="of-btn sec" data-s="${id}" data-p="${p}">Vender</button></div>`; }).join('')}</div>
      <div class="hv-purse">${T.tab === 'sell' ? 'El PNJ paga la décima parte del precio medio · ' : ''}Monedero: <b>${fmtN(kamas)}</b> kamas</div>`;
  }
  const TW = window.gwMake('tienda', `Tienda de ${SHOP.shop.npc}`, '', 360, 60, 560, 520, renderT);
  TW.body.addEventListener('click', e => {
    const tt = e.target.closest('[data-tt]'); if (tt) { T.tab = tt.dataset.tt; return renderT(); }
    const b = e.target.closest('[data-b]'); if (b) { const x = SHOP.shop.items.find(i => i.id === +b.dataset.b), q = Math.max(1, +TW.body.querySelector(`[data-q="${x.id}"]`).value || 1), c = x.p * q;
      if (c > kamas) return chat('error', `No tienes kamas suficientes: cuesta ${fmtN(c)}.`); setK(-c); bag.set(x.id, (bag.get(x.id) || 0) + q); chat('info', `Has comprado <b>${q} × ${esc(x.n)}</b> por ${fmtN(c)} kamas.`); return renderT(); }
    const s = e.target.closest('[data-s]'); if (s) { const id = +s.dataset.s, q = Math.min(bag.get(id), Math.max(1, +TW.body.querySelector(`[data-q="${id}"]`).value || 1)), c = +s.dataset.p * q;
      setK(c); bag.set(id, bag.get(id) - q); chat('info', `Has vendido <b>${q} × ${esc(nameOf(id))}</b> por ${fmtN(c)} kamas.`); return renderT(); }
  });

  // ================= Banco =================
  const bank = new Map(SHOP.bank.map(([id, q]) => [id, q])); let bankK = 1250000;
  function renderB(){
    const cost = [...bank.values()].filter(q => q > 0).length;
    const grid = (m, side) => [...m].filter(([, q]) => q > 0).map(([id, q]) => `<button class="tl-it" data-mv="${side}:${id}" data-tip="<b>${esc(nameOf(id))}</b><small>Clic: mover uno · Mayús + clic: mover todos</small>">${icon(id)}<b>${q}</b></button>`).join('');
    BW.body.innerHTML = `<div class="bk"><section><h5>Banco <small>${cost} objetos distintos</small></h5><div class="tl-items bk-g">${grid(bank, 'b')}</div>
        <div class="bk-k"><span>Kamas en el banco</span><b>${fmtN(bankK)}</b><input id="bkK" inputmode="numeric" placeholder="cantidad" aria-label="Kamas a mover"><button data-kk="out">Sacar</button></div></section>
      <section><h5>Tu bolsa</h5><div class="tl-items bk-g">${grid(bag, 'p')}</div>
        <div class="bk-k"><span>Kamas en la bolsa</span><b>${fmtN(kamas)}</b><button data-kk="in">Guardar</button></div></section></div>
      <p class="of-note">Abrir el banco cuesta 1 kama por cada objeto distinto guardado (hoy: ${cost} kamas). Arrastrar también funciona en el juego; aquí basta con un clic.</p>`;
  }
  const BW = window.gwMake('banco', 'Banco', '', 230, 40, 820, 560, renderB);
  BW.body.addEventListener('click', e => {
    const m = e.target.closest('[data-mv]'); if (m) { const [side, id] = m.dataset.mv.split(':'); const from = side === 'b' ? bank : bag, to = side === 'b' ? bag : bank, k = +id, n = e.shiftKey ? from.get(k) : 1;
      from.set(k, from.get(k) - n); to.set(k, (to.get(k) || 0) + n); return renderB(); }
    const kk = e.target.closest('[data-kk]'); if (kk) { const v = Math.max(0, +$('bkK')?.value || 0); const n = v || (kk.dataset.kk === 'out' ? bankK : kamas);
      if (kk.dataset.kk === 'out') { const x = Math.min(n, bankK); bankK -= x; setK(x); } else { const x = Math.min(n, kamas); bankK += x; setK(-x); } renderB(); }
  });

  // ================= Intercambio entre jugadores =================
  const X = { mine: new Map(), mineK: 0, his: new Map([[2470, 1]]), hisK: 15000, ok: [false, false], lock: 0 };
  function renderX(){
    const side = (m, k, me) => `<div class="tl-items ex-g">${[...m].filter(([, q]) => q > 0).map(([id, q]) => `<button class="tl-it" ${me ? `data-xo="${id}"` : ''} data-tip="<b>${esc(nameOf(id))}</b>${me ? '<small>Clic: quitar</small>' : ''}">${icon(id)}<b>${q}</b></button>`).join('')}</div><div class="bk-k"><span>Kamas</span>${me ? `<input id="exK" inputmode="numeric" value="${k}" aria-label="Kamas que ofreces">` : `<b>${fmtN(k)}</b>`}</div>`;
    const wait = X.lock > Date.now();
    XW.body.innerHTML = `<div class="ex"><section class="${X.ok[0] ? 'ok' : ''}"><h5>Tú${X.ok[0] ? ' · listo' : ''}</h5>${side(X.mine, X.mineK, true)}</section>
        <section class="${X.ok[1] ? 'ok' : ''}"><h5>Erasmia${X.ok[1] ? ' · lista' : ''}</h5>${side(X.his, X.hisK, false)}</section>
        <section class="ex-bag"><h5>Tu bolsa</h5><div class="tl-items">${[...bag].filter(([id, q]) => q - (X.mine.get(id) || 0) > 0).map(([id, q]) => `<button class="tl-it" data-xi="${id}" data-tip="<b>${esc(nameOf(id))}</b><small>Clic: ofrecer uno</small>">${icon(id)}<b>${q - (X.mine.get(id) || 0)}</b></button>`).join('')}</div></section></div>
      <div class="hv-foot"><small class="ex-note">${wait ? 'La oferta ha cambiado: espera 3 segundos antes de validar.' : 'Cuando los dos validéis, el intercambio se hace.'}</small><button class="btn sec" data-xc>Cancelar</button><button class="btn go" data-xv ${wait || X.ok[0] ? 'disabled' : ''}>Validar</button></div>`;
  }
  const changed = () => { X.ok = [false, false]; X.lock = Date.now() + 3000; renderX(); setTimeout(() => { if (!XW.el.hidden) renderX(); }, 3050); };
  const XW = window.gwMake('inter', 'Intercambio con Erasmia', '', 260, 60, 780, 500, renderX);
  XW.body.addEventListener('click', e => {
    const i = e.target.closest('[data-xi]'); if (i) { const id = +i.dataset.xi; if ((X.mine.get(id) || 0) < bag.get(id)) { X.mine.set(id, (X.mine.get(id) || 0) + 1); changed(); } return; }
    const o = e.target.closest('[data-xo]'); if (o) { const id = +o.dataset.xo; X.mine.set(id, X.mine.get(id) - 1); return changed(); }
    if (e.target.closest('[data-xc]')) { window.gwHide('inter'); return chat('info', 'Intercambio cancelado.'); }
    if (e.target.closest('[data-xv]')) { X.ok[0] = true; renderX(); setTimeout(() => { X.ok[1] = true; renderX(); setTimeout(() => {
      X.mine.forEach((q, id) => bag.set(id, bag.get(id) - q)); X.his.forEach((q, id) => bag.set(id, (bag.get(id) || 0) + q)); setK(X.hisK - X.mineK);
      chat('info', `Intercambio con <b>Erasmia</b> terminado: recibes ${[...X.his].map(([id, q]) => `${q} × ${esc(nameOf(id))}`).join(', ')} y ${fmtN(X.hisK)} kamas.`);
      toast('<b>Intercambio hecho</b><span>Revisa tu inventario</span>'); window.gwHide('inter'); X.mine = new Map(); X.mineK = 0; X.ok = [false, false]; }, 700); }, 900); }
  });
  XW.body.addEventListener('change', e => { if (e.target.id === 'exK') { X.mineK = Math.max(0, Math.min(kamas, +e.target.value || 0)); changed(); } });

  // ================= Pestaña #comercio =================
  const ALL = ['hdv', 'hstat', 'tienda', 'banco', 'inter'];
  function demo(k){ document.querySelectorAll('[data-cm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cm === k)); }
  document.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => { ALL.forEach(window.gwHide); if (b.dataset.cm === 'sell') { H.mode = 'sell'; window.gwShow('hdv'); } else { if (b.dataset.cm === 'hdv') H.mode = 'buy'; window.gwShow(b.dataset.cm); } demo(b.dataset.cm); });
  window.cmRoute = on => { $('navCm').hidden = !on; ALL.forEach(window.gwHide); if (on) { H.mode = 'buy'; window.gwShow('hdv'); demo('hdv'); } };
})();

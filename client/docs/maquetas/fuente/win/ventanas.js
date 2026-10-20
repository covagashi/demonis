// ---- Ventanas del juego: ficha, inventario y hechizos (datos de WIN: lang es del cliente y dump de item_template) ----
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtN = n => n.toLocaleString('es');
  const LEVEL = 87, NAME = 'Aldebrand';
  const chat = (g, html) => dispatchEvent(new CustomEvent('hud-chat', { detail: { g, html } }));
  const toast = html => { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2000); };
  const hexc = n => '#' + n.toString(16).padStart(6, '0');

  // ---------- Gestor de ventanas ----------
  const host = $('scr-hud');
  const wins = {};
  let zTop = null;
  function mkWin(key, title, kbd, x, y, w, h){
    const el = document.createElement('section'); el.className = 'gw'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title);
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    el.innerHTML = `<header class="gw-h">${title}<kbd>${kbd}</kbd><button class="x" aria-label="Cerrar ${title}">✕</button></header><div class="gw-b"></div>`;
    host.appendChild(el);
    el.querySelector('.x').onclick = () => close(key);
    el.addEventListener('pointerdown', () => focusWin(key));
    // Arrastrar por la cabecera, dentro del lienzo de 1280x800
    const hd = el.querySelector('.gw-h');
    hd.addEventListener('pointerdown', e => {
      if (e.target.closest('.x')) return;
      const s = $('stage').getBoundingClientRect().width / 1280; const sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
      hd.setPointerCapture(e.pointerId);
      const mv = ev => { el.style.left = Math.max(-w + 80, Math.min(1280 - 80, ox + (ev.clientX - sx) / s)) + 'px'; el.style.top = Math.max(0, Math.min(800 - 40, oy + (ev.clientY - sy) / s)) + 'px'; };
      const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); };
      hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up);
    });
    wins[key] = { el, body: el.querySelector('.gw-b'), home: [x, y] };
    return wins[key];
  }
  function focusWin(key){ Object.entries(wins).forEach(([k, w]) => w.el.classList.toggle('top', k === key)); zTop = key; }
  function open(key){ const w = wins[key]; if (w.el.hidden) { w.el.hidden = false; RENDER[key](); } focusWin(key); w.el.querySelector('.x').focus({ preventScroll: true }); }
  function close(key){ wins[key].el.hidden = true; const vis = Object.keys(wins).filter(k => !wins[k].el.hidden); if (vis.length) focusWin(vis[vis.length - 1]); }
  const toggle = key => wins[key].el.hidden || zTop !== key ? open(key) : close(key);
  const BY_NAME = { Ficha: 'ficha', Inventario: 'inv', Hechizos: 'hech', Oficios: 'ofi' };
  // Otros módulos (oficios) registran aquí sus ventanas: misma cabecera, arrastre, foco y Escape
  window.gwMake = (key, title, kbd, x, y, w, h, render) => { RENDER[key] = render; return mkWin(key, title, kbd, x, y, w, h); };
  window.gwShow = key => open(key); window.gwHide = key => close(key); window.gwRender = key => { if (!wins[key].el.hidden) RENDER[key](); };
  window.gwOpen = n => { const k = BY_NAME[n]; if (!k || !wins[k]) return false; toggle(k); return true; };
  window.gwOpenAll = () => { Object.keys(wins).forEach(close); ['ficha', 'inv'].forEach(k => { const w = wins[k]; w.el.style.left = w.home[0] + 'px'; w.el.style.top = w.home[1] + 'px'; open(k); }); };
  document.addEventListener('keydown', e => {
    if (host.hidden || e.target.closest('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = { c: 'ficha', i: 'inv', s: 'hech', j: 'ofi' }[e.key.toLowerCase()];
    if (k && wins[k]) { e.preventDefault(); toggle(k); }
    else if (e.key === 'Escape' && zTop && !wins[zTop].el.hidden && !document.querySelector('.ctx')) close(zTop);
  });
  document.querySelectorAll('[data-gw]').forEach(b => b.onclick = () => open(b.dataset.gw));
  addEventListener('hashchange', () => { if (location.hash === '#juego') Object.keys(wins).forEach(k => { wins[k].el.hidden = true; }); });

  // ---------- Personaje: base, equipo, panoplias y totales ----------
  const STATS = [['str', 'Fuerza', '#8B5A2B', 10], ['vit', 'Vitalidad', '#C8372B', 11], ['wis', 'Sabiduría', '#7A4FA0', 12], ['cha', 'Suerte', '#2F6DB0', 13], ['agi', 'Agilidad', '#3E9B3A', 14], ['int', 'Inteligencia', '#E0662A', 15]];
  // Costes de capital del Yopuka (lang classes, b10..b15): [desde, puntos de capital por punto]
  const COST = { 10: [[0, 1], [100, 2], [200, 3], [300, 4], [400, 5]], 11: [[0, 1]], 12: [[0, 3]], 13: [[0, 1], [20, 2], [40, 3], [60, 4], [80, 5]], 14: [[0, 1], [20, 2], [40, 3], [60, 4], [80, 5]], 15: [[0, 1], [20, 2], [40, 3], [60, 4], [80, 5]] };
  const costAt = (id, base) => COST[id].filter(t => base >= t[0]).pop()[1];
  const pj = { base: { str: 200, vit: 105, wis: 0, cha: 0, agi: 0, int: 0 }, capital: 25, kamas: 84436 };
  // efecto -> [estadística, signo]
  const FX = { 118: ['str', 1], 157: ['str', -1], 125: ['vit', 1], 153: ['vit', -1], 124: ['wis', 1], 156: ['wis', -1], 123: ['cha', 1], 152: ['cha', -1], 119: ['agi', 1], 154: ['agi', -1],
    126: ['int', 1], 155: ['int', -1], 111: ['pa', 1], 128: ['pm', 1], 117: ['po', 1], 116: ['po', -1], 115: ['crit', 1], 112: ['dmg', 1], 138: ['pdmg', 1], 182: ['inv', 1],
    174: ['ini', 1], 176: ['pp', 1], 158: ['pods', 1], 178: ['heal', 1], 225: ['trap', 1], 226: ['ptrap', 1],
    210: ['r%e', 1], 211: ['r%w', 1], 212: ['r%a', 1], 213: ['r%f', 1], 214: ['r%n', 1], 240: ['rfe', 1], 241: ['rfw', 1], 242: ['rfa', 1], 243: ['rff', 1], 244: ['rfn', 1] };
  const equip = { ...WIN.equip };
  let bag = WIN.bag.map(([id, q]) => ({ id, q }));
  const item = id => WIN.items[id];
  function setCount(){ const c = {}; Object.values(equip).forEach(id => { const s = item(id).set; if (s) c[s] = (c[s] || 0) + 1; }); return c; }
  const setBonus = (s, n) => n >= 2 ? (WIN.sets[s].b[n - 2] || []) : [];
  function totals(){
    const t = {}; const addFx = ([c, v]) => { const m = FX[c]; if (m) t[m[0]] = (t[m[0]] || 0) + m[1] * v; };
    Object.values(equip).forEach(id => item(id).fx.forEach(addFx));
    Object.entries(setCount()).forEach(([s, n]) => setBonus(s, n).forEach(addFx));
    const g = k => t[k] || 0; const tot = k => pj.base[k] + g(k);
    const r = { gear: t, tot, hpMax: 55 + 5 * (LEVEL - 1) + tot('vit'), pa: 6 + g('pa'), pm: 3 + g('pm'), po: g('po'), crit: g('crit'), dmg: g('dmg'), pdmg: g('pdmg'), inv: 1 + g('inv'),
      ini: Math.max(0, tot('str') + tot('int') + tot('cha') + tot('agi')) + g('ini'), pp: 100 + Math.floor(tot('cha') / 10) + g('pp'), podsMax: 1000 + 5 * tot('str') + g('pods') };
    r.pods = bag.reduce((s, b) => s + item(b.id).pod * b.q, 0) + Object.values(equip).reduce((s, id) => s + item(id).pod, 0);
    return r;
  }
  window.pjTotals = () => totals();
  window.gwBagQty = id => bag.filter(b => b.id === id).reduce((s, b) => s + b.q, 0);
  function changed(){
    const t = totals();
    dispatchEvent(new CustomEvent('pj-stats', { detail: { hpMax: t.hpMax, pa: t.pa, pm: t.pm, pods: t.pods, podsMax: t.podsMax } }));
    Object.keys(wins).forEach(k => { if (!wins[k].el.hidden) RENDER[k](); });
  }

  // Texto de un efecto con la plantilla del lang de efectos
  function fxText(c, a, b){
    let d = WIN.eff[c] || `Efecto ${c}`; const range = b != null && b > a;
    d = d.replace(/\{~1~2([^}]*)\}/, range ? '$1' : '').replace('#1', a).replace('#2', range ? b : '').replace('#3', a);
    return d.replace(/\{[^}]*\}/g, '').trim();
  }

  // ---------- Ficha ----------
  let fcTab = 'car';
  const ICO = {
    vida: '<svg viewBox="0 0 20 20"><path d="M10 17C3 12 2 8 4 5.5 6 3 9 4 10 6c1-2 4-3 6-.5 2 2.5 1 6.5-6 11.5z" fill="#C8372B" stroke="#5c140c" stroke-width="1.2"/></svg>',
    pa: '<svg viewBox="0 0 44 44"><path d="M22 2l5.6 12.6 13.7 1.4-10.3 9.2 3 13.5L22 31.7 10 38.7l3-13.5L2.7 16l13.7-1.4z" fill="#0066FF" stroke="#0a2f6e" stroke-width="3"/></svg>',
    pm: '<svg viewBox="0 0 44 44"><path d="M10 4h14v18l12 6c4 2 5 5 5 8v4H6V22z" fill="#3E9B3A" stroke="#1b4d18" stroke-width="3"/></svg>',
    ini: '<svg viewBox="0 0 20 20"><path d="M11 1L4 11h5l-1 8 7-10h-5z" fill="#E09230" stroke="#47382D" stroke-width="1"/></svg>',
    pp: '<svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5.5" fill="#fffdf3" stroke="#47382D" stroke-width="2"/><path d="M12.5 12.5L18 18" stroke="#47382D" stroke-width="2.5" stroke-linecap="round"/></svg>',
    po: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="#47382D" stroke-width="1.6"/><circle cx="10" cy="10" r="4.5" fill="none" stroke="#EF6B27" stroke-width="1.6"/><circle cx="10" cy="10" r="1.6" fill="#47382D"/></svg>'
  };
  function renderFicha(){
    const t = totals(); const b = wins.ficha.body; const xp = [2154330, 1948000, 2300000];
    const cell = (ic, n, v, tip) => `<div class="fc-cell" data-tip="${tip}">${ICO[ic]}${n}<b>${v}</b></div>`;
    let h = `<div class="fc-head"><div class="fc-pic" style="background-image:url(${IMG['80']})"></div><div><b>${NAME}</b><span>Yopuka · nivel ${LEVEL} · sin alineación</span>
      <div class="fc-xp" data-tip="<b>Experiencia</b><br>${fmtN(xp[0])} / ${fmtN(xp[2])}"><i style="width:${(xp[0] - xp[1]) / (xp[2] - xp[1]) * 100}%"></i></div></div></div>
      <div class="gtabs" role="tablist"><button role="tab" data-ft="car" aria-selected="${fcTab === 'car'}">Características</button><button role="tab" data-ft="res" aria-selected="${fcTab === 'res'}">Resistencias</button></div>`;
    if (fcTab === 'car') {
      h += `<div class="fc-grid">${cell('vida', 'Vida', fmtN(t.hpMax), '<b>Vida máxima</b><small>55 + 5 por nivel + vitalidad</small>')}${cell('ini', 'Iniciativa', fmtN(t.ini), '<b>Iniciativa</b><small>Suma de fuerza, inteligencia, suerte y agilidad más la del equipo</small>')}
        ${cell('pa', 'PA', t.pa, '<b>Puntos de acción</b><small>6 de base hasta el nivel 100</small>')}${cell('pp', 'Prospección', t.pp, '<b>Prospección</b><small>100 + suerte / 10 + equipo</small>')}
        ${cell('pm', 'PM', t.pm, '<b>Puntos de movimiento</b>')}${cell('po', 'Alcance', (t.po >= 0 ? '+' : '') + t.po, '<b>Alcance adicional</b><small>Críticos +' + t.crit + ' · daños +' + t.dmg + ' · ' + t.pdmg + ' % daños · ' + t.inv + ' invocaciones</small>')}</div><div class="fc-stats">`;
      STATS.forEach(([k, n, c, id]) => {
        const base = pj.base[k], bon = t.gear[k] || 0, cost = costAt(id, base);
        h += `<div class="fc-row" data-tip="<b>${n}: ${base} de base</b><small>Subir 1 punto cuesta ${cost} de capital${cost > 1 ? ' (a partir de ' + COST[id].filter(x => base >= x[0]).pop()[0] + ')' : ''}</small>"><i style="--c:${c}"></i><span>${n}</span>
          <em class="tt">${base + bon}</em><span class="bn ${bon < 0 ? 'neg' : ''}">${bon ? (bon > 0 ? '+' : '') + bon : ''}</span>
          <button class="fc-plus" data-up="${k}" aria-label="Subir ${n} (cuesta ${cost})" ${pj.capital < cost ? 'disabled' : ''}>+</button></div>`;
      });
      h += `</div><div class="fc-cap"><span>Capital para repartir</span><b>${pj.capital}</b></div>`;
    } else {
      const E = [['Neutral', 'n', '#8a8478'], ['Tierra', 'e', '#8B5A2B'], ['Fuego', 'f', '#C8372B'], ['Agua', 'w', '#2F6DB0'], ['Aire', 'a', '#3E9B3A']];
      h += `<table class="fc-res"><tr><th>Elemento</th><th>%</th><th>Fija</th></tr>${E.map(([n, k, c]) => `<tr><td><i style="--c:${c}"></i>${n}</td><td>${t.gear['r%' + k] || 0} %</td><td>${t.gear['rf' + k] || 0}</td></tr>`).join('')}</table>`;
      const sc = setCount();
      h += `<div class="fc-sets">${Object.entries(sc).map(([s, n]) => `<b>${WIN.sets[s].n}</b> · ${n} / ${WIN.sets[s].items.length} piezas: ${setBonus(s, n).map(([c, v]) => fxText(c, v)).join(', ') || 'sin bonus todavía'}`).join('<br>') || 'Ninguna panoplia equipada.'}</div>`;
    }
    b.innerHTML = h;
  }
  const RENDER = { ficha: renderFicha };
  mkWin('ficha', 'Ficha', 'C', 8, 16, 372, 596);
  wins.ficha.body.addEventListener('click', e => {
    const tb = e.target.closest('[data-ft]'); if (tb) { fcTab = tb.dataset.ft; return renderFicha(); }
    const up = e.target.closest('[data-up]'); if (!up) return;
    const k = up.dataset.up; const id = STATS.find(s => s[0] === k)[3]; const c = costAt(id, pj.base[k]);
    if (pj.capital < c) return; pj.capital -= c; pj.base[k]++; changed();
    wins.ficha.body.querySelector(`[data-up="${k}"]`)?.focus({ preventScroll: true });
  });

  // ---------- Inventario ----------
  // Huecos del muñeco: clave, etiqueta, supertipo del lang (I.t[..].t), posición
  const SLOTS = [['hat', 'Sombrero', 10, 10, 10], ['amu', 'Amuleto', 1, 10, 70], ['ring1', 'Anillo', 3, 10, 130], ['belt', 'Cinturón', 4, 10, 190], ['boots', 'Botas', 5, 10, 250],
    ['cape', 'Capa', 11, 204, 10], ['weapon', 'Arma', 2, 204, 70], ['ring2', 'Anillo', 3, 204, 130], ['shield', 'Escudo', 7, 204, 190], ['pet', 'Mascota', 12, 204, 250],
    ...[1, 2, 3, 4, 5, 6].map(n => ['d' + n, 'Dofus', 13, 8 + (n - 1) * 43, 326])];
  const EQUIPABLE = new Set([1, 2, 3, 4, 5, 7, 10, 11, 12, 13]);
  const CATS = [['all', 'Todo', () => true], ['eq', 'Equipo', st => EQUIPABLE.has(st)], ['use', 'Varios', st => st === 6], ['res', 'Recursos', st => st === 9], ['quest', 'Búsqueda', st => st === 14]];
  let ivCat = 'all', ivSel = null, ivQ = '';   // ivSel: {bag: índice} o {slot: clave}
  const slotOk = (id, s) => {
    const it = item(id); const def = SLOTS.find(x => x[0] === s);
    if (!def || def[2] !== it.st) return 'Ese objeto no va en ese hueco';
    if (it.l > LEVEL) return `Necesitas nivel ${it.l}`;
    const twin = def[2] === 3 ? ['ring1', 'ring2'] : def[2] === 13 ? SLOTS.filter(x => x[2] === 13).map(x => x[0]) : [];
    if (twin.some(o => o !== s && equip[o] === id)) return 'No puedes llevar dos veces el mismo objeto';
    return '';
  };
  function doEquip(bi, s){
    const id = bag[bi].id; const it = item(id);
    if (!s) { const cands = SLOTS.filter(x => x[2] === it.st).map(x => x[0]); s = cands.find(c => !equip[c] && !slotOk(id, c)) || cands.find(c => !slotOk(id, c)); }
    const err = s ? slotOk(id, s) : 'No se puede equipar';
    if (err) { flash(s, err); return false; }
    const old = equip[s]; equip[s] = id;
    if (bag[bi].q > 1) bag[bi].q--; else bag.splice(bi, 1);
    if (old) bag.unshift({ id: old, q: 1 });
    ivSel = { slot: s }; changed(); return true;
  }
  function doUnequip(s){ const id = equip[s]; if (!id) return; delete equip[s]; bag.unshift({ id, q: 1 }); ivSel = { bag: 0 }; changed(); }
  function doUse(bi){
    const b = bag[bi]; const it = item(b.id);
    if (b.id === 8922) { pj.kamas += 250; chat('info', 'Abres la Bolsa de kamas: ganas 250 kamas.'); }
    else if (b.id === 548) toast('<b>Pócima de Recuerdo</b><span>Vuelves a tu punto de guardado</span>');
    else if (it.t === 'Pan' || it.t === 'Pócima') dispatchEvent(new CustomEvent('hud-heal', { detail: { 283: 60, 282: 160, 468: 25, 528: 90 }[b.id] || 40 }));
    else chat('info', `Usas ${esc(it.n)}.`);
    if (--b.q <= 0) { bag.splice(bi, 1); ivSel = null; } changed();
  }
  function flash(s, msg){
    const el = s && wins.inv.body.querySelector(`[data-slot="${s}"]`); if (el) { el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); }
    chat('error', esc(msg) + '.');
  }
  function detail(){
    let id = null, where = '';
    if (ivSel && ivSel.slot) { id = equip[ivSel.slot]; where = 'slot'; } else if (ivSel && bag[ivSel.bag]) { id = bag[ivSel.bag].id; where = 'bag'; }
    if (!id) return '<div class="none">Toca un objeto para ver sus efectos.<br><br>Doble clic: equipar, quitar o usar.<br>Arrastra al muñeco para equipar, a la cuadrícula para quitar y a la barra de accesos para atajos.</div>';
    const it = item(id); const pos = s => !/^-/.test(s);
    let h = `<div class="top"><div class="ic"><img src="win/it${id}.webp" alt=""></div><div><h4>${esc(it.n)}</h4><small>${esc(it.t)} · <span class="${it.l > LEVEL ? 'req-bad' : ''}">nivel ${it.l}</span> · ${it.pod} pods</small></div></div>`;
    const lines = [...(it.wd || []).map(([c, a, b]) => `<li class="w">${esc(fxText(c, a, b))}</li>`), ...it.fx.map(([c, v]) => { const s = fxText(c, v); return `<li class="${pos(s) ? 'p' : 'n'}">${esc(s)}</li>`; })];
    if (lines.length) h += `<ul class="fx">${lines.join('')}</ul>`;
    if (it.set) {
      const S = WIN.sets[it.set]; const n = setCount()[it.set] || 0;
      h += `<div class="set"><b>${S.n}</b> (${n} / ${S.items.length})<br>${S.items.map(i => `<span class="${Object.values(equip).includes(i) ? 'on' : ''}">${esc(item(i) ? item(i).n : WIN.items[i]?.n || i)}</span>`).join(', ')}
        <br>${n >= 2 ? 'Bonus: ' + setBonus(it.set, n).map(([c, v]) => esc(fxText(c, v))).join(', ') : 'Equipa 2 piezas para activar el bonus'}</div>`;
    }
    if (it.d) h += `<p>${esc(it.d)}</p>`;
    const act = where === 'slot' ? '<button data-act="off">Quitar</button>' : EQUIPABLE.has(it.st) ? '<button class="go" data-act="on">Equipar</button>' : it.st === 6 ? '<button class="go" data-act="use">Usar</button>' : '';
    return h + `<div class="acts">${act}<button data-act="link" title="Escribe el nombre del objeto en el chat">Al chat</button></div>`;
  }
  function renderInv(){
    const t = totals(); const b = wins.inv.body; const focus = document.activeElement && b.contains(document.activeElement) ? document.activeElement.dataset : null;
    const doll = SLOTS.map(([k, n, , x, y]) => { const id = equip[k]; const it = id && item(id); const d = k[0] === 'd' && k.length === 2;
      return `<button class="eq${d ? ' dofus' : ''}${ivSel && ivSel.slot === k ? ' sel' : ''}" style="left:${x}px;top:${y}px" data-slot="${k}" ${id ? 'draggable="true"' : ''} aria-label="${n}${it ? ': ' + esc(it.n) : ', vacío'}"
        data-tip="<b>${it ? esc(it.n) : n}</b><small>${it ? esc(it.t) + ' · nivel ' + it.l : 'Hueco vacío'}</small>">${it ? `<img src="win/it${id}.webp" alt="">` : `<span class="lab">${n}</span>`}</button>`; }).join('');
    const cat = CATS.find(c => c[0] === ivCat); const q = ivQ.trim().toLowerCase();
    const cells = bag.map((x, i) => [x, i]).filter(([x]) => cat[2](item(x.id).st) && (!q || item(x.id).n.toLowerCase().includes(q)));
    let grid = cells.map(([x, i]) => { const it = item(x.id); return `<button class="ivc${ivSel && ivSel.bag === i ? ' sel' : ''}" draggable="true" data-bag="${i}" aria-label="${esc(it.n)}, ${x.q}"
      data-tip="<b>${esc(it.n)}</b><small>${esc(it.t)} · nivel ${it.l}${x.q > 1 ? ' · ' + fmtN(x.q) + ' unidades' : ''}</small>"><img src="win/it${x.id}.webp" alt="">${x.q > 1 ? `<span class="q">${fmtN(x.q)}</span>` : ''}</button>`; }).join('');
    for (let k = cells.length; k < 36; k++) grid += '<div class="ivc empty"></div>';
    const counts = Object.fromEntries(CATS.map(c => [c[0], bag.filter(x => c[2](item(x.id).st)).length]));
    b.innerHTML = `<div class="iv"><div class="iv-doll" id="ivDoll"><span class="shadow"></span><canvas id="ivPj" width="10" height="10" aria-hidden="true"></canvas>${doll}
      <div class="iv-set">${Object.entries(setCount()).map(([k, n]) => `<b>${WIN.sets[k].n}</b> ${n} / ${WIN.sets[k].items.length}`).join('<br>') || 'Sin panoplias'}</div></div>
      <div class="iv-mid"><div class="gtabs" role="tablist">${CATS.map(([k, n]) => `<button role="tab" data-cat="${k}" aria-selected="${k === ivCat}" data-tip="<b>${n}</b><small>${counts[k]} ${counts[k] === 1 ? 'casilla' : 'casillas'}</small>">${n}</button>`).join('')}</div>
        <div class="iv-tools"><input id="ivFind" placeholder="Buscar en el inventario" aria-label="Buscar en el inventario" value="${esc(ivQ)}"></div>
        <div class="iv-grid" id="ivGrid">${grid}</div>
        <div class="iv-foot"><div class="iv-pods" data-tip="<b>Pods</b><small>1.000 + 5 por punto de fuerza + equipo. Por encima del máximo no puedes moverte.</small>"><b>Pods</b><span class="bar${t.pods > t.podsMax ? ' full' : ''}"><i style="width:${Math.min(100, t.pods / t.podsMax * 100)}%"></i></span><span>${fmtN(t.pods)} / ${fmtN(t.podsMax)}</span></div>
          <div class="iv-kamas"><span>Kamas</span><b>${fmtN(pj.kamas)}</b></div></div></div>
      <div class="iv-det" id="ivDet">${detail()}</div></div>`;
    window.pjDraw && pjDraw($('ivPj'), 80, ['#5a3a22', null, '#2f6db0'], 7).then(f => { $('ivPj').style.height = Math.round(230 * f.h / 372) + 'px'; }).catch(() => {});
    if (focus) { const sel = focus.slot ? `[data-slot="${focus.slot}"]` : focus.bag ? `[data-bag="${focus.bag}"]` : focus.cat ? `[data-cat="${focus.cat}"]` : null; if (sel) b.querySelector(sel)?.focus({ preventScroll: true }); else if (document.activeElement === document.body && ivQ) $('ivFind')?.focus(); }
  }
  RENDER.inv = renderInv;
  mkWin('inv', 'Inventario', 'I', 388, 40, 884, 540);
  const ib = wins.inv.body;
  ib.addEventListener('click', e => {
    const c = e.target.closest('[data-cat]'); if (c) { ivCat = c.dataset.cat; return renderInv(); }
    // Seleccionar sin repintar la ventana: si no, el segundo clic cae en otro nodo y no hay doble clic
    const s = e.target.closest('[data-slot]'), g = e.target.closest('[data-bag]');
    if (s || g) { ivSel = s ? (equip[s.dataset.slot] ? { slot: s.dataset.slot } : null) : { bag: +g.dataset.bag };
      ib.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); if (ivSel) (s || g).classList.add('sel'); $('ivDet').innerHTML = detail(); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const k = a.dataset.act;
    if (k === 'on') doEquip(ivSel.bag); else if (k === 'off') doUnequip(ivSel.slot); else if (k === 'use') doUse(ivSel.bag);
    else if (k === 'link') { const id = ivSel.slot ? equip[ivSel.slot] : bag[ivSel.bag].id; const inp = $('hdIn'); inp.value = (inp.value ? inp.value + ' ' : '') + `[${item(id).n}]`; inp.focus({ preventScroll: true }); }
  });
  ib.addEventListener('dblclick', e => {
    const s = e.target.closest('[data-slot]'); if (s) return doUnequip(s.dataset.slot);
    const g = e.target.closest('[data-bag]'); if (!g) return; const i = +g.dataset.bag; const st = item(bag[i].id).st;
    if (EQUIPABLE.has(st)) doEquip(i); else if (st === 6) doUse(i);
  });
  ib.addEventListener('input', e => { if (e.target.id === 'ivFind') { ivQ = e.target.value; const pos = e.target.selectionStart; renderInv(); const f = $('ivFind'); f.focus(); f.setSelectionRange(pos, pos); } });
  // Arrastrar: cuadrícula -> hueco (equipar), hueco -> cuadrícula (quitar), hueco -> hueco (mover anillos y dofus), cualquiera -> barra de accesos
  let dragFrom = null;
  ib.addEventListener('dragstart', e => {
    const s = e.target.closest('[data-slot]'), g = e.target.closest('[data-bag]'); if (!s && !g) return;
    dragFrom = s ? { slot: s.dataset.slot } : { bag: +g.dataset.bag }; const id = s ? equip[s.dataset.slot] : bag[+g.dataset.bag].id;
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-pippop-item', String(id)); e.dataTransfer.setData('text/plain', item(id).n);
    const st = item(id).st; ib.querySelectorAll('[data-slot]').forEach(x => { if (SLOTS.find(d => d[0] === x.dataset.slot)[2] === st && !slotOk(id, x.dataset.slot)) x.classList.add('ok'); });
    if (s) $('ivGrid').classList.add('ok');
    document.querySelector('.hd-tip').hidden = true;
  });
  ib.addEventListener('dragend', () => { dragFrom = null; ib.querySelectorAll('.ok').forEach(x => x.classList.remove('ok')); });
  ib.addEventListener('dragover', e => { if (!dragFrom) return; if (e.target.closest('[data-slot]') || (dragFrom.slot && e.target.closest('#ivGrid'))) e.preventDefault(); });
  ib.addEventListener('drop', e => {
    if (!dragFrom) return; e.preventDefault(); const s = e.target.closest('[data-slot]'); const from = dragFrom; dragFrom = null;
    if (s && from.bag != null) return doEquip(from.bag, s.dataset.slot);
    if (s && from.slot) { const a = from.slot, b2 = s.dataset.slot; if (a === b2) return; const id = equip[a]; const err = slotOk(id, b2) || (equip[b2] && slotOk(equip[b2], a));
      if (err) return flash(b2, err); [equip[a], equip[b2]] = [equip[b2], equip[a]]; if (!equip[a]) delete equip[a]; ivSel = { slot: b2 }; return changed(); }
    if (from.slot && e.target.closest('#ivGrid')) doUnequip(from.slot);
  });

  // ---------- Hechizos ----------
  const SPL = WIN.spells; const LV = WIN.lv; let spPts = 5, spSel = 158, spView = null;
  const icoBg = s => `background:radial-gradient(circle at 40% 35%,${hexc(s.c[1])},${hexc(s.c[0])})`;
  const ico = (s, big) => `<span class="ico" style="${icoBg(s)}">${s.id === 1908 ? '' : `<img src="hud/sp${s.id}.webp" alt="">`}</span>`;
  function renderHech(){
    const b = wins.hech.body; const s = SPL.find(x => x.id === spSel); const have = LV[s.id] || 0; const view = spView || Math.max(1, have);
    const L = s.levels[view - 1];
    const rows = SPL.map(x => { const lv = LV[x.id] || 0; return `<button class="spr${lv ? '' : ' locked'}" role="option" aria-selected="${x.id === spSel}" data-sp="${x.id}" ${lv ? 'draggable="true"' : ''}>
      ${ico(x)}<span><b>${esc(x.n)}</b><small>${lv ? 'Nivel ' + lv + ' · ' + x.levels[lv - 1].pa + ' PA' : 'Se aprende a nivel ' + x.learn}</small></span>
      <span class="pips" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map(n => `<i class="${n <= lv ? 'on' : ''}"></i>`).join('')}</span><span></span></button>`; }).join('');
    const cost = have; const need = have < 6 && s.levels[have] ? s.levels[have].need : 0;
    const why = !have ? `Se aprende a nivel ${s.learn}` : have >= 6 ? 'Nivel máximo' : need > LEVEL ? `El nivel ${have + 1} pide nivel ${need}` : spPts < cost ? `Necesitas ${cost} puntos` : '';
    const range = L.r[0] === L.r[1] ? L.r[1] : `${L.r[0]} a ${L.r[1]}`;
    b.innerHTML = `<div class="sbk"><div class="sp-list"><div class="sp-rows" role="listbox" aria-label="Hechizos del Yopuka">${rows}</div>
        <div class="sp-pts" data-tip="<b>Puntos de hechizo</b><small>Uno por nivel. Subir del nivel N al N+1 cuesta N puntos.</small>"><span>Puntos de hechizo</span><b>${spPts}</b></div></div>
      <div class="sp-det"><div class="top">${ico(s, true)}<div><h4>${esc(s.n)}</h4><small>${have ? 'Lo tienes a nivel ' + have : 'Se aprende a nivel ' + s.learn}</small></div></div>
        <p>${esc(s.d)}</p>
        <div class="sp-lv" role="group" aria-label="Ver nivel">${s.levels.map((_, i) => `<button data-view="${i + 1}" aria-pressed="${i + 1 === view}" class="${i < have ? 'have' : 'lock'}">${i + 1}</button>`).join('')}</div>
        <div class="sp-kv"><div>Coste<b>${L.pa} PA</b></div><div>Alcance<b>${range}${L.boost ? '' : ' (fijo)'}</b></div><div>Crítico<b>${L.cc ? '1/' + L.cc : 'no'}</b></div>
          <div>Fallo<b>${L.ec ? '1/' + L.ec : 'no'}</b></div><div>Por turno<b>${L.turn || 'sin límite'}</b></div><div>Línea de visión<b>${L.los ? 'sí' : 'no'}${L.line ? ', en línea' : ''}</b></div></div>
        <div class="sp-fx"><h5>Efectos</h5><ul>${L.fx.map(f => `<li>${esc(f)}</li>`).join('') || '<li>Sin efectos directos</li>'}</ul>
          ${L.cfx.length ? `<h5>Golpe crítico</h5><ul class="crit">${L.cfx.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>
        <div class="sp-acts"><button class="btn go" data-boost ${why ? 'disabled' : ''} ${why ? `title="${why}"` : ''}>${have && have < 6 ? `Subir a nivel ${have + 1}` : have ? 'Nivel máximo' : 'Bloqueado'}</button>
          <button class="btn sec" data-tobar ${have ? '' : 'disabled'}>A la barra</button></div>
        ${have && have < 6 ? `<small style="color:${why ? 'var(--danger)' : 'var(--muted)'};font-size:11px;font-weight:700">${why || `Cuesta ${cost} ${cost === 1 ? 'punto' : 'puntos'} de hechizo`}</small>` : ''}</div></div>`;
  }
  RENDER.hech = renderHech;
  mkWin('hech', 'Hechizos', 'S', 260, 26, 760, 600);
  const hb = wins.hech.body;
  hb.addEventListener('click', e => {
    const r = e.target.closest('[data-sp]'); if (r) { const top = hb.querySelector('.sp-rows').scrollTop; spSel = +r.dataset.sp; spView = null; renderHech(); hb.querySelector('.sp-rows').scrollTop = top; hb.querySelector(`[data-sp="${spSel}"]`).focus({ preventScroll: true }); return; }
    const v = e.target.closest('[data-view]'); if (v) { const top = hb.querySelector('.sp-rows').scrollTop; spView = +v.dataset.view; renderHech(); hb.querySelector('.sp-rows').scrollTop = top; return; }
    const top = () => hb.querySelector('.sp-rows').scrollTop;
    if (e.target.closest('[data-boost]')) { const s = SPL.find(x => x.id === spSel); const t0 = top(); spPts -= LV[s.id]; LV[s.id]++; spView = null; chat('info', `${esc(s.n)} sube a nivel ${LV[s.id]}.`); renderHech(); hb.querySelector('.sp-rows').scrollTop = t0; dispatchEvent(new Event('hud-bar')); }
    if (e.target.closest('[data-tobar]')) { const s = SPL.find(x => x.id === spSel); const p = window.hudBarAdd ? hudBarAdd(s.id) : -1;
      chat(p > 0 ? 'info' : 'error', p > 0 ? `${esc(s.n)} colocado en el hueco ${p} de la barra.` : p === 0 ? `${esc(s.n)} ya está en la barra.` : 'La barra de hechizos está llena.'); }
  });
  hb.addEventListener('dragstart', e => { const r = e.target.closest('[data-sp]'); if (!r) return; e.dataTransfer.setData('application/x-pippop-spell', r.dataset.sp); e.dataTransfer.setData('text/plain', r.querySelector('b').textContent); e.dataTransfer.effectAllowed = 'copy'; });
  hb.addEventListener('keydown', e => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d === undefined || !e.target.closest('[data-sp]')) return; e.preventDefault();
    const i = SPL.findIndex(x => x.id === spSel); const n = SPL[Math.max(0, Math.min(SPL.length - 1, i + d))]; const t0 = hb.querySelector('.sp-rows').scrollTop;
    spSel = n.id; spView = null; renderHech(); const el = hb.querySelector(`[data-sp="${spSel}"]`); hb.querySelector('.sp-rows').scrollTop = t0; el.focus(); el.scrollIntoView({ block: 'nearest' });
  });

  changed();
})();

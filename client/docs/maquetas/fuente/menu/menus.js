// ---- Menús del HUD: Misiones (Q), Mapa del mundo (M), Amigos (F), Gremio (G) y Opciones (O) ----
// Datos reales: misiones del dump (quest_data, quest_etapes) con textos del lang quests es; mapa con las casillas
// exteriores del lang maps (x, y, subzona, zona); rangos de gremio del lang ranks. Jugadores y gremio, de ejemplo.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtN = n => n.toLocaleString('es');
  const chat = (g, html) => dispatchEvent(new CustomEvent('hud-chat', { detail: { g, html } }));
  const toast = html => { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };
  const CLS = { 1: 'Feca', 2: 'Osamodas', 3: 'Anutrof', 4: 'Sram', 5: 'Xelor', 6: 'Zurcarák', 7: 'Aniripsa', 8: 'Yopuka', 9: 'Ocra', 10: 'Sadida', 11: 'Sacrógrito', 12: 'Pandawa' };
  const face = (cls, sex) => `<i class="mn-face" style="background-image:url(${IMG[`${cls * 10 + sex}`] || IMG[`${cls * 10}`]})"></i>`;
  const ME = { x: 4, y: -19 };
  const tabs = (list, cur, attr) => `<div class="of-tabs" role="tablist">${list.map(([k, t, n]) => `<button role="tab" ${attr}="${k}" aria-selected="${k === cur}">${t}${n != null ? ` <small>${n}</small>` : ''}</button>`).join('')}</div>`;
  const keyOpen = {};
  const make = (key, title, kbd, x, y, w, h, render) => { keyOpen[kbd.toLowerCase()] = key; return window.gwMake(key, title, kbd, x, y, w, h, render); };

  // ================= Misiones =================
  // Progreso de ejemplo: [etapa actual, objetivos hechos] para las que siguen en curso
  const PROG = { 194: [1, 1], 231: [0, 2], 470: [0, 7], 184: [0, 1], 193: [0, 0], 182: [0, 0], 245: [0, 1] };
  const done = new Set([172, 185, 188, 190, 198, 34]);
  let qTab = 'cur', qSel = 194;
  function renderQ(){
    const list = QUESTS.filter(q => qTab === 'cur' ? !done.has(q.id) : done.has(q.id));
    if (!list.find(q => q.id === qSel)) qSel = list[0]?.id;
    const q = QUESTS.find(x => x.id === qSel);
    const nCur = QUESTS.filter(x => !done.has(x.id)).length;
    let det = '<p class="of-empty">No hay ninguna misión aquí.</p>';
    if (q) {
      const fin = done.has(q.id), [si, oi] = fin ? [q.steps.length - 1, q.objs.length] : PROG[q.id] || [0, 0], st = q.steps[Math.min(si, q.steps.length - 1)];
      const pct = Math.round((fin ? 1 : oi / q.objs.length) * 100);
      det = `<div class="qs-det"><h4>${esc(q.n)}</h4><div class="qs-bar"><i style="width:${pct}%"></i><span>${fin ? 'Terminada' : `${oi} de ${q.objs.length} objetivos`}</span></div>
        ${q.steps.length > 1 ? `<div class="qs-steps">${q.steps.map((s, i) => `<span class="${i < si || fin ? 'ok' : i === si ? 'now' : ''}">${i + 1}. ${esc(s.n)}</span>`).join('')}</div>` : ''}
        <h5>${fin ? 'Última etapa' : 'Etapa actual'}: ${esc(st.n)}</h5><p>${esc(st.d.replace(/\{[^:}]*::([^}]*)\}/g, '$1'))}</p>
        <h5>Objetivos</h5><ul class="qs-obj">${q.objs.map((o, i) => { const ok = fin || i < oi; return `<li class="${ok ? 'ok' : i === oi ? 'now' : ''}"><i>${ok ? '✓' : ''}</i><span>${esc(o.t)}</span>${o.xy && !ok ? `<button class="qs-pin" data-pin="${o.xy}" data-tip="<b>Ver en el mapa</b><small>Posición ${o.xy.join(', ')}</small>">${o.xy.join(', ')}</button>` : ''}</li>`; }).join('')}</ul>
        <h5>Recompensa de la etapa</h5><div class="qs-rew">${st.xp ? `<span><b>${fmtN(st.xp)}</b> XP</span>` : ''}${st.k ? `<span><b>${fmtN(st.k)}</b> kamas</span>` : ''}${!st.xp && !st.k ? '<span>Objetos o acceso</span>' : ''}</div></div>`;
    }
    QW.body.innerHTML = `${tabs([['cur', 'En curso', nCur], ['fin', 'Terminadas', done.size]], qTab, 'data-qt')}
      <div class="qs"><div class="qs-list" role="listbox" aria-label="Misiones">${list.map(x => { const p = done.has(x.id) ? 1 : (PROG[x.id]?.[1] || 0) / x.objs.length;
        return `<button role="option" aria-selected="${x.id === qSel}" data-q="${x.id}"><b>${esc(x.n)}</b><small>${done.has(x.id) ? 'Terminada' : esc(x.steps[PROG[x.id]?.[0] || 0].n)}</small><i class="bar"><i style="width:${Math.round(p * 100)}%"></i></i></button>`; }).join('')}</div>${det}</div>`;
  }
  const QW = make('mis', 'Misiones', 'Q', 200, 30, 820, 580, renderQ);
  QW.body.addEventListener('click', e => {
    const t = e.target.closest('[data-qt]'); if (t) { qTab = t.dataset.qt; return renderQ(); }
    const q = e.target.closest('[data-q]'); if (q) { qSel = +q.dataset.q; return renderQ(); }
    const p = e.target.closest('[data-pin]'); if (p) { const [x, y] = p.dataset.pin.split(',').map(Number); mapGo(x, y, QUESTS.find(z => z.id === qSel).n); }
  });

  // ================= Mapa del mundo =================
  const CELL = 14; let mx = 0, my = 0, zoom = .75, pin = null, hov = null, layers = { me: true, quests: true, names: true };
  const C = Object.entries(WORLD.cells).map(([k, s]) => { const [x, y] = k.split(',').map(Number); return { x, y, s, a: WORLD.sa[s][1] }; });
  const BX = [Math.min(...C.map(c => c.x)), Math.max(...C.map(c => c.x))], BY = [Math.min(...C.map(c => c.y)), Math.max(...C.map(c => c.y))];
  const AREAS = [...new Set(C.map(c => c.a))];
  const HUES = ['#C9B77A', '#A9C47E', '#8FB76E', '#DDB287', '#C79B6E', '#B5C98A', '#D9C58A', '#BFA3C2', '#9DBB7A', '#E3BD8A', '#B7AE74', '#CFAE92', '#A3B86F', '#D6B680', '#C1CF8F', '#C79F84', '#9FC08F', '#DCC896', '#B8A86E', '#C7AFCB', '#AFC28A', '#E0C08F', '#B4C08A'];
  const col = a => HUES[AREAS.indexOf(a) % HUES.length];
  const AC = {}; C.forEach(c => { const t = AC[c.a] || (AC[c.a] = { x: 0, y: 0, n: 0 }); t.x += c.x; t.y += c.y; t.n++; });
  const qPins = () => QUESTS.filter(q => !done.has(q.id)).flatMap(q => q.objs.filter(o => o.xy).map(o => ({ x: o.xy[0], y: o.xy[1], q: q.n })));
  let cv, ctx;
  function renderMap(){
    MW.body.innerHTML = `<div class="wm"><canvas id="wmCv" width="776" height="474" aria-label="Mapa de Amakna"></canvas>
      <div class="wm-side"><div class="wm-here"><small>Estás en</small><b>Astrub (Ciudad de Astrub)</b><span>4, -19</span></div>
        <div class="wm-hov" id="wmHov"><small>Pasa el ratón por el mapa</small></div>
        <h5>Capas</h5>${[['me', 'Mi posición'], ['quests', 'Misiones en curso'], ['names', 'Nombres de zona']].map(([k, t]) => `<label class="wm-l"><input type="checkbox" data-ly="${k}" ${layers[k] ? 'checked' : ''}> ${t}</label>`).join('')}
        <h5>Ir a</h5><div class="wm-go"><input id="wmX" inputmode="numeric" value="${ME.x}" aria-label="Coordenada x"><input id="wmY" inputmode="numeric" value="${ME.y}" aria-label="Coordenada y"><button data-go>Ir</button></div>
        <div class="wm-zoom"><button data-z="-1" aria-label="Alejar">−</button><span>${Math.round(zoom * 100)} %</span><button data-z="1" aria-label="Acercar">+</button><button data-me>Centrar en mí</button></div>
        <p class="note">Arrastra para moverte, rueda para el zoom. Doble clic: marca una posición.</p></div></div>`;
    cv = $('wmCv'); ctx = cv.getContext('2d'); if (!renderMap.once) { renderMap.once = 1; center(ME.x, ME.y); } draw(); hook();
  }
  function center(x, y){ mx = cv.width / 2 - (x - BX[0] + .5) * CELL * zoom; my = cv.height / 2 - (y - BY[0] + .5) * CELL * zoom; }
  const sx = x => mx + (x - BX[0]) * CELL * zoom, sy = y => my + (y - BY[0]) * CELL * zoom;
  function draw(){
    const z = CELL * zoom; ctx.fillStyle = '#4F7C93'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#ffffff14'; for (let i = 0; i < cv.height; i += 9) ctx.fillRect((i * 7) % 40, i, cv.width, 1);
    C.forEach(c => { const x = sx(c.x), y = sy(c.y); if (x < -z || y < -z || x > cv.width || y > cv.height) return; ctx.fillStyle = col(c.a); ctx.fillRect(x, y, z + .5, z + .5); });
    if (zoom >= 1) { ctx.strokeStyle = '#47382D22'; ctx.lineWidth = 1; C.forEach(c => { const x = sx(c.x), y = sy(c.y); if (x < -z || y < -z || x > cv.width || y > cv.height) return; ctx.strokeRect(x + .5, y + .5, z - 1, z - 1); }); }
    // bordes de zona
    ctx.strokeStyle = '#47382D'; ctx.lineWidth = 1.5; const at = {}; C.forEach(c => { at[c.x + ',' + c.y] = c.a; });
    C.forEach(c => { const x = sx(c.x), y = sy(c.y); [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => { if (at[(c.x + dx) + ',' + (c.y + dy)] === c.a) return; ctx.beginPath();
      if (dx === 1) { ctx.moveTo(x + z, y); ctx.lineTo(x + z, y + z); } if (dx === -1) { ctx.moveTo(x, y); ctx.lineTo(x, y + z); } if (dy === 1) { ctx.moveTo(x, y + z); ctx.lineTo(x + z, y + z); } if (dy === -1) { ctx.moveTo(x, y); ctx.lineTo(x + z, y); } ctx.stroke(); }); });
    if (hov) { ctx.strokeStyle = '#EF6B27'; ctx.lineWidth = 2; ctx.strokeRect(sx(hov.x) + 1, sy(hov.y) + 1, z - 2, z - 2); }
    if (layers.names) { ctx.font = `bold ${zoom >= 1.4 ? 13 : 11}px Verdana`; ctx.textAlign = 'center'; Object.entries(AC).forEach(([a, t]) => { if (t.n < 25) return; const x = sx(t.x / t.n) + z / 2, y = sy(t.y / t.n) + z / 2;
      ctx.lineWidth = 3; ctx.strokeStyle = '#E7E2CDdd'; ctx.strokeText(WORLD.a[a], x, y); ctx.fillStyle = '#47382D'; ctx.fillText(WORLD.a[a], x, y); }); }
    if (layers.quests) qPins().forEach(p => marker(p.x, p.y, '#2F6DB0', '!'));
    if (pin) marker(pin.x, pin.y, '#9B2A1F', '✕');
    if (layers.me) { const x = sx(ME.x) + z / 2, y = sy(ME.y) + z / 2; ctx.fillStyle = '#EF6B27'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#EF6B2788'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 13 + 3 * Math.sin(performance.now() / 300), 0, 7); ctx.stroke(); }
  }
  function marker(cx, cy, c, t){ const z = CELL * zoom, x = sx(cx) + z / 2, y = sy(cy) + z / 2 - 10;
    ctx.fillStyle = c; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.arc(x, y, 8, Math.PI * .8, Math.PI * .2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Verdana'; ctx.textAlign = 'center'; ctx.fillText(t, x, y + 4); }
  function cellAt(e){ const r = cv.getBoundingClientRect(), k = cv.width / r.width; const z = CELL * zoom;
    const x = Math.floor(((e.clientX - r.left) * k - mx) / z) + BX[0], y = Math.floor(((e.clientY - r.top) * k - my) / z) + BY[0]; return C.find(c => c.x === x && c.y === y) || { x, y }; }
  function hook(){
    let drag = null;
    cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, mx, my, moved: 0 }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width;
      if (drag) { mx = drag.mx + (e.clientX - drag.x) * k; my = drag.my + (e.clientY - drag.y) * k; drag.moved = 1; }
      const c = cellAt(e); hov = c.s ? c : null; info(c); draw(); };
    cv.onpointerup = () => { drag = null; };
    cv.onpointerleave = () => { hov = null; draw(); };
    cv.ondblclick = e => { const c = cellAt(e); pin = { x: c.x, y: c.y }; chat('info', `Marca colocada en el mapa en <b>${c.x}, ${c.y}</b>.`); draw(); };
    cv.onwheel = e => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1, e); };
  }
  function info(c){ const h = $('wmHov'); if (!h) return; const sa = c.s && WORLD.sa[c.s];
    h.innerHTML = sa ? `<b>${esc(sa[0])}</b><small>${esc(WORLD.a[sa[1]])}</small><span>${c.x}, ${c.y}</span>` : `<small>Mar o zona sin explorar</small><span>${c.x}, ${c.y}</span>`; }
  function zoomBy(d, e){ const z0 = zoom; zoom = Math.max(.5, Math.min(2.5, +(zoom + d * .25).toFixed(2))); if (zoom === z0) return;
    const r = cv.getBoundingClientRect(), k = cv.width / r.width, px = e ? (e.clientX - r.left) * k : cv.width / 2, py = e ? (e.clientY - r.top) * k : cv.height / 2;
    mx = px - (px - mx) * zoom / z0; my = py - (py - my) * zoom / z0; MW.body.querySelector('.wm-zoom span').textContent = Math.round(zoom * 100) + ' %'; draw(); }
  function mapGo(x, y, why){ window.gwShow('map'); center(x, y); pin = { x, y }; draw(); if (why) chat('info', `Objetivo de <b>${esc(why)}</b> marcado en el mapa (${x}, ${y}).`); }
  const MW = make('map', 'Mapa del mundo', 'M', 130, 26, 1020, 560, renderMap);
  MW.body.addEventListener('click', e => {
    const z = e.target.closest('[data-z]'); if (z) zoomBy(+z.dataset.z);
    if (e.target.closest('[data-me]')) { center(ME.x, ME.y); draw(); }
    if (e.target.closest('[data-go]')) { const x = +$('wmX').value, y = +$('wmY').value; center(x, y); pin = { x, y }; draw(); }
  });
  MW.body.addEventListener('change', e => { const l = e.target.dataset.ly; if (l) { layers[l] = e.target.checked; draw(); } });
  (function pulse(){ if (cv && !MW.el.hidden && layers.me) draw(); setTimeout(pulse, 120); })();

  // ================= Amigos =================
  const PEOPLE = {
    fr: [{ n: 'Erasmia', c: 7, s: 1, l: 92, on: 'Astrub (4, -18)', grp: 1 }, { n: 'Nelweyn', c: 9, s: 1, l: 61, on: 'Bosque de Amakna (2, -13)' }, { n: 'Kerubim', c: 4, s: 0, l: 103, on: 'Mazmorra de los Jalatós' },
      { n: 'Barbanegra', c: 3, s: 0, l: 112, on: 'Puerto de Madrestam (7, -4)' }, { n: 'Tozkadu', c: 12, s: 0, l: 13, on: 'Incarnam' }, { n: 'Ledelune', c: 5, s: 1, l: 77, off: 'hace 2 h' },
      { n: 'Pimpollo', c: 10, s: 0, l: 45, off: 'ayer' }, { n: 'Zaraketa', c: 2, s: 1, l: 120, off: 'hace 6 días' }],
    en: [{ n: 'Moskito-Mortal', c: 6, s: 0, l: 98, on: 'Landa de Sidimote' }, { n: 'Bribonzuelo', c: 4, s: 1, l: 70, off: 'hace 3 h' }],
    ig: [{ n: 'VendoKamas2000', c: 1, s: 0, l: 1, off: 'ignorado desde el 12-10' }]
  };
  let fTab = 'fr', fWarn = true;
  function renderF(){
    const L = PEOPLE[fTab], on = L.filter(p => p.on).length;
    FW.body.innerHTML = `${tabs([['fr', 'Amigos', `${PEOPLE.fr.filter(p => p.on).length}/${PEOPLE.fr.length}`], ['en', 'Enemigos', PEOPLE.en.length], ['ig', 'Ignorados', PEOPLE.ig.length]], fTab, 'data-ft')}
      <div class="fr-add"><input id="frIn" placeholder="${fTab === 'fr' ? 'Nombre del personaje o *cuenta para añadir' : fTab === 'en' ? 'Nombre del enemigo' : 'Nombre a ignorar'}" aria-label="Nombre"><button class="of-btn" data-add>Añadir</button></div>
      <div class="fr-list">${L.length ? L.map((p, i) => `<div class="fr-row${p.on ? '' : ' off'}">${face(p.c, p.s)}<span class="fr-nm"><b>${esc(p.n)}</b><small>${CLS[p.c]} · nivel ${p.l}${p.grp ? ' · en tu grupo' : ''}</small></span>
        <span class="fr-st"><i class="${p.on ? 'on' : ''}"></i>${p.on ? esc(p.on) : 'Desconectado, ' + esc(p.off)}</span>
        <span class="fr-act">${fTab === 'ig' ? `<button data-un="${i}">Dejar de ignorar</button>` : `${p.on ? `<button data-pm="${esc(p.n)}" aria-label="Mensaje privado a ${esc(p.n)}" data-tip="<b>Mensaje privado</b>">✉</button>${fTab === 'fr' ? `<button data-join="${esc(p.n)}" data-tip="<b>Unirse</b><small>Ir hasta ${esc(p.n)} (solo si te ha dado permiso)</small>">⇢</button><button data-inv="${esc(p.n)}" data-tip="<b>Invitar al grupo</b>">+</button>` : ''}` : ''}<button data-del="${i}" aria-label="Quitar a ${esc(p.n)}" data-tip="<b>Quitar de la lista</b>">✕</button>`}</span></div>`).join('') : '<p class="of-empty">La lista está vacía.</p>'}</div>
      ${fTab === 'fr' ? `<label class="of-chk fr-warn"><input type="checkbox" id="frWarn" ${fWarn ? 'checked' : ''}> Avisarme en el chat cuando un amigo se conecte · ${on} conectados ahora</label>` : ''}`;
  }
  const FW = make('ami', 'Amigos', 'F', 330, 50, 620, 540, renderF);
  FW.body.addEventListener('click', e => {
    const t = e.target.closest('[data-ft]'); if (t) { fTab = t.dataset.ft; return renderF(); }
    const pm = e.target.closest('[data-pm]'); if (pm) { $('hdIn').value = `/w ${pm.dataset.pm} `; $('hdIn').focus({ preventScroll: true }); return; }
    const jn = e.target.closest('[data-join]'); if (jn) return chat('info', `${esc(jn.dataset.join)} no te ha dado permiso para unirte (opción «Permitir que mis amigos se unan» en Opciones).`);
    const iv = e.target.closest('[data-inv]'); if (iv) return chat('info', `Has invitado a <b>${esc(iv.dataset.inv)}</b> a tu grupo.`);
    const d = e.target.closest('[data-del],[data-un]'); if (d) { const i = +(d.dataset.del ?? d.dataset.un), p = PEOPLE[fTab].splice(i, 1)[0]; chat('info', `${esc(p.n)} ya no está en tu lista de ${{ fr: 'amigos', en: 'enemigos', ig: 'ignorados' }[fTab]}.`); return renderF(); }
    if (e.target.closest('[data-add]')) { const v = $('frIn').value.trim(); if (!v) return $('frIn').focus();
      if (PEOPLE[fTab].some(p => p.n.toLowerCase() === v.toLowerCase())) return chat('error', `${esc(v)} ya está en la lista.`);
      PEOPLE[fTab].unshift({ n: v, c: 1 + (v.length % 12), s: v.length % 2, l: 1 + (v.length * 13) % 120, off: 'añadido ahora' }); chat('info', `${esc(v)} añadido a la lista.`); renderF(); }
  });
  FW.body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'frIn') FW.body.querySelector('[data-add]').click(); });
  FW.body.addEventListener('change', e => { if (e.target.id === 'frWarn') fWarn = e.target.checked; });

  // ================= Gremio =================
  const RK = Object.entries(RANKS).map(([id, n]) => ({ id: +id, n }));
  const G = { name: 'Los Jalatós', lvl: 12, xp: [41250, 60000], motd: 'Domingo a las 21:00, mazmorra de los Jalatós. ¡Traed pan!', members: [
    { n: 'Kerubim', c: 4, s: 0, l: 103, r: 1, give: 10, xp: 1820400, on: 1 }, { n: 'Aldebrand', c: 8, s: 0, l: 87, r: 2, give: 5, xp: 412800, on: 1, me: 1 },
    { n: 'Erasmia', c: 7, s: 1, l: 92, r: 3, give: 5, xp: 388120, on: 1 }, { n: 'Barbanegra', c: 3, s: 0, l: 112, r: 4, give: 3, xp: 254300 }, { n: 'Nelweyn', c: 9, s: 1, l: 61, r: 5, give: 8, xp: 90410, on: 1 },
    { n: 'Kwakito', c: 6, s: 0, l: 74, r: 20, give: 2, xp: 61200 }, { n: 'Tozkadu', c: 12, s: 0, l: 13, r: 17, give: 20, xp: 5120, on: 1 }, { n: 'Ledelune', c: 5, s: 1, l: 77, r: 6, give: 1, xp: 33880 },
    { n: 'Pimpollo', c: 10, s: 0, l: 45, r: 0, give: 0, xp: 0 }] };
  const RIGHTS = ['Gestionar los derechos', 'Gestionar los rangos', 'Invitar a nuevos miembros', 'Expulsar a miembros', 'Gestionar el porcentaje de XP de los miembros', 'Gestionar su propio porcentaje de XP',
    'Poner un recaudador', 'Recoger lo de los recaudadores', 'Usar los cercados', 'Organizar los cercados', 'Gestionar las monturas de otros', 'Defender a los recaudadores'];
  const rights = { 1: RIGHTS.map(() => true), 2: RIGHTS.map((_, i) => i !== 0), 3: RIGHTS.map((_, i) => i >= 4) };
  const PERC = [{ n: 'Abrabrak Cuchillo', map: 'Bosque de Amakna (1, -12)', st: 'Recaudando', k: 18420, pods: '612 / 1.200', xp: 98300 }, { n: 'Ogrina Raspadura', map: 'Llanura de Cania (-23, -40)', st: 'Atacado', k: 2210, pods: '96 / 1.200', xp: 12800 }];
  let gTab = 'mem', gRank = 2;
  function renderG(){
    const on = G.members.filter(m => m.on).length;
    const head = `<div class="gd-top"><span class="gd-emb" aria-hidden="true"><svg viewBox="0 0 60 70"><path d="M30 3l25 9v19c0 17-11 29-25 36C16 60 5 48 5 31V12z" fill="#2F6DB0" stroke="#282620" stroke-width="3"/><path d="M30 3v64C16 60 5 48 5 31V12z" fill="#EF6B27"/><circle cx="30" cy="33" r="11" fill="#E7E2CD" stroke="#282620" stroke-width="2.5"/><path d="M24 33c2-5 10-5 12 0" stroke="#282620" stroke-width="2.5" fill="none"/></svg></span>
      <div class="of-who"><h4>${esc(G.name)} <span>nivel ${G.lvl}</span></h4><div class="of-xp"><i style="width:${G.xp[0] / G.xp[1] * 100}%"></i><span>${fmtN(G.xp[0])} / ${fmtN(G.xp[1])} XP</span></div>
      <div class="of-chips"><span class="of-chip">${G.members.length} miembros · ${on} conectados</span><span class="of-chip">Tu rango: ${esc(RANKS[2])}</span><span class="of-chip">Das el 5 % de tu XP</span></div></div></div>
      <div class="gd-motd"><b>Mensaje del gremio</b><span>${esc(G.motd)}</span></div>`;
    let pane = '';
    if (gTab === 'mem') pane = `<div class="gd-mem"><div class="gd-h"><span></span><span>Personaje</span><span>Rango</span><span>XP dada</span><span>% XP</span><span></span></div>${G.members.slice().sort((a, b) => (b.on || 0) - (a.on || 0) || a.r - b.r).map(m => `<div class="gd-r${m.on ? '' : ' off'}${m.me ? ' me' : ''}">${face(m.c, m.s)}
        <span class="fr-nm"><b>${esc(m.n)}${m.me ? ' (tú)' : ''}</b><small>${CLS[m.c]} · nivel ${m.l}</small></span><span class="gd-rk">${esc(RANKS[m.r] || '?')}</span><span>${fmtN(m.xp)}</span><span>${m.give} %</span>
        <span class="fr-st"><i class="${m.on ? 'on' : ''}"></i></span></div>`).join('')}</div>`;
    if (gTab === 'perc') pane = `<div class="gd-perc">${PERC.map(p => `<div class="gd-pc ${p.st === 'Atacado' ? 'atk' : ''}"><span class="fr-nm"><b>${esc(p.n)}</b><small>${esc(p.map)}</small></span>
        <span class="of-kv"><em>Estado</em>${p.st}</span><span class="of-kv"><em>Kamas</em>${fmtN(p.k)}</span><span class="of-kv"><em>Pods</em>${p.pods}</span><span class="of-kv"><em>XP</em>${fmtN(p.xp)}</span>
        ${p.st === 'Atacado' ? '<button class="of-btn" data-def>Defender</button>' : ''}</div>`).join('')}<p class="of-note">Recaudadores: ${PERC.length} de ${Math.min(50, G.lvl)} · Prospección 120 · Sabiduría 40 · Pods 1.200</p></div>`;
    if (gTab === 'rights') pane = `<div class="gd-rights"><div class="gd-rks" role="listbox" aria-label="Rangos">${RK.slice(0, 14).map(r => `<button role="option" data-rk="${r.id}" aria-selected="${r.id === gRank}">${esc(r.n)}</button>`).join('')}</div>
        <div class="gd-rg"><h5>Derechos de «${esc(RANKS[gRank])}»</h5>${RIGHTS.map((t, i) => `<label class="of-chk"><input type="checkbox" data-rt="${i}" ${(rights[gRank] || [])[i] ? 'checked' : ''} ${gRank === 1 ? 'disabled' : ''}> ${t}</label>`).join('')}
        ${gRank === 1 ? '<p class="of-note">El líder tiene siempre todos los derechos.</p>' : ''}</div></div>`;
    GW.body.innerHTML = head + tabs([['mem', 'Miembros', G.members.length], ['perc', 'Recaudadores', PERC.length], ['rights', 'Rangos y derechos', null]], gTab, 'data-gt') + `<div class="gd-pane">${pane}</div>`;
  }
  const GW = make('gre', 'Gremio', 'G', 240, 24, 800, 600, renderG);
  GW.body.addEventListener('click', e => {
    const t = e.target.closest('[data-gt]'); if (t) { gTab = t.dataset.gt; return renderG(); }
    const r = e.target.closest('[data-rk]'); if (r) { gRank = +r.dataset.rk; return renderG(); }
    if (e.target.closest('[data-def]')) { chat('info', 'Te unes a la defensa del recaudador <b>Ogrina Raspadura</b>. Serás teletransportado al combate.'); toast('<b>Defensa del recaudador</b><span>Llanura de Cania (-23, -40)</span>'); }
  });
  GW.body.addEventListener('change', e => { const i = e.target.dataset.rt; if (i != null) { (rights[gRank] = rights[gRank] || RIGHTS.map(() => false))[+i] = e.target.checked; } });

  // ================= Opciones =================
  const OPT = {
    general: ['General', [['sw', 'confirmExit', 'Pedir confirmación al salir', true], ['sw', 'friendsJoin', 'Permitir que mis amigos se unan a mí', false], ['sw', 'tips', 'Mostrar consejos al cargar', true],
      ['sel', 'lang', 'Idioma', 'Español', ['Español', 'English', 'Français', 'Português']], ['sw', 'tutorial', 'Mostrar el tutorial a personajes nuevos', true]]],
    graf: ['Gráficos', [['sel', 'quality', 'Calidad', 'Alta', ['Baja', 'Media', 'Alta']], ['sw', 'fullscreen', 'Pantalla completa', false], ['sw', 'creatures', 'Mostrar todas las criaturas', true],
      ['rng', 'creatureMax', 'Máximo de criaturas en el mapa', 20, 0, 50], ['sw', 'spellFx', 'Efectos de hechizos', true], ['sw', 'transp', 'Transparencias', true], ['sw', 'grid', 'Rejilla en combate', true], ['rng', 'uiScale', 'Escala de la interfaz (%)', 100, 75, 150]]],
    sonido: ['Sonido', [['rng', 'music', 'Música', 60, 0, 100], ['rng', 'sfx', 'Efectos', 80, 0, 100], ['rng', 'amb', 'Ambiente', 50, 0, 100], ['sw', 'mute', 'Silenciar cuando la ventana no tiene el foco', true]]],
    chat: ['Chat', [['sw', 'time', 'Mostrar la hora de los mensajes', false], ['sw', 'bubbles', 'Bocadillos sobre los personajes', true], ['sw', 'censor', 'Filtrar palabras malsonantes', true],
      ['rng', 'chatOpacity', 'Opacidad del chat (%)', 70, 20, 100], ['sel', 'chatSize', 'Tamaño del texto', 'Normal', ['Pequeño', 'Normal', 'Grande']], ['sw', 'pmSound', 'Sonido al recibir un privado', true]]],
    interfaz: ['Interfaz', [['sw', 'names', 'Nombres de los jugadores sobre la cabeza', false], ['sw', 'cellInfo', 'Coordenadas de la casilla en combate', true], ['sw', 'confirmUse', 'Confirmar antes de usar objetos', false],
      ['sw', 'xpBar', 'Barra de experiencia sobre el banner', true], ['sw', 'minimap', 'Minimapa', true], ['sel', 'cursor', 'Cursor', 'Dofus', ['Dofus', 'Sistema']]]],
    atajos: ['Atajos', null]
  };
  const KEYS = [['Ficha', 'C'], ['Inventario', 'I'], ['Hechizos', 'S'], ['Oficios', 'J'], ['Misiones', 'Q'], ['Mapa del mundo', 'M'], ['Amigos', 'F'], ['Gremio', 'G'], ['Opciones', 'O'], ['Pasar turno', 'Espacio'], ['Hechizos 1 a 10 de la barra', '1 … 0'], ['Responder al último privado', 'R'], ['Cerrar la ventana', 'Esc']];
  const val = {}; Object.values(OPT).forEach(([, l]) => (l || []).forEach(o => { val[o[1]] = o[3]; }));
  const def = { ...val };
  let oTab = 'general', bind = null;
  function renderO(){
    const [title, list] = OPT[oTab];
    const ctl = o => { const [t, k, lbl] = o; const v = val[k];
      if (t === 'sw') return `<label class="op-row"><span>${lbl}</span><input type="checkbox" class="op-sw" data-op="${k}" ${v ? 'checked' : ''}></label>`;
      if (t === 'sel') return `<label class="op-row"><span>${lbl}</span><select data-op="${k}">${o[4].map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
      return `<label class="op-row"><span>${lbl}</span><span class="op-rng"><input type="range" data-op="${k}" min="${o[4]}" max="${o[5]}" value="${v}"><b>${v}</b></span></label>`; };
    OW.body.innerHTML = `<div class="op"><nav class="op-nav" aria-label="Secciones">${Object.entries(OPT).map(([k, [t]]) => `<button data-ot="${k}" aria-current="${k === oTab}">${t}</button>`).join('')}</nav>
      <div class="op-body"><h4>${title}</h4>${list ? list.map(ctl).join('') : `<div class="op-keys">${KEYS.map(([n, k], i) => `<div class="op-row"><span>${n}</span><button class="op-key${bind === i ? ' wait' : ''}" data-kb="${i}">${bind === i ? 'Pulsa una tecla…' : k}</button></div>`).join('')}</div>`}
        <div class="op-foot"><button class="btn sec" data-reset>Restablecer esta sección</button><small>Los cambios se aplican al momento</small></div></div></div>`;
  }
  const OW = make('opc', 'Opciones', 'O', 300, 40, 700, 560, renderO);
  OW.body.addEventListener('click', e => {
    const t = e.target.closest('[data-ot]'); if (t) { oTab = t.dataset.ot; bind = null; return renderO(); }
    const k = e.target.closest('[data-kb]'); if (k) { bind = +k.dataset.kb; return renderO(); }
    if (e.target.closest('[data-reset]')) { (OPT[oTab][1] || []).forEach(o => { val[o[1]] = def[o[1]]; }); toast(`<b>${OPT[oTab][0]}</b><span>Valores por defecto restablecidos</span>`); renderO(); }
  });
  OW.body.addEventListener('input', e => { const k = e.target.dataset.op; if (!k) return; val[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
    if (e.target.type === 'range') e.target.nextElementSibling.textContent = val[k];
    if (k === 'chatOpacity') document.querySelector('.hd-chat').style.opacity = Math.max(.35, val[k] / 100); });
  document.addEventListener('keydown', e => {
    if (bind != null && !OW.el.hidden) { e.preventDefault(); e.stopPropagation(); if (e.key !== 'Escape') KEYS[bind][1] = e.key.length === 1 ? e.key.toUpperCase() : e.key; bind = null; renderO(); return; }
    if ($('scr-hud').hidden || e.target.closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = keyOpen[e.key.toLowerCase()]; if (k) { e.preventDefault(); const w = { mis: QW, map: MW, ami: FW, gre: GW, opc: OW }[k]; w.el.hidden ? window.gwShow(k) : window.gwHide(k); }
  }, true);

  // ================= Menú del HUD y pestaña #menus =================
  const WIN_OF = { Misiones: 'mis', 'Mapa del mundo': 'map', Amigos: 'ami', Gremio: 'gre', Opciones: 'opc' };
  $('hdMenu').addEventListener('click', e => { const b = e.target.closest('[data-open]'); const k = b && WIN_OF[b.dataset.open]; if (k) { e.stopImmediatePropagation(); window.gwShow(k); } }, true);
  document.querySelectorAll('#hdMenu [data-open]').forEach(b => { const k = { Misiones: 'Q', 'Mapa del mundo': 'M', Amigos: 'F', Gremio: 'G', Opciones: 'O' }[b.dataset.open]; if (k) b.dataset.tip = `<b>${b.dataset.open}</b><small>Tecla ${k}</small>`; });
  function demo(k){ document.querySelectorAll('[data-mn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mn === k)); }
  const ALL = ['mis', 'map', 'ami', 'gre', 'opc'];
  document.querySelectorAll('[data-mn]').forEach(b => b.onclick = () => { ALL.forEach(window.gwHide); window.gwShow(b.dataset.mn); demo(b.dataset.mn); });
  window.mnRoute = on => { $('navMn').hidden = !on; if (on) { ALL.forEach(window.gwHide); window.gwShow('mis'); demo('mis'); } else ALL.forEach(window.gwHide); };
})();

// ---- Combate (#combate): mapa 7411, Aldebrand y Erasmia contra un grupo de Jalatós ----
// Geometría y reglas de alcance como en game-core (grid.ts: cellToScreen, cellToXY, distancia Manhattan); la línea de
// visión, la IA y los daños de los monstruos están simplificados para la maqueta.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtN = n => n.toLocaleString('es');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rnd = (a, b) => b > a ? a + Math.floor(Math.random() * (b - a + 1)) : a;
  const chat = (html, c = '#5B3A1A') => dispatchEvent(new CustomEvent('hud-chat', { detail: { g: 'info', html, c } }));

  // ---------- Rejilla ----------
  const K = 1280 / 742, W = 15, C = FIGHT_CELLS;           // C[i] = [x, y, caminable, línea de visión]
  const P = i => ({ x: C[i][0] * K, y: C[i][1] * K });
  const XY = i => { const r = Math.floor(i / (2 * W - 1)), c = i - r * (2 * W - 1), y = r - (c % W); return { x: Math.trunc((i - (W - 1) * y) / W), y }; };
  const cellAt = (x, y) => { const i = x * W + y * (W - 1); if (i < 0 || i >= C.length) return -1; const p = XY(i); return p.x === x && p.y === y ? i : -1; };
  const dist = (a, b) => { const p = XY(a), q = XY(b); return Math.abs(p.x - q.x) + Math.abs(p.y - q.y); };
  const visible = i => { const p = P(i); return p.y > 14 && p.y < 636 && p.x > 10 && p.x < 1270; };
  const walk = i => i >= 0 && C[i][2] === 1 && visible(i);
  const near4 = i => { const p = XY(i); return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => cellAt(p.x + dx, p.y + dy)).filter(walk); };

  // ---------- Combatientes ----------
  const RES0 = { n: 0, e: 0, f: 0, w: 0, a: 0 };
  const MON = {
    real: { name: 'Jalató Real', lvl: 43, gfx: 1574, hp: 700, pa: 7, pm: 5, str: 475, ini: 890, res: { n: 34, e: 18, f: 18, w: 23, a: 6 },
      spells: [{ n: 'Abolición', pa: 3, r: [1, 4], el: 'N', a: 100, b: 100, cd: 5 }, { n: 'Mordedura del Jalató', pa: 4, r: [1, 1], el: 'N', a: 12, b: 17 }, { n: 'Cura Jalató', pa: 3, r: [1, 10], heal: [21, 30] }] },
    jalato: { name: 'Jalató', lvl: 15, gfx: 1566, hp: 120, pa: 5, pm: 3, str: 100, ini: 175, res: RES0, spells: [{ n: 'Mordedura del Jalató', pa: 4, r: [1, 1], el: 'N', a: 12, b: 17 }] },
    blanco: { name: 'Jalatín Blanco', lvl: 3, gfx: 1570, hp: 27, pa: 5, pm: 4, str: 100, ini: 35, res: { n: 10, e: 5, f: -1, w: -1, a: 5 }, spells: [{ n: 'Babilla', pa: 4, r: [1, 3], paLoss: [1, 2] }] },
    negro: { name: 'Jalatín Negro', lvl: 3, gfx: 1571, hp: 27, pa: 5, pm: 3, str: 100, ini: 30, res: { n: 6, e: -2, f: -12, w: -12, a: 10 }, spells: [{ n: 'Escupitajo', pa: 4, r: [1, 3], el: 'E', a: 3, b: 6 }] }
  };
  const PLACE = { a: [326, 340, 311, 325, 310, 339, 296, 354], b: [243, 257, 228, 242, 258, 272, 229, 244] };
  const ELEM = { W: ['cha', 'w', 'agua'], E: ['str', 'e', 'tierra'], A: ['agi', 'a', 'aire'], F: ['int', 'f', 'fuego'], N: ['str', 'n', 'neutral'] };
  const DMG = { 96: 'W', 97: 'E', 98: 'A', 99: 'F', 100: 'N' }, STEAL = { 91: 'W', 92: 'E', 93: 'A', 94: 'F', 95: 'N' };
  const SPL = Object.fromEntries(WIN.spells.map(s => [s.id, s]));
  let F = [], order = [], turn = 0, round = 1, phase = 'off', sel = null, hover = -1, timer = 0, clock = 0, busy = false, quitArm = 0, gen = 0;
  const me = () => F.find(f => f.me);
  const cur = () => F[order[turn]];
  const alive = f => f && !f.dead;
  const at = i => F.find(f => alive(f) && f.cell === i);

  function makeFighters(){
    const t = window.pjTotals ? pjTotals() : { hpMax: 1071, pa: 9, pm: 4, po: 1, crit: 8, dmg: 12, pdmg: 18, tot: k => ({ str: 464, vit: 586 })[k] || 0, gear: {} };
    const g = t.gear || {};
    const ald = { id: 0, me: true, name: 'Aldebrand', lvl: 87, team: 0, kind: 'pj', gfx: 80, colors: ['#5a3a22', null, '#2f6db0'], portrait: '80', hp: t.hpMax, max: t.hpMax, paMax: t.pa, pmMax: t.pm, ini: 640,
      stats: { str: t.tot('str'), int: t.tot('int'), cha: t.tot('cha'), agi: t.tot('agi') }, po: t.po, crit: t.crit, dmgFix: t.dmg, pdmg: t.pdmg,
      res: { n: g['r%n'] || 0, e: g['r%e'] || 0, f: g['r%f'] || 0, w: g['r%w'] || 0, a: g['r%a'] || 0 }, resF: { n: g.rfn || 0, e: g.rfe || 0, f: g.rff || 0, w: g.rfw || 0, a: g.rfa || 0 } };
    const era = { id: 1, name: 'Erasmia', lvl: 42, team: 0, kind: 'pj', gfx: 31, colors: [null, null, '#3e7b27'], portrait: '31', hp: 480, max: 480, paMax: 7, pmMax: 3, ini: 300,
      stats: { str: 0, int: 0, cha: 150, agi: 0 }, po: 0, crit: 0, dmgFix: 0, pdmg: 0, res: RES0, resF: RES0, ally: true, spells: [{ n: 'Lanzamiento de Monedas', pa: 3, r: [1, 6], el: 'W', a: 9, b: 13 }] };
    const mons = ['real', 'jalato', 'blanco', 'negro'].map((k, n) => { const m = MON[k]; return { id: 2 + n, name: m.name, lvl: m.lvl, team: 1, kind: 'mon', gfx: m.gfx, hp: m.hp, max: m.hp, paMax: m.pa, pmMax: m.pm,
      ini: m.ini, stats: { str: m.str / 4, int: m.str / 4, cha: m.str / 4, agi: m.str / 4 }, po: 0, crit: 0, dmgFix: 0, pdmg: 0, res: m.res, resF: RES0, spells: m.spells }; });
    F = [ald, era, ...mons];
    F.forEach(f => Object.assign(f, { dead: false, pa: f.paMax, pm: f.pmMax, buffs: [], casts: {}, cds: {}, paLoss: 0 }));
    ald.cell = PLACE.a[0]; era.cell = PLACE.a[1]; mons.forEach((m, n) => { m.cell = PLACE.b[n]; });
    // Orden de turnos: cada equipo por iniciativa y alternando, empieza el equipo con la iniciativa más alta
    const A = F.filter(f => f.team === 0).sort((x, y) => y.ini - x.ini), B = F.filter(f => f.team === 1).sort((x, y) => y.ini - x.ini);
    const [p, q] = A[0].ini >= B[0].ini ? [A, B] : [B, A];
    order = []; for (let n = 0; n < Math.max(p.length, q.length); n++) { if (p[n]) order.push(F.indexOf(p[n])); if (q[n]) order.push(F.indexOf(q[n])); }
  }

  // ---------- Escena ----------
  let root, svg, polys = [], ftLayer, tipEl, cardEl;
  function build(){
    root = document.createElement('div'); root.className = 'cb'; root.id = 'cb'; root.hidden = true;
    const ns = 'http://www.w3.org/2000/svg';
    svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'cells'); svg.setAttribute('viewBox', '0 0 1280 650');
    polys = C.map((c, i) => { if (!walk(i)) return null; const { x, y } = P(i); const hw = 26.5 * K - 1, hh = 13.5 * K - .5;
      const p = document.createElementNS(ns, 'polygon'); p.setAttribute('points', `${x},${y - hh} ${x + hw},${y} ${x},${y + hh} ${x - hw},${y}`); p.setAttribute('class', 'c walk'); svg.appendChild(p); return p; });
    root.appendChild(svg);
    ftLayer = document.createElement('div'); root.appendChild(ftLayer);
    root.insertAdjacentHTML('beforeend', `<div class="cb-top"><b>Combate · Astrub</b><span id="cbRound"></span></div>
      <div class="cb-tl" id="cbTl" role="list" aria-label="Orden de turnos"></div>
      <div class="cb-card" id="cbCard" hidden></div>
      <div class="cb-mine" id="cbMine" role="list" aria-label="Tus efectos activos"></div>
      <div class="cb-flags" role="group" aria-label="Opciones del combate">
        <button data-flag="lock" aria-pressed="false" aria-label="Cerrar el combate" data-tip="<b>Cerrar el combate</b><small>Nadie más puede unirse</small>"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="9" width="12" height="8" rx="2" fill="currentColor"/><path d="M7 9V6a3 3 0 0 1 6 0v3"/></svg></button>
        <button data-flag="help" aria-pressed="false" aria-label="Pedir ayuda" data-tip="<b>Pedir ayuda</b><small>Avisa en el chat del mapa</small>"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 2a6 6 0 0 0-6 6h3a3 3 0 1 1 4 2.8c-1.2.5-2 1.6-2 2.9V15h3v-1c0-.2.1-.4.3-.5A6 6 0 0 0 10 2z"/><circle cx="10" cy="18" r="1.6"/></svg></button>
        <button data-flag="names" aria-pressed="false" aria-label="Mostrar nombres" data-tip="<b>Mostrar nombres y vida</b><small>De todos los combatientes</small>"><svg viewBox="0 0 20 20" fill="currentColor"><rect x="2" y="4" width="16" height="5" rx="2"/><rect x="5" y="12" width="10" height="3" rx="1.5"/></svg></button>
        <button data-flag="quit" aria-label="Abandonar el combate" data-tip="<b>Abandonar</b><small>Cuenta como derrota</small>"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 18V3"/><path d="M5 4h10l-2 3.5L15 11H5" fill="currentColor"/></svg></button>
      </div>
      <div class="cb-turn"><div class="cb-clock" id="cbClock" aria-hidden="true"><svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" fill="#282620cc" stroke="#ffffff33" stroke-width="5"/>
        <circle id="cbClockRing" cx="27" cy="27" r="23" fill="none" stroke="#EF6B27" stroke-width="5" stroke-dasharray="144.5" stroke-dashoffset="0" stroke-linecap="round"/></svg><b id="cbClockN">30</b></div>
        <button class="btn go" id="cbGo">Listo</button></div>`);
    tipEl = document.createElement('div'); tipEl.className = 'cb-tip'; tipEl.hidden = true; root.appendChild(tipEl);
    cardEl = root.querySelector('#cbCard');
    $('scr-hud').insertBefore(root, $('hdBanner'));
    root.addEventListener('mousemove', onMove); root.addEventListener('mouseleave', () => { hover = -1; paint(); tipEl.hidden = true; cardEl.hidden = true; });
    root.addEventListener('click', onClick); root.addEventListener('contextmenu', e => { e.preventDefault(); if (sel) { sel = null; paint(); } });
    root.querySelector('#cbGo').onclick = () => phase === 'place' ? begin() : myTurn() && endTurn();
    root.querySelector('.cb-flags').addEventListener('click', flag);
    $('cbTl').addEventListener('mouseover', e => { const b = e.target.closest('[data-f]'); showCard(b ? F[+b.dataset.f] : null); });
    $('cbTl').addEventListener('mouseout', () => showCard(null));
  }
  const tc = f => f.team === 0 ? '#2f6db0' : '#c8372b';
  const H = f => f.kind === 'pj' ? 92 : f.gfx === 1574 ? 84 : 42;      // altura aproximada del sprite para etiquetas y números
  function drawFighters(){
    ftLayer.innerHTML = '';
    F.forEach((f, n) => {
      const d = document.createElement('div'); d.className = 'ft'; d.dataset.f = n; d.style.setProperty('--tc', tc(f)); d.style.setProperty('--top', (H(f) + 8) + 'px');
      d.innerHTML = `<span class="sh"></span>${f.kind === 'pj' ? '<canvas class="fsp" width="10" height="10"></canvas>' : '<img class="fsp" alt="">'}<span class="lb">${esc(f.name)} · ${f.hp}<i><b></b></i></span>`;
      f.el = d; ftLayer.appendChild(d); place(f, true); face(f, f.team === 0 ? PLACE.b[0] : PLACE.a[0]);
    });
  }
  function place(f, instant){ const { x, y } = P(f.cell); if (instant) f.el.style.transition = 'none'; f.el.style.left = x + 'px'; f.el.style.top = (y + 4) + 'px'; f.el.style.zIndex = Math.round(y);
    if (instant) { void f.el.offsetWidth; f.el.style.transition = ''; } }
  function face(f, target){
    const a = P(f.cell), b = P(target); const down = b.y >= a.y - 1, right = b.x >= a.x;
    // R: tres cuartos de frente mirando abajo a la derecha; L: de espaldas mirando arriba a la izquierda
    const dir = down ? 'R' : 'L', mir = down ? !right : right;
    if (f.face === dir + mir) return; f.face = dir + mir;
    const el = f.el.querySelector('.fsp');
    if (f.kind === 'mon') { el.src = `fight/m${f.gfx + dir}.webp`; el.onload = () => { el.style.width = Math.round(el.naturalWidth * K / 3.5) + 'px'; }; el.classList.toggle('mir', mir); }
    else window.pjDraw && pjDraw(el, f.gfx, f.colors, dir === 'R' ? (mir ? 1 : 7) : (mir ? 5 : 3)).then(fr => { el.style.height = Math.round(fr.h * K / 7) + 'px'; }).catch(() => {});
  }
  function lifeBar(f){ const lb = f.el.querySelector('.lb'); lb.firstChild.textContent = `${f.name} · ${Math.max(0, f.hp)} / ${f.max}`; lb.querySelector('b').style.width = Math.max(0, f.hp / f.max * 100) + '%'; }
  function float(f, txt, cls = ''){ const { x, y } = P(f.cell); const d = document.createElement('div'); d.className = 'fl ' + cls; d.textContent = txt; d.style.left = x + 'px'; d.style.top = (y - H(f) - 26) + 'px';
    root.appendChild(d); setTimeout(() => d.remove(), 1400); }
  function banner(txt, mine){ root.querySelectorAll('.cb-banner').forEach(b => b.remove()); const b = document.createElement('div'); b.className = 'cb-banner' + (mine ? ' mine' : ''); b.textContent = txt; root.appendChild(b); setTimeout(() => b.remove(), 1700); }
  function timeline(){
    $('cbTl').innerHTML = order.map(n => { const f = F[n];
      const pic = f.kind === 'pj' ? `<span class="pic" style="background-image:url(${IMG[f.portrait]})"></span>` : `<span class="pic"><img src="fight/m${f.gfx + 'R'}.webp" alt=""></span>`;
      return `<button role="listitem" data-f="${n}" class="${phase === 'fight' && n === order[turn] ? 'cur' : ''}${f.dead ? ' dead' : ''}" style="--tc:${tc(f)}" aria-label="${esc(f.name)}, ${Math.max(0, f.hp)} de ${f.max} PV">${pic}<span class="hpb"><i style="width:${Math.max(0, f.hp / f.max * 100)}%"></i></span>${tlb(f)}</button>`; }).join('');
    const m = me(); $('cbMine').innerHTML = m && !m.dead ? m.buffs.map(chip).join('') : '';
    $('cbRound').textContent = phase === 'place' ? 'Fase de colocación' : `Turno ${round} · ${alive(cur()) ? cur().name : ''}`;
    F.forEach(f => f.el && f.el.classList.toggle('cur', phase === 'fight' && f === cur()));
  }
  const tlb = f => { const p = f.buffs.filter(b => !b.neg).length, n = f.buffs.length - p; return p || n ? `<span class="tlb">${p ? `<i class="p">${p}</i>` : ''}${n ? `<i class="n">${n}</i>` : ''}</span>` : ''; };
  const chip = b => `<span class="cbf${b.neg ? ' neg' : ''}" data-tip="<b>${esc(b.src || '')}</b><small>${esc(b.txt)} · ${b.left === 1 ? 'acaba este turno' : 'quedan ' + b.left + ' turnos'}</small>">${b.ico ? `<img src="hud/sp${b.ico}.webp" alt="">` : `<i>${b.neg ? '▼' : '▲'}</i>`}<b>${b.left}</b></span>`;
  function showCard(f){
    F.forEach(x => x.el && x.el.classList.toggle('hov', x === f));
    if (!f || f.dead) { cardEl.hidden = true; return; }
    const R = [['Neutral', 'n', '#8a8478'], ['Tierra', 'e', '#8B5A2B'], ['Fuego', 'f', '#C8372B'], ['Agua', 'w', '#2F6DB0'], ['Aire', 'a', '#3E9B3A']];
    const bf = f.buffs.map(b => `<span class="${b.neg ? 'neg' : ''}">${esc(b.txt)} · ${b.left} t.</span>`).join('');
    cardEl.style.setProperty('--tc', tc(f));
    cardEl.innerHTML = `<b>${esc(f.name)}</b>Nivel ${f.lvl} · ${f.team === 0 ? 'tu equipo' : 'enemigo'}<div class="bar"><i style="width:${f.hp / f.max * 100}%"></i></div>
      <div class="kv"><span>${f.hp} / ${f.max} PV</span><span>${f.pa} PA</span><span>${f.pm} PM</span></div>
      <div class="res">${R.map(([n, k, c]) => `<span title="${n}"><i style="--c:${c}"></i>${f.res[k]} %</span>`).join('')}</div>${bf ? `<div class="bfs">${bf}</div>` : ''}`;
    cardEl.hidden = false;
  }

  // ---------- Reglas: caminos, alcance, línea de visión, zonas ----------
  function reach(f){   // casillas alcanzables con sus PM (vecinas en cruz lógica) y su camino
    const prev = new Map([[f.cell, null]]); const q = [[f.cell, 0]]; const out = new Map();
    while (q.length) { const [c, d] = q.shift(); if (d >= f.pm) continue;
      for (const n of near4(c)) if (!prev.has(n) && !at(n)) { prev.set(n, c); out.set(n, d + 1); q.push([n, d + 1]); } }
    const path = t => { const p = []; for (let c = t; c != null && c !== f.cell; c = prev.get(c)) p.unshift(c); return p; };
    return { out, path };
  }
  function los(a, b){
    const p = XY(a), q = XY(b); const n = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) * 3;
    for (let s = 1; s < n; s++) { const x = Math.round(p.x + (q.x - p.x) * s / n - 1e-6), y = Math.round(p.y + (q.y - p.y) * s / n - 1e-6); const c = cellAt(x, y);
      if (c < 0 || c === a || c === b) continue; if ((C[c][2] === 0 && C[c][3] === 0) || at(c)) return false; }
    return true;
  }
  function rangeOf(f, L){ const max = L.r[1] + (L.boost ? f.po : 0); const res = new Map();
    C.forEach((_, i) => { if (!walk(i) && !at(i)) return; const d = dist(f.cell, i); if (d < L.r[0] || d > Math.max(L.r[0], max)) return;
      if (L.line) { const p = XY(f.cell), q = XY(i); if (p.x !== q.x && p.y !== q.y) return; }
      res.set(i, !L.los || d === 0 || los(f.cell, i)); });
    return res; }
  function zone(z, caster, t){
    const type = z[0], size = z[1] === '_' ? 63 : z.charCodeAt(1) - 97; const p = XY(t);
    if (type === 'C') return C.map((_, i) => i).filter(i => walk(i) && dist(t, i) <= size);
    if (type === 'X') return C.map((_, i) => i).filter(i => { const q = XY(i); return walk(i) && dist(t, i) <= size && (q.x === p.x || q.y === p.y); });
    if (type === 'L' || type === 'T') { const c = XY(caster); let dx = Math.sign(p.x - c.x), dy = Math.sign(p.y - c.y); if (type === 'T') [dx, dy] = [dy, dx];
      const out = [t]; for (let k = 1; k <= size; k++) { const a = cellAt(p.x + dx * k, p.y + dy * k); if (a >= 0) out.push(a); if (type === 'T') { const b = cellAt(p.x - dx * k, p.y - dy * k); if (b >= 0) out.push(b); } } return out; }
    return [t];
  }
  const buffSum = (f, k) => f.buffs.filter(b => b.k === k).reduce((s, b) => s + b.v, 0);
  function dmgRange(src, tgt, el, a, b){
    const [st, rk] = ELEM[el]; const mult = (100 + (src.stats[st] || 0) + src.pdmg + buffSum(src, 'pdmg')) / 100; const fix = src.dmgFix + buffSum(src, 'dmg');
    const f = v => Math.max(0, Math.floor((Math.floor(v * mult) + fix) * (100 - tgt.res[rk]) / 100) - tgt.resF[rk]);
    return [f(a), f(b)];
  }
  // Efectos de un nivel de hechizo de Aldebrand sobre la casilla t: devuelve lo que pasaría (para la vista previa) o lo aplica
  function plan(f, s, L, t, crit){
    const raw = crit && L.craw.length ? L.craw : L.raw; const cells = zone(L.zone || 'Pa', f.cell, t); const out = [];
    raw.forEach(([id, a, b, turns], k) => {
      const z = L.zone ? zone(L.zone.slice(k * 2, k * 2 + 2) || L.zone.slice(0, 2), f.cell, t) : cells;
      const tgts = z.map(at).filter(Boolean);
      if (DMG[id] || STEAL[id]) tgts.filter(x => x !== f).forEach(x => out.push({ x, kind: 'dmg', el: DMG[id] || STEAL[id], r: dmgRange(f, x, DMG[id] || STEAL[id], a, b ?? a), steal: !!STEAL[id] }));
      else if (id === 4) out.push({ kind: 'tp', t });
      else if (id === 5) tgts.filter(x => x !== f).forEach(x => out.push({ x, kind: 'push', n: a }));
      else if (id === 127 || id === 101) tgts.filter(x => x.team !== f.team).forEach(x => out.push({ x, kind: id === 127 ? 'pm' : 'pa', n: a }));
      else if ([112, 138, 125, 111, 142].includes(id)) (L.r[1] === 0 && !tgts.length ? [f] : tgts.filter(x => x.team === f.team)).forEach(x => out.push({ x, kind: 'buff', id, v: b ? rnd(a, b) : a, turns: turns || 1 }));
    });
    return out;
  }
  function canCast(f, s, L){
    if (f.pa < L.pa) return `Te faltan PA (${L.pa} PA)`;
    if (L.turn && (f.casts[s.id] || 0) >= L.turn) return `Solo ${L.turn} ${L.turn === 1 ? 'vez' : 'veces'} por turno`;
    if (f.cds[s.id] && f.cds[s.id] > round) return `Disponible en el turno ${f.cds[s.id]}`;
    return '';
  }

  // ---------- Pintado de casillas ----------
  function paint(){
    const cls = new Array(C.length).fill('');
    const f = me();
    if (phase === 'place') { PLACE.a.forEach(i => { cls[i] = 'pa'; }); PLACE.b.forEach(i => { cls[i] = 'pb'; }); }
    else if (phase === 'fight' && myTurn() && !busy) {
      if (sel) { const L = SPL[sel].levels[WIN.lv[sel] - 1]; const R = rangeOf(f, L);
        R.forEach((ok, i) => { cls[i] = 'rng' + (ok ? '' : ' no'); });
        if (R.get(hover)) zone(L.zone || 'Pa', f.cell, hover).forEach(i => { if (cls[i] !== undefined) cls[i] = 'zone'; }); }
      else { const { out, path } = reach(f); out.forEach((_, i) => { cls[i] = 'mv'; }); if (out.has(hover)) path(hover).forEach(i => { cls[i] = 'path'; }); }
    }
    polys.forEach((p, i) => { if (p) p.setAttribute('class', 'c walk ' + cls[i] + (i === hover ? ' hov' : '')); });
  }
  const myTurn = () => phase === 'fight' && cur() && cur().me;

  // ---------- Ratón ----------
  function toCell(e){ const r = $('stage').getBoundingClientRect(); const s = r.width / 1280; const x = (e.clientX - r.left) / s, y = (e.clientY - r.top) / s;
    for (let i = 0; i < C.length; i++) { if (!polys[i] && !at(i)) continue; const p = P(i); if (Math.abs(x - p.x) / (26.5 * K) + Math.abs(y - p.y) / (13.5 * K) <= 1) return i; }
    // si no hay casilla bajo el ratón, el combatiente cuyo sprite se pisa
    const hit = F.find(f => alive(f) && Math.abs(x - P(f.cell).x) < 24 && y < P(f.cell).y + 8 && y > P(f.cell).y - H(f)); return hit ? hit.cell : -1; }
  function onMove(e){
    lastMove = e;
    if (e.target.closest('.cb-tl,.cb-flags,.cb-turn,.cb-end')) return;
    const c = toCell(e); if (c !== hover) { hover = c; paint(); }
    const f = at(c); showCard(f || null);
    const s = $('stage').getBoundingClientRect().width / 1280; const r = $('stage').getBoundingClientRect();
    const tip = tipFor(c); if (!tip) { tipEl.hidden = true; return; }
    tipEl.innerHTML = tip; tipEl.hidden = false;
    tipEl.style.left = Math.min(1270 - tipEl.offsetWidth, (e.clientX - r.left) / s + 16) + 'px'; tipEl.style.top = Math.max(4, (e.clientY - r.top) / s - tipEl.offsetHeight - 12) + 'px';
  }
  function tipFor(c){
    if (c < 0 || phase !== 'fight' || !myTurn() || busy) return phase === 'place' && PLACE.a.includes(c) ? '<b>Casilla de tu equipo</b><br>Clic para colocarte aquí' : '';
    const f = me();
    if (sel) { const s = SPL[sel], L = s.levels[WIN.lv[sel] - 1]; const R = rangeOf(f, L);
      if (!R.has(c)) return `<b>${esc(s.n)}</b><br>Fuera de alcance (${L.r[0]} a ${L.r[1] + (L.boost ? f.po : 0)})`;
      if (!R.get(c)) return `<b>${esc(s.n)}</b><br>Sin línea de visión`;
      const pl = plan(f, s, L, c, false); const lines = pl.map(p => p.kind === 'dmg' ? `${esc(p.x.name)}: <span class="dmg">-${p.r[0]} a -${p.r[1]} PV</span> (${ELEM[p.el][2]})${p.steal ? ', robo' : ''}`
        : p.kind === 'buff' ? `${esc(p.x.name)}: <span class="heal">${esc(fxShort(p))}</span>` : p.kind === 'push' ? `${esc(p.x.name)}: retrocede ${p.n}` : p.kind === 'tp' ? 'Te teletransportas aquí' : `${esc(p.x.name)}: -${p.n} ${p.kind.toUpperCase()}`);
      return `<b>${esc(s.n)}</b> · ${L.pa} PA${lines.length ? '<br>' + lines.join('<br>') : '<br>Sin objetivo'}`; }
    const { out } = reach(f); if (out.has(c)) return `<b>Mover</b> · ${out.get(c)} PM`;
    return '';
  }
  const fxShort = p => ({ 112: `+${p.v} daños`, 138: `+${p.v} % daños`, 125: `+${p.v} vitalidad`, 111: `+${p.v} PA`, 142: `+${p.v} daños físicos` })[p.id] + ` (${p.turns} t.)`;
  async function onClick(e){
    if (e.target.closest('.cb-tl,.cb-flags,.cb-turn,.cb-end') || busy) return;
    const c = toCell(e); if (c < 0) return;
    if (phase === 'place') { if (!PLACE.a.includes(c)) return; const f = me(), o = at(c); if (o && o !== f) o.cell = f.cell; f.cell = c; F.forEach(x => place(x, true)); paint(); return; }
    if (!myTurn()) return;
    const f = me();
    if (sel) { const s = SPL[sel], L = s.levels[WIN.lv[sel] - 1]; const R = rangeOf(f, L); if (!R.get(c)) return; const why = canCast(f, s, L); if (why) { chat(esc(why) + '.', '#C10000'); return; }
      busy = true; paint(); await cast(f, s, L, c); busy = false; if (f.pa < L.pa || canCast(f, s, L)) sel = null; afterAction(); return; }
    const { out, path } = reach(f); if (!out.has(c)) return;
    busy = true; paint(); await move(f, path(c)); busy = false; afterAction();
  }
  function afterAction(){ pts(); timeline(); paint(); refresh(); checkEnd(); }
  let lastMove = null;
  function refresh(){ if (lastMove) onMove(lastMove); else { tipEl.hidden = true; showCard(null); } }

  // ---------- Acciones ----------
  async function move(f, path){
    for (const c of path) { face(f, c); f.cell = c; f.pm--; place(f); if (f.me) pts(); await sleep(180); }
    if (f.me) chat(`${esc(f.name)} se desplaza ${path.length} ${path.length === 1 ? 'casilla' : 'casillas'}.`);
  }
  function hurt(x, n, crit){ x.hp = Math.max(0, x.hp - n); float(x, `-${n}`, crit ? 'crit' : ''); lifeBar(x); if (x.me) syncHp(); if (x.hp === 0) die(x); }
  function die(x){ x.dead = true; x.el.classList.add('dead'); chat(`<b>${esc(x.name)}</b> ha muerto.`, '#C10000'); }
  async function cast(f, s, L, t){
    f.pa -= L.pa; f.casts[s.id] = (f.casts[s.id] || 0) + 1; if (L.delay) f.cds[s.id] = round + L.delay; face(f, t); if (f.me) pts();
    const fail = L.ec && Math.random() < 1 / L.ec;
    if (fail) { chat(`${esc(f.name)} lanza ${esc(s.n)}: <b>fallo crítico</b>.`, '#C10000'); float(f, 'Fallo crítico', 'info'); await sleep(500); if (L.ends) return endTurn(); return; }
    const crit = L.cc && Math.random() < 1 / Math.max(2, L.cc - f.crit);
    chat(`${esc(f.name)} lanza ${esc(s.n)}${crit ? ' <b>(golpe crítico)</b>' : ''}.`);
    if (crit) float(f, '¡Crítico!', 'info');
    await sleep(250);
    for (const p of plan(f, s, L, t, crit)) {
      if (p.kind === 'dmg') { const n = rnd(p.r[0], p.r[1]); chat(`${esc(p.x.name)}: -${Math.min(n, p.x.hp)} PV.`); hurt(p.x, n, crit);
        if (p.steal) { const h = Math.floor(n / 2); f.hp = Math.min(f.max, f.hp + h); float(f, `+${h}`, 'heal'); lifeBar(f); if (f.me) syncHp(); } }
      else if (p.kind === 'tp') { if (!at(p.t)) { f.cell = p.t; place(f, true); chat(`${esc(f.name)} se teletransporta.`); } }
      else if (p.kind === 'push') { const a = XY(f.cell), b = XY(p.x.cell); const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); let n = 0;
        for (; n < p.n; n++) { const c = cellAt(XY(p.x.cell).x + dx, XY(p.x.cell).y + dy); if (!walk(c) || at(c)) break; p.x.cell = c; place(p.x); await sleep(120); }
        if (n < p.n) { const d = 8 * (p.n - n); chat(`${esc(p.x.name)} choca: -${d} PV.`); hurt(p.x, d); } }
      else if (p.kind === 'pa' || p.kind === 'pm') { p.x.buffs.push({ k: p.kind + 'Loss', v: p.n, left: 1, neg: true, txt: `-${p.n} ${p.kind.toUpperCase()}`, src: s.n, ico: s.id });
        float(p.x, `-${p.n} ${p.kind.toUpperCase()}`, p.kind); chat(`${esc(p.x.name)}: -${p.n} ${p.kind.toUpperCase()}.`); }
      else if (p.kind === 'buff') { const k = { 112: 'dmg', 138: 'pdmg', 125: 'vit', 111: 'pa', 142: 'dmg' }[p.id]; p.x.buffs.push({ k, v: p.v, left: p.turns, txt: fxShort(p).replace(/ \(.*/, ''), src: s.n, ico: s.id });
        if (k === 'vit') { p.x.max += p.v; p.x.hp += p.v; lifeBar(p.x); if (p.x.me) syncHp(); }
        if (k === 'pa') p.x.pa += p.v;
        float(p.x, fxShort(p).replace(/ \(.*/, ''), 'heal'); chat(`${esc(p.x.name)}: ${esc(fxShort(p))}.`); }
      await sleep(90);
    }
    timeline(); await sleep(350);
  }
  async function monCast(f, sp, tgt){
    f.pa -= sp.pa; if (sp.cd) f.cds[sp.n] = round + sp.cd; face(f, tgt.cell);
    chat(`${esc(f.name)} lanza ${esc(sp.n)}.`); await sleep(300);
    if (sp.heal) { const n = rnd(...sp.heal); tgt.hp = Math.min(tgt.max, tgt.hp + n); float(tgt, `+${n}`, 'heal'); lifeBar(tgt); chat(`${esc(tgt.name)}: +${n} PV.`); }
    else if (sp.paLoss) { const n = rnd(...sp.paLoss); tgt.buffs.push({ k: 'paLoss', v: n, left: 1, neg: true, txt: `-${n} PA`, src: `${sp.n} (${f.name})` }); float(tgt, `-${n} PA`, 'pa'); chat(`${esc(tgt.name)} pierde ${n} PA en su próximo turno.`); }
    else { const r = dmgRange(f, tgt, sp.el, sp.a, sp.b); const n = rnd(r[0], r[1]); chat(`${esc(tgt.name)}: -${Math.min(n, tgt.hp)} PV.`); hurt(tgt, n); }
    timeline(); refresh(); await sleep(450);
  }

  // ---------- IA (monstruos y aliada) ----------
  async function ai(f, g){
    const foes = () => F.filter(x => alive(x) && x.team !== f.team);
    for (let guard = 0; guard < 6 && alive(f) && g === gen; guard++) {
      if (!foes().length) return;
      // curar a un aliado herido si puede
      const heal = f.spells.find(s => s.heal && f.pa >= s.pa);
      const hurtAlly = F.find(x => alive(x) && x.team === f.team && x.hp < x.max * .6 && dist(f.cell, x.cell) <= heal?.r[1]);
      if (heal && hurtAlly) { await monCast(f, heal, hurtAlly); continue; }
      const usable = f.spells.filter(s => !s.heal && f.pa >= s.pa && !(s.cd && f.cds[s.n] > round));
      const near = foes().sort((a, b) => dist(f.cell, a.cell) - dist(f.cell, b.cell) || a.hp - b.hp);
      const canHit = (c, s, t) => { const d = dist(c, t.cell); return d >= s.r[0] && d <= s.r[1] && (s.r[1] === 1 || los(c, t.cell)); };
      const hitFrom = c => { for (const s of usable) for (const t of near) if (canHit(c, s, t)) return [s, t]; return null; };
      const hit = hitFrom(f.cell);
      if (hit) { await monCast(f, hit[0], hit[1]); continue; }
      if (f.pm <= 0 || !usable.length) return;
      // moverse: a la casilla más cercana desde la que pueda atacar; si no hay, la más cercana al enemigo más próximo
      const { out, path } = reach(f); const tgt = near[0]; let best = null, bd = dist(f.cell, tgt.cell);
      const good = [...out.keys()].filter(c => { const o = f.cell; f.cell = c; const ok = !!hitFrom(c); f.cell = o; return ok; }).sort((a, b) => out.get(a) - out.get(b));
      if (good.length) best = good[0];
      else out.forEach((_, c) => { const d = dist(c, tgt.cell); if (d < bd || (d === bd && best != null && out.get(c) < out.get(best))) { bd = d; best = c; } });
      if (best == null) return; await move(f, path(best));
    }
  }

  // ---------- Turnos ----------
  function pts(){ const f = me(); dispatchEvent(new CustomEvent('cb-pts', { detail: { pa: f.pa, pm: f.pm } })); }
  function syncHp(){ const f = me(); dispatchEvent(new CustomEvent('cb-hp', { detail: { hp: f.hp, max: f.max } })); }
  function startClock(sec, done){ clearInterval(clock); let n = sec; const tick = () => { $('cbClockN').textContent = n; $('cbClockRing').setAttribute('stroke-dashoffset', 144.5 * (1 - n / sec)); if (n-- <= 0) { clearInterval(clock); done(); } }; tick(); clock = setInterval(tick, 1000); }
  function begin(){
    phase = 'fight'; turn = 0; round = 1; sel = null; chat('<b>¡Comienza el combate!</b>');
    root.querySelector('#cbGo').textContent = 'Pasar turno'; startTurn();
  }
  async function startTurn(){
    const g = gen; const f = cur(); if (!alive(f)) return nextTurn();
    // los PA y PM perdidos se aplican al empezar el turno del afectado y caducan al acabarlo
    f.pa = Math.max(0, f.paMax + buffSum(f, 'pa') - buffSum(f, 'paLoss')); f.pm = Math.max(0, f.pmMax - buffSum(f, 'pmLoss')); f.casts = {};
    timeline(); paint(); refresh();
    const go = root.querySelector('#cbGo'); go.disabled = !f.me;
    if (f.me) { banner('¡Te toca!', true); pts(); syncHp(); startClock(30, () => myTurn() && endTurn()); return; }
    banner(`Turno de ${f.name}`); startClock(30, () => {});
    await sleep(900); if (g !== gen) return;
    busy = true; await ai(f, g); busy = false; if (g !== gen) return;
    await sleep(350); if (g === gen && phase === 'fight' && cur() === f) endTurn();
  }
  function endTurn(){
    if (phase !== 'fight') return; const f = cur();
    f.buffs.forEach(b => { b.left--; if (b.left <= 0 && b.k === 'vit') { f.max -= b.v; f.hp = Math.min(f.hp, f.max); lifeBar(f); if (f.me) syncHp(); } });
    f.buffs = f.buffs.filter(b => b.left > 0); timeline();
    if (f.me) { sel = null; pts(); chat('Pasas el turno.'); }
    nextTurn();
  }
  function nextTurn(){
    if (checkEnd()) return;
    do { turn++; if (turn >= order.length) { turn = 0; round++; } } while (!alive(cur()));
    startTurn();
  }
  function checkEnd(){
    if (phase !== 'fight') return true;
    const a = F.some(f => alive(f) && f.team === 0), b = F.some(f => alive(f) && f.team === 1);
    if (a && b) return false;
    finish(a); return true;
  }

  // ---------- Fin del combate ----------
  const LOOT = { 0: [[886, 1], [9064, 1], [15087, 1]], 1: [[2454, 2], [1954, 1]] };
  function finish(win){
    phase = 'end'; gen++; clearInterval(clock); busy = false; sel = null; paint(); timeline(); refresh();
    $('cbRound').textContent = win ? 'Combate ganado' : 'Combate perdido'; root.querySelector('#cbGo').disabled = true;
    const d = document.createElement('div'); d.className = 'cb-end';
    const rows = F.filter(f => f.team === 0).map(f => {
      const xp = win ? (f.me ? 1240 : 860) : 0, k = win ? (f.me ? 74 : 31) : 0, from = f.me ? 59 : 22, to = Math.min(100, from + (f.me ? 4 : 11));
      return `<tr><td><div class="who" style="--tc:${tc(f)}"><i style="background-image:url(${IMG[f.portrait]})"></i><span>${esc(f.name)}<small>Nivel ${f.lvl}${f.dead ? ' · muerto' : ''}</small></span></div></td>
        <td class="xp">${win ? `<small>+${fmtN(xp)} XP</small><div class="bar"><i data-to="${to}" style="width:${from}%"></i></div>` : '<small style="color:var(--danger)">Sin experiencia</small>'}</td>
        <td class="k">${win ? '+' + k + ' kamas' : ''}</td>
        <td><div class="loot">${win ? LOOT[f.id].map(([i, q]) => `<span data-tip="<b>${esc(WIN.items[i]?.n || i)}</b>"><img src="win/it${i}.webp" alt="${esc(WIN.items[i]?.n || '')}">${q > 1 ? `<b>${q}</b>` : ''}</span>`).join('') : ''}</div></td></tr>`; }).join('');
    d.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="cbEndT"><div class="tab${win ? '' : ' lose'}" id="cbEndT">${win ? 'Victoria' : 'Derrota'}</div>
      <p style="margin:0 0 10px">${win ? `Habéis vencido al grupo del <b>Jalató Real</b> en ${round} ${round === 1 ? 'turno' : 'turnos'}.` : 'Tu equipo ha caído. Pierdes <b>110 puntos de energía</b> y vuelves a tu punto de guardado (Astrub).'}</p>
      <table><tr><th>Personaje</th><th>Experiencia</th><th>Kamas</th><th>Botín</th></tr>${rows}</table>
      <div class="row" style="display:flex;justify-content:flex-end;gap:12px;margin-top:14px"><button class="btn sec" id="cbAgain">Repetir combate</button><button class="btn go" id="cbClose">Cerrar</button></div></div>`;
    $('scr-hud').appendChild(d);
    setTimeout(() => d.querySelectorAll('[data-to]').forEach(i => { i.style.width = i.dataset.to + '%'; }), 120);
    chat(win ? '<b>Has ganado el combate.</b> +1.240 XP, +74 kamas.' : '<b>Has perdido el combate.</b>', win ? '#009900' : '#C10000');
    d.querySelector('#cbClose').onclick = () => { d.remove(); location.hash = 'juego'; };
    d.querySelector('#cbAgain').onclick = () => { d.remove(); restart('place'); };
    d.querySelector('#cbClose').focus({ preventScroll: true });
  }

  // ---------- Demo y entrada ----------
  function flag(e){
    const b = e.target.closest('[data-flag]'); if (!b) return; const k = b.dataset.flag;
    if (k === 'quit') { if (phase !== 'fight') return; if (Date.now() - quitArm < 3000) return finish(false); quitArm = Date.now(); chat('Vuelve a pulsar la bandera en 3 segundos para abandonar (cuenta como derrota).', '#C10000'); return; }
    const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on);
    if (k === 'names') root.classList.toggle('names', on);
    if (k === 'lock') chat(on ? 'Combate cerrado: nadie más puede unirse.' : 'Combate abierto a otros jugadores.');
    if (k === 'help') chat(on ? 'Has pedido ayuda: los jugadores del mapa lo verán.' : 'Ya no pides ayuda.');
  }
  function restart(mode){
    gen++; clearInterval(clock); busy = false; sel = null; hover = -1; document.querySelectorAll('.cb-end').forEach(x => x.remove());
    makeFighters(); drawFighters(); phase = 'place'; turn = 0; round = 1;
    const go = root.querySelector('#cbGo'); go.disabled = false; go.textContent = 'Listo';
    syncHp(); pts(); timeline(); paint();
    document.querySelectorAll('[data-cb]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cb === mode));
    if (mode === 'place') { banner('Colócate en una casilla azul', true); chat('Fase de colocación: elige casilla y pulsa «Listo».'); startClock(45, () => phase === 'place' && begin()); }
    else if (mode === 'me') { phase = 'fight'; go.textContent = 'Pasar turno'; turn = order.indexOf(0); startTurn(); }
    else if (mode === 'win') { phase = 'fight'; F.filter(f => f.team === 1).forEach(f => { f.hp = 0; f.dead = true; f.el.classList.add('dead'); }); round = 4; finish(true); }
    else if (mode === 'lose') { phase = 'fight'; F.filter(f => f.team === 0).forEach(f => { f.hp = 0; f.dead = true; f.el.classList.add('dead'); }); syncHp(); round = 6; finish(false); }
  }
  // La barra de accesos del HUD llama aquí al pulsar un hechizo; true = el combate se encarga
  window.cbCast = id => {
    if (!root || root.hidden) return false;
    if (!myTurn() || busy) { chat(phase === 'place' ? 'Los hechizos se lanzan cuando empieza el combate.' : 'No es tu turno.', '#C10000'); return true; }
    const s = SPL[id], L = s.levels[WIN.lv[id] - 1]; const why = canCast(me(), s, L);
    if (why) { chat(`${esc(s.n)}: ${esc(why)}.`, '#C10000'); return true; }
    sel = sel === id ? null : id; paint(); return true;
  };
  document.addEventListener('keydown', e => { if (root && !root.hidden && e.key === 'Escape' && sel) { sel = null; paint(); } });
  window.cbRoute = on => {
    if (!root) build();
    $('navCb').hidden = !on;
    if (on) { root.hidden = false; setTimeout(() => { $('hdLog').scrollTop = 1e6; $('hdNew').hidden = true; }); dispatchEvent(new CustomEvent('cb-mode', { detail: true })); restart('place'); }
    else if (!root.hidden) { gen++; clearInterval(clock); root.hidden = true; phase = 'off'; document.querySelectorAll('.cb-end').forEach(x => x.remove()); dispatchEvent(new CustomEvent('cb-mode', { detail: false }));
      const t = window.pjTotals && pjTotals(); if (t) { dispatchEvent(new CustomEvent('pj-stats', { detail: { hpMax: t.hpMax, pa: t.pa, pm: t.pm, pods: t.pods, podsMax: t.podsMax } })); } }
  };
  document.querySelectorAll('[data-cb]').forEach(b => b.onclick = () => restart(b.dataset.cb));
  window.cbState = () => ({ phase, round, turn: cur() && cur().name, F: F.map(f => ({ n: f.name, cell: f.cell, hp: f.hp, pa: f.pa, pm: f.pm, dead: f.dead })) });
})();

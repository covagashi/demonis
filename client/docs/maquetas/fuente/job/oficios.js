// ---- Oficios (tecla J) y Taller: datos de JOBS (lang jobs, skills, crafts e interactiveobjects; dump experience) ----
// Reglas del servidor (server/game/src/job/JobConstant.kt y common/Formulas.kt):
//   casillas = 2 por debajo de nivel 10, nivel / 20 + 3 después, 9 a nivel 100;
//   recolección: cantidad de 1 a base + nivel / 5, tiempo 12 s - nivel * 0,1 s;
//   XP por fabricación según casillas usadas (calculXpWinCraft), por rate.job = 3 de Pippop.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtN = n => n.toLocaleString('es');
  const chat = (g, html) => dispatchEvent(new CustomEvent('hud-chat', { detail: { g, html } }));
  const toast = html => { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };
  const RATE = 3, XP = JOBS.xp;
  const J = JOBS.jobs;
  const cases = l => l < 10 ? 2 : l >= 100 ? 9 : Math.floor(l / 20) + 3;
  const needLvl = n => n <= 2 ? 1 : n >= 8 ? 100 : (n - 3) * 20 || 10;
  const xpCraft = (l, n) => l >= 100 ? 0 : ({ 1: l < 40 ? 1 : 0, 2: l < 60 ? 10 : 0, 3: l > 9 && l < 80 ? 25 : 0, 4: l > 19 ? 50 : 0, 5: l > 39 ? 100 : 0, 6: l > 59 ? 250 : 0, 7: l > 79 ? 500 : 0, 8: l > 99 ? 1000 : 0 }[n] || 0);
  const icon = (id, n) => `<img src="win/it${id}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;

  // Oficios de Aldebrand: [id, nivel, xp dentro del nivel 0..1]. Panadero llega al hablar con Kelog (#dialogos).
  const mine = { 24: { lvl: 64, xp: XP[63] + Math.round((XP[64] - XP[63]) * .42) }, 11: { lvl: 58, xp: XP[57] + Math.round((XP[58] - XP[57]) * .71) }, 44: { lvl: 12, xp: XP[11] + Math.round((XP[12] - XP[11]) * .18) } };
  const slots = () => ({ craft: [24, 11, 25].filter(id => mine[id]), spec: [44].filter(id => mine[id]) });
  addEventListener('job-learned', e => { if (!mine[e.detail]) { mine[e.detail] = { lvl: 1, xp: 0 }; sel = e.detail; tab = 'rec'; window.gwRender('ofi'); } });

  // Bolsa de la maqueta: cantidades fijas por objeto (siempre las mismas en cada carga)
  const bag = {}; const have = id => bag[id] ?? (bag[id] = [0, 3, 8, 14, 25, 40, 2, 60, 11][(id * 7919) % 9]);

  let sel = 24, tab = 'rec', q = '', onlyFit = true, skSel = null;
  const job = () => J[sel], my = () => mine[sel];
  function lvlOf(id){ return mine[id]?.lvl || 0; }
  function xpLine(id){ const m = mine[id], l = m.lvl; if (l >= 100) return { pct: 100, txt: 'Nivel máximo' };
    const a = XP[l - 1], b = XP[l]; return { pct: Math.round((m.xp - a) / (b - a) * 100), txt: `${fmtN(m.xp)} / ${fmtN(b)} XP` }; }
  const card = id => { if (!id) return `<div class="of-card empty"><i></i><span><b>Hueco libre</b><small>Aprende un oficio con su maestro</small></span></div>`;
    const j = J[id], x = xpLine(id);
    return `<button class="of-card" data-job="${id}" aria-pressed="${id === sel}"><img src="job/j${j.g}.webp" alt=""><span><b title="${esc(j.n)}">${esc(j.n)}</b><small>Nivel ${lvlOf(id)}</small><i class="bar"><i style="width:${x.pct}%"></i></i></span></button>`; };

  // ---------- Ventana Oficios ----------
  function render(){
    const s = slots(); if (!mine[sel]) sel = s.craft[0];
    const j = job(), m = my(), x = xpLine(sel), n = cases(m.lvl);
    const harvest = j.skills.filter(k => k.res), crafts = j.skills.filter(k => k.recipes?.length), others = j.skills;
    if (tab === 'har' && !harvest.length) tab = 'rec';
    if (tab === 'rec' && !crafts.length) tab = harvest.length ? 'har' : 'hab';
    const tabs = [['har', 'Recolección', harvest.length], ['rec', 'Recetas', crafts.length], ['hab', 'Habilidades', 1]].filter(t => t[2]);
    const spec = j.spec ? `<span class="of-chip">Especialización de ${esc(J[j.spec]?.n || 'Forjador de Espadas')}</span>` : '';
    body.innerHTML = `<div class="of">
      <div class="of-slots">
        <div class="of-grp"><h5>Oficios <small>${s.craft.length} de 3</small></h5><div class="of-row">${[0, 1, 2].map(i => card(s.craft[i])).join('')}</div></div>
        <div class="of-grp"><h5>Especializaciones <small>${s.spec.length} de 3</small></h5><div class="of-row">${[0, 1, 2].map(i => card(s.spec[i])).join('')}</div></div>
      </div>
      <div class="of-top"><img src="job/j${j.g}.webp" alt=""><div class="of-who"><h4>${esc(j.n)} <span>nivel ${m.lvl}</span></h4>
          <div class="of-xp" data-tip="<b>Experiencia de oficio</b><small>${x.txt}</small>"><i style="width:${x.pct}%"></i><span>${x.txt}</span></div>
          <div class="of-chips">${crafts.length ? `<span class="of-chip">${n} casillas en el taller</span><span class="of-chip">XP x${RATE} en Pippop</span>` : ''}${spec}</div></div></div>
      <div class="of-tabs" role="tablist">${tabs.map(([k, t, c]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${t}${k !== 'hab' ? ` <small>${c === 1 && k === 'rec' ? crafts[0].recipes.length : k === 'rec' ? crafts.reduce((a, k) => a + k.recipes.length, 0) : c}</small>` : ''}</button>`).join('')}</div>
      <div class="of-pane" id="ofPane">${tab === 'har' ? paneHar(harvest) : tab === 'rec' ? paneRec(crafts) : paneHab(others)}</div></div>`;
    if (tab === 'rec') { const i = body.querySelector('#ofQ'); i.value = q; }
  }
  function paneHar(list){
    const l = my().lvl;
    return `<div class="of-har">${list.slice().sort((a, b) => a.lvl - b.lvl).map(k => { const ok = l >= k.lvl, max = Math.max(1, k.base + Math.floor(l / 5)), t = (12000 - l * 100) / 1000;
      return `<div class="of-hr${ok ? '' : ' lock'}"><span class="of-ic">${icon(k.res.id)}</span><span class="of-nm"><b>${esc(k.io)}</b><small>${k.res.n === k.io ? 'Recurso' : 'Da: ' + esc(k.res.n)}</small></span>
        <span class="of-kv"><em>Nivel</em>${k.lvl}</span><span class="of-kv"><em>Cantidad</em>${ok ? `1 a ${max}` : '-'}</span><span class="of-kv"><em>Tiempo</em>${ok ? t.toLocaleString('es') + ' s' : '-'}</span>
        <span class="of-kv"><em>XP</em>${ok ? k.xp * RATE : '-'}</span>${ok ? '' : `<span class="of-lock">Desde el nivel ${k.lvl}</span>`}</div>`; }).join('')}</div>`;
  }
  function paneRec(crafts){
    const l = my().lvl, n = cases(l);
    if (!skSel || !crafts.find(k => k.id === skSel)) skSel = crafts[0].id;
    const sk = crafts.find(k => k.id === skSel);
    const qq = q.trim().toLowerCase();
    const rows = sk.recipes.filter(r => (!onlyFit || r.ing.length <= n) && (!qq || r.n.toLowerCase().includes(qq) || r.ing.some(i => i.n.toLowerCase().includes(qq))))
      .sort((a, b) => a.ing.length - b.ing.length || a.l - b.l);
    return `<div class="of-tool">${crafts.length > 1 ? `<div class="of-seg" role="group" aria-label="Habilidad">${crafts.map(k => `<button data-sk="${k.id}" aria-pressed="${k.id === skSel}">${esc(k.d)}</button>`).join('')}</div>` : `<span class="of-sk">${esc(sk.d)} <small>en ${esc(sk.io)}</small></span>`}
        <input id="ofQ" placeholder="Buscar receta o ingrediente" aria-label="Buscar receta o ingrediente">
        <label class="of-chk"><input type="checkbox" id="ofFit" ${onlyFit ? 'checked' : ''}> Solo hasta ${n} casillas</label></div>
      <div class="of-recs" role="list">${rows.map(r => { const k = r.ing.length, ok = k <= n, can = ok && r.ing.every(i => have(i.id) >= i.q);
        return `<div class="of-rc${ok ? '' : ' lock'}" role="listitem"><span class="of-ic big">${icon(r.id)}</span><span class="of-nm"><b>${esc(r.n)}</b><small>Objeto de nivel ${r.l}</small></span>
          <span class="of-ing">${r.ing.map(i => `<span class="of-in${have(i.id) >= i.q ? '' : ' miss'}" data-tip="<b>${esc(i.n)}</b><small>Tienes ${have(i.id)} · hacen falta ${i.q}</small>">${icon(i.id)}<b>${i.q}</b></span>`).join('')}</span>
          <span class="of-go">${ok ? `<button class="of-btn${can ? '' : ' sec'}" data-craft="${r.id}">${can ? 'Al taller' : 'Ver en el taller'}</button><small>${k} casillas · ${xpCraft(l, k) * RATE} XP</small>` : `<small class="of-need">Pide nivel ${needLvl(k)}</small>`}</span></div>`; }).join('') || '<p class="of-empty">Ninguna receta coincide con la búsqueda.</p>'}</div>`;
  }
  function paneHab(list){
    const l = my().lvl, n = cases(l);
    return `<ul class="of-hab">${list.map(k => `<li><b>${esc(k.d)}${k.res ? ' ' + esc(k.io) : ''}</b><small>${k.res ? (l >= k.lvl ? `Recurso: ${esc(k.res.n)} · desde el nivel ${k.lvl}` : `Se desbloquea a nivel ${k.lvl}`) : `En: ${esc(k.io)}${k.recipes?.length ? ` · ${k.recipes.length} recetas · hasta ${n} casillas · éxito 100 %` : ''}`}</small></li>`).join('')}</ul>
      <p class="of-note">Las especializaciones (forjamagia) se desbloquean con el oficio base a nivel 65 y se trabajan en la ventana de forjamagia.</p>`;
  }
  const W = window.gwMake('ofi', 'Oficios', 'J', 230, 18, 820, 614, render); const body = W.body;
  body.addEventListener('click', e => {
    const c = e.target.closest('[data-job]'); if (c) { sel = +c.dataset.job; skSel = null; q = ''; render(); return; }
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); return; }
    const s = e.target.closest('[data-sk]'); if (s) { skSel = +s.dataset.sk; render(); return; }
    const r = e.target.closest('[data-craft]'); if (r) openTaller(sel, skSel, +r.dataset.craft);
  });
  body.addEventListener('input', e => { if (e.target.id === 'ofQ') { q = e.target.value; const p = $('ofPane'), pos = e.target.selectionStart; p.innerHTML = paneRec(job().skills.filter(k => k.recipes?.length)); const i = $('ofQ'); i.value = q; i.focus(); i.setSelectionRange(pos, pos); }
    if (e.target.id === 'ofFit') { onlyFit = e.target.checked; render(); } });

  // ---------- Taller ----------
  let T = null;            // { job, sk, put: [{id, q}], times, busy }
  const TW = window.gwMake('taller', 'Taller', '', 300, 80, 700, 470, renderTaller); const tb = TW.body;
  function openTaller(jobId, skId, recipe){
    const sk = J[jobId].skills.find(k => k.id === skId) || J[jobId].skills.find(k => k.recipes?.length);
    T = { job: jobId, sk, put: [], times: 1, busy: false, last: null };
    if (recipe) { const r = sk.recipes.find(x => x.id === recipe); T.put = r.ing.map(i => ({ id: i.id, q: Math.min(i.q, have(i.id)) })).filter(p => p.q); }
    TW.el.querySelector('.gw-h').firstChild.textContent = `Taller · ${sk.io} `;
    window.gwHide('taller'); window.gwShow('taller');
  }
  const match = () => T.sk.recipes.find(r => r.ing.length === T.put.length && r.ing.every(i => T.put.some(p => p.id === i.id && p.q === i.q)));
  const maxTimes = () => T.put.length ? Math.min(...T.put.map(p => Math.floor(have(p.id) / p.q))) : 0;
  function renderTaller(){
    if (!T) return; const l = mine[T.job].lvl, n = cases(l), r = match(), mt = maxTimes(); T.times = Math.max(1, Math.min(T.times, mt || 1));
    const ings = [...new Map(T.sk.recipes.flatMap(x => x.ing).map(i => [i.id, i])).values()].filter(i => have(i.id)).sort((a, b) => a.l - b.l || a.n.localeCompare(b.n));
    const xp = r ? xpCraft(l, r.ing.length) * RATE : 0;
    tb.innerHTML = `<div class="tl">
      <div class="tl-work"><div class="tl-head"><img src="job/j${J[T.job].g}.webp" alt=""><span><b>${esc(T.sk.d)}</b><small>${esc(J[T.job].n)} nivel ${l} · ${n} casillas</small></span></div>
        <div class="tl-grid" style="--n:${n}">${Array.from({ length: n }, (_, i) => { const p = T.put[i]; return p ? `<button class="tl-c full" data-out="${i}" data-tip="<b>${esc(itemName(p.id))}</b><small>Clic: quitar uno · Mayús + clic: quitar todos</small>">${icon(p.id)}<b>${p.q}</b></button>` : '<span class="tl-c"></span>'; }).join('')}</div>
        <div class="tl-res ${r || (T.last && !T.put.length) ? 'ok' : T.put.length ? 'bad' : ''}">${r ? `<span class="of-ic big">${icon(r.id)}</span><span><b>${esc(r.n)}</b><small>Éxito 100 % · ${xp} XP por objeto</small></span>` : T.last && !T.put.length ? `<span class="of-ic big">${icon(T.last.r.id)}</span><span><b>Fabricado: ${T.last.times} × ${esc(T.last.r.n)}</b><small>Ya no te quedan ingredientes para otro</small></span>` : `<span class="tl-q">?</span><span><b>${T.put.length ? 'Combinación desconocida' : 'Pon los ingredientes'}</b><small>${T.put.length ? 'No es ninguna receta de este taller' : 'Clic en un ingrediente de la bolsa'}</small></span>`}</div>
        <div class="tl-acts"><div class="tl-rep" role="group" aria-label="Repetir"><span>Repetir</span><button data-rep="-1" aria-label="Uno menos">−</button><b id="tlTimes">${T.times}</b><button data-rep="1" aria-label="Uno más">+</button><button data-rep="max">Máx. ${mt}</button></div>
          <button class="btn sec" data-clear ${T.put.length ? '' : 'disabled'}>Vaciar</button><button class="btn go" data-make ${r && !T.busy ? '' : 'disabled'}>Fabricar</button></div>
        <div class="tl-prog" id="tlProg" hidden><i></i><span></span></div></div>
      <div class="tl-bag"><h5>Ingredientes en la bolsa</h5><div class="tl-items">${ings.map(i => `<button class="tl-it" data-in="${i.id}" data-tip="<b>${esc(i.n)}</b><small>Tienes ${have(i.id)} · clic: poner uno, Mayús + clic: poner diez</small>">${icon(i.id)}<b>${have(i.id)}</b></button>`).join('') || '<p class="of-empty">No llevas ingredientes de este taller.</p>'}</div></div></div>`;
  }
  const NAMES = {}; Object.values(J).forEach(j => j.skills.forEach(k => (k.recipes || []).forEach(r => { NAMES[r.id] = r.n; r.ing.forEach(i => { NAMES[i.id] = i.n; }); })));
  const itemName = id => NAMES[id] || `#${id}`;
  tb.addEventListener('click', async e => {
    if (!T || T.busy) return; const n = cases(mine[T.job].lvl);
    const a = e.target.closest('[data-in]'); if (a) { const id = +a.dataset.in, p = T.put.find(x => x.id === id), k = e.shiftKey ? 10 : 1;
      if (p) p.q = Math.min(have(id), p.q + k); else if (T.put.length < n) T.put.push({ id, q: Math.min(have(id), k) }); else return chat('error', `El taller solo tiene ${n} casillas a tu nivel.`); return renderTaller(); }
    const o = e.target.closest('[data-out]'); if (o) { const p = T.put[+o.dataset.out]; p.q = e.shiftKey ? 0 : p.q - 1; T.put = T.put.filter(x => x.q > 0); return renderTaller(); }
    const rp = e.target.closest('[data-rep]'); if (rp) { const v = rp.dataset.rep; T.times = v === 'max' ? maxTimes() : T.times + +v; return renderTaller(); }
    if (e.target.closest('[data-clear]')) { T.put = []; return renderTaller(); }
    if (e.target.closest('[data-make]')) {
      const r = match(); if (!r) return; T.busy = true; const times = T.times, l0 = mine[T.job].lvl;
      tb.querySelectorAll('button').forEach(b => { b.disabled = true; }); const pg = $('tlProg'); pg.hidden = false;
      for (let i = 1; i <= times; i++) { pg.querySelector('span').textContent = `Fabricando ${i} de ${times}…`; pg.querySelector('i').style.width = '0%'; await new Promise(res => requestAnimationFrame(res));
        pg.querySelector('i').style.transition = 'none'; pg.querySelector('i').style.width = '0%'; void pg.offsetWidth; pg.querySelector('i').style.transition = `width ${times > 5 ? 180 : 450}ms linear`; pg.querySelector('i').style.width = '100%';
        await new Promise(res => setTimeout(res, times > 5 ? 190 : 470));
        r.ing.forEach(g => { bag[g.id] = have(g.id) - g.q; }); bag[r.id] = have(r.id) + 1; gain(T.job, xpCraft(mine[T.job].lvl, r.ing.length) * RATE); }
      chat('info', `Has fabricado <b>${times} × ${esc(r.n)}</b>.`);
      if (mine[T.job].lvl > l0) toast(`<b>¡${esc(J[T.job].n)} sube a nivel ${mine[T.job].lvl}!</b><span>${cases(mine[T.job].lvl) > cases(l0) ? `Ahora tienes ${cases(mine[T.job].lvl)} casillas en el taller` : 'Sigue así'}</span>`);
      T.busy = false; T.last = { r, times }; T.put = r.ing.every(g => have(g.id) >= g.q) ? r.ing.map(g => ({ id: g.id, q: g.q })) : []; renderTaller(); window.gwRender('ofi');
    }
  });
  function gain(id, xp){ const m = mine[id]; m.xp += xp; while (m.lvl < 100 && m.xp >= XP[m.lvl]) m.lvl++; }

  // ---------- Pestaña #oficios ----------
  function demo(k){ document.querySelectorAll('[data-of]').forEach(b => b.setAttribute('aria-pressed', b.dataset.of === k)); }
  const DEMO = {
    ofi: () => { window.gwHide('taller'); sel = 11; tab = 'rec'; window.gwHide('ofi'); window.gwShow('ofi'); },
    har: () => { window.gwHide('taller'); sel = 24; tab = 'har'; window.gwHide('ofi'); window.gwShow('ofi'); },
    yun: () => openTaller(11, 20, J[11].skills[0].recipes.filter(r => r.ing.length <= cases(mine[11].lvl) && r.ing.every(i => have(i.id) >= i.q)).sort((a, b) => b.l - a.l)[0]?.id),
    hor: () => { if (!mine[25]) dispatchEvent(new CustomEvent('job-learned', { detail: 25 })); openTaller(25, 27, J[25].skills.find(k => k.id === 27).recipes.find(r => r.ing.length <= 2 && r.ing.every(i => have(i.id) >= i.q))?.id); }
  };
  document.querySelectorAll('[data-of]').forEach(b => b.onclick = () => { DEMO[b.dataset.of](); demo(b.dataset.of); });
  window.ofRoute = on => { $('navOf').hidden = !on; if (on) { DEMO.ofi(); demo('ofi'); } else { window.gwHide('taller'); } };
})();

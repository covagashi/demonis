// ---- Diálogos con PNJ (#dialogos): Kelog Korflex y el Sacerdote pintados en el mapa 7411 ----
// Datos reales de NPCS (dump: npcs, npc_template, npc_questions, npc_reponses_actions; lang npc y dialog es).
// Protocolo que imita: DC<npc> abre, DQ<pregunta>|<respuestas> pregunta, DR<pregunta>|<respuesta> responde, DV cierra.
// Acciones de respuesta: 1 = ir a otra pregunta (o DV, cerrar), 6 = aprender oficio, 102 = boda, 103 = divorcio.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const chat = html => dispatchEvent(new CustomEvent('hud-chat', { detail: { g: 'info', html } }));
  const toast = html => { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = $('scr-hud'), world = $('hdWorld');
  const known = new Set();                      // oficios aprendidos en esta sesión de la maqueta

  // ---------- PNJ en el mapa ----------
  const SCALE = 80 / 372;                        // mismo tamaño que los personajes del render (muñeco de clase = 372 px)
  const pins = {};
  for (const [id, n] of Object.entries(NPCS)) {
    const cv = document.createElement('canvas'); cv.className = 'dl-npc'; cv.setAttribute('aria-hidden', 'true');
    world.appendChild(cv);
    window.pjDraw(cv, n.gfx, [null, null, null], n.dir).then(f => {
      const w = f.w * SCALE, h = f.h * SCALE;
      cv.style.cssText = `left:${n.x - w / 2}px;top:${n.y - h}px;width:${w}px;height:${h}px`;
    }).catch(() => {});
    const bub = document.createElement('div'); bub.className = 'dl-bub'; bub.hidden = true; bub.setAttribute('aria-hidden', 'true');
    bub.style.cssText = `left:${n.x}px;top:${n.y - 98}px`;
    bub.innerHTML = '<svg viewBox="0 0 30 26"><path d="M4 2h22a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H13l-6 5v-5H4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z" fill="#E7E2CD" stroke="#47382D" stroke-width="2"/><circle cx="9" cy="10.5" r="1.8" fill="#47382D"/><circle cx="15" cy="10.5" r="1.8" fill="#47382D"/><circle cx="21" cy="10.5" r="1.8" fill="#47382D"/></svg>';
    world.appendChild(bub);
    const soon = { dis: 'En la maqueta de comercio' };
    const btn = window.hudAddActor({ x: n.x, y: n.y - 34, kind: 'npc', name: n.name, sub: 'PNJ',
      items: () => n.menu.map(m => m === 'Hablar' ? [m, { act: () => open(id) }] : m === 'Comprar/Vender' && window.gwShow ? [m, { act: () => window.gwShow('tienda') }] : m === 'Intercambiar' && window.gwShow ? [m, { act: () => window.gwShow('inter') }] : [m, soon]) });
    btn.addEventListener('dblclick', e => { e.preventDefault(); window.hudCtxClose(); open(id); });
    pins[id] = { cv, bub, btn };
  }

  // ---------- Ventana del diálogo ----------
  const box = document.createElement('section'); box.className = 'dl'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'dlName');
  box.innerHTML = `
    <div class="dl-face"><div class="dl-art"><img id="dlArt" alt=""></div><div class="dl-name" id="dlName"></div></div>
    <div class="dl-talk">
      <button class="dl-x" id="dlX" aria-label="Terminar la conversación">✕</button>
      <div class="dl-text" id="dlText" aria-live="polite"></div>
      <div class="dl-skip" id="dlSkip" hidden>Clic o Espacio para ver todo el texto</div>
      <ol class="dl-ans" id="dlAns" aria-label="Respuestas"></ol>
    </div>`;
  host.appendChild(box);

  let cur = null, q = null, typing = null, full = '';
  function open(id){
    window.hudCtxClose(); const n = NPCS[id];
    if (cur && cur !== id) pins[cur].bub.hidden = true;
    cur = id; pins[id].bub.hidden = false; pins[id].cv.classList.add('on');
    $('dlArt').src = typeof A === 'function' ? A(n.art) : n.art; $('dlName').textContent = n.name;
    box.hidden = false; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    ask(n.first);
  }
  function close(){
    if (!cur) return; stopType(); pins[cur].bub.hidden = true; pins[cur].cv.classList.remove('on');
    box.hidden = true; cur = null; q = null; demo('');
  }
  function ask(id){
    q = NPCS[cur].tree[id]; stopType();
    const ans = q.answers.length ? q.answers : [{ id: 0, text: 'Terminar la conversación', act: [[1, 'DV']], end: true }];
    $('dlAns').innerHTML = ans.map((a, i) => {
      const k = kind(a);
      return `<li><button data-i="${i}" class="${k.cls}"><b>${i + 1}</b><span>${esc(a.text)}</span>${k.tag ? `<em>${k.tag}</em>` : ''}</button></li>`;
    }).join('');
    $('dlAns').querySelectorAll('button').forEach(b => b.onclick = () => answer(ans[+b.dataset.i]));
    $('dlAns').classList.remove('on'); $('dlText').scrollTop = 0;
    type(q.text);
  }
  // Etiqueta de lo que hace cada respuesta (el cliente original no la enseña; aquí ayuda a decidir)
  function kind(a){
    const [t, arg] = a.act[0] || [1, 'DV'];
    if (a.end) return { cls: 'end' };
    if (t === 1 && arg === 'DV') return { cls: 'end', tag: 'Fin' };
    if (t === 1) return { cls: '' };
    if (t === 6) return { cls: 'do', tag: 'Oficio' };
    if (t === 102) return { cls: 'do', tag: 'Boda' };
    if (t === 103) return { cls: 'do', tag: '50.000 K' };
    return { cls: 'do', tag: 'Acción' };
  }
  function answer(a){
    const [t, arg] = a.act[0] || [1, 'DV'];
    if (t === 1 && arg !== 'DV' && NPCS[cur].tree[arg]) return ask(arg);
    if (t === 6) {
      const job = 'Panadero';
      if (known.has(job)) chat(`Ya conoces el oficio de <b>${job}</b>.`);
      else { known.add(job); dispatchEvent(new CustomEvent('job-learned', { detail: 25 })); chat(`Has aprendido el oficio de <b>${job}</b>. Kelog te da un <b>Rodillo del Panadero</b>.`); toast(`<b>Nuevo oficio: ${job}</b><span>Nivel 1 · Rodillo del Panadero en el inventario</span>`); }
    }
    if (t === 102) chat('Para casaros tenéis que estar los dos delante del Sacerdote, cada uno en su casilla y con vuestras alianzas.');
    if (t === 103) chat('No estás casado: no hay nada que divorciar.');
    close();
  }

  // ---------- Texto que aparece poco a poco (Espacio o clic lo enseña entero) ----------
  function type(s){
    full = s; const el = $('dlText');
    if (calm) { el.textContent = s; return done(); }
    let i = 0; el.textContent = ''; $('dlSkip').hidden = s.length < 120;
    typing = setInterval(() => { i = Math.min(s.length, i + 3); el.textContent = s.slice(0, i); if (i >= s.length) done(); }, 30);
  }
  function stopType(){ if (typing) clearInterval(typing); typing = null; }
  function done(){ stopType(); $('dlText').textContent = full; $('dlSkip').hidden = true; $('dlAns').classList.add('on');
    $('dlAns').querySelector('button')?.focus({ preventScroll: true }); }
  $('dlText').addEventListener('click', () => typing && done());
  $('dlX').onclick = close;
  document.addEventListener('keydown', e => {
    if (box.hidden || e.target.closest('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.stopPropagation(); return close(); }
    if (e.key === ' ' && typing) { e.preventDefault(); return done(); }
    const n = +e.key; const b = n >= 1 && n <= 9 && $('dlAns').querySelectorAll('button')[n - 1];
    if (b) { e.preventDefault(); if (typing) done(); b.click(); }
  }, true);

  // ---------- Pestaña #dialogos y barra de pruebas ----------
  function demo(k){ document.querySelectorAll('[data-dl]').forEach(b => b.setAttribute('aria-pressed', b.dataset.dl === k)); }
  const DEMO = { kelog: () => open('51'), cura: () => open('163'), menu: () => { close(); const r = pins['51'].btn.getBoundingClientRect(); pins['51'].btn.dispatchEvent(new MouseEvent('contextmenu', { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true })); } };
  document.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => { DEMO[b.dataset.dl](); demo(b.dataset.dl); });
  window.dlRoute = (on, combat) => {
    $('navDl').hidden = !on;
    Object.values(pins).forEach(p => { p.cv.hidden = p.btn.hidden = combat; });
    if (!on || combat) close();
    if (on && !cur) { open('51'); demo('kelog'); }
  };
})();

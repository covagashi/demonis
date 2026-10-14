/* Demonis documentation — 2026-09-04. Read-only navigation and search. */
(function (root) {
    'use strict';
    const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');
    const search = (entries, query, includeHistory = false) => {
        const words = normalize(query).trim().split(/\s+/).filter(Boolean);
        if (!words.length) return [];
        return entries.filter(entry => (includeHistory || !entry.historical) && words.every(word => normalize(entry.title + ' ' + entry.text).includes(word)))
            .map(entry => ({ entry, score: words.reduce((score, word) => score + (normalize(entry.title).includes(word) ? 10 : 1), 0) }))
            .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, 'fr'))
            .map(result => result.entry);
    };
    const target = (anchors, hash) => {
        try { const id = decodeURIComponent(hash.replace(/^#/, '')); return Object.prototype.hasOwnProperty.call(anchors, id) ? anchors[id] : null; } catch (_) { return null; }
    };
    if (typeof module === 'object' && module.exports) { module.exports = { normalize, search, target }; return; }
    const data = root.DemonisDocsIndex;
    if (!data) return;
    const input = document.getElementById('docSearch'), historyOption = document.getElementById('docHistory');
    const results = document.getElementById('docResults'), status = document.getElementById('docSearchStatus');
    const reset = document.getElementById('docReset'), content = document.getElementById('guide-content');
    const outline = document.querySelector('.doc-sidebar details');
    if (outline && root.matchMedia('(max-width: 800px)').matches) outline.open = false;
    function revealHash() {
        const destination = target(data.anchors, location.hash);
        if (document.body.dataset.docPage === 'index' && destination && !destination.startsWith('index.html#')) {
            location.replace(new URL(destination, location.href).href); return;
        }
        let id; try { id = decodeURIComponent(location.hash.slice(1)); } catch (_) { return; }
        const element = document.getElementById(id);
        if (!element) return;
        for (let parent = element.parentElement; parent; parent = parent.parentElement) if (parent.tagName === 'DETAILS') parent.open = true;
    }
    const node = (tag, text, className) => { const el = document.createElement(tag); el.textContent = text; if (className) el.className = className; return el; };
    function update() {
        const query = input.value.trim();
        results.replaceChildren(); results.hidden = !query; content.hidden = Boolean(query); reset.hidden = !query;
        if (!query) { status.textContent = ''; return; }
        const matches = search(data.entries, query, historyOption.checked);
        status.textContent = `${matches.length} rubrique${matches.length === 1 ? '' : 's'} trouvée${matches.length === 1 ? '' : 's'}${historyOption.checked ? ', historique inclus' : ', hors historique'}.`;
        results.append(node('h2', 'Résultats dans la documentation'));
        if (!matches.length) { results.append(node('p', 'Aucun résultat. Essayez un mot plus court, un nom de commande ou incluez l’historique technique.')); return; }
        const list = document.createElement('ul'); list.className = 'doc-result-list';
        for (const entry of matches) {
            const item = document.createElement('li'), link = node('a', entry.title);
            link.href = entry.url; item.append(node('p', entry.group, 'doc-result-group'), link, node('p', entry.summary)); list.append(item);
        }
        results.append(list);
    }
    function clear() { input.value = ''; update(); }
    input.addEventListener('input', update); historyOption.addEventListener('change', update);
    reset.addEventListener('click', () => { clear(); input.focus(); });
    input.addEventListener('keydown', event => { if (event.key === 'Escape') { clear(); event.preventDefault(); } });
    window.addEventListener('hashchange', () => { clear(); revealHash(); });
    document.addEventListener('click', event => {
        const link = event.target.closest('a[href^="#"]');
        if (link && input.value) clear();
    });
    revealHash();
})(typeof window === 'object' ? window : globalThis);

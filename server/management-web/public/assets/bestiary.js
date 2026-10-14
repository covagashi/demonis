/*
Version: 1.3.7
Author: Demonis contributor
Script/File: bestiary.js
Description: Affiche le Bestiaire Demonis par grade avec filtres sur drops natifs et Smart Loot, puis enrichit les cartes de statistiques avec des icônes dédiées.
Run as: Navigateur
Context: JavaScript ES2020 / réseau local
*/
(() => {
    'use strict';

    const byId = (id) => document.querySelector(id);
    const query = byId('#query');
    const region = byId('#region');
    const zone = byId('#zone');
    const gfxId = byId('#gfxId');
    const gfxFilter = byId('#gfxFilter');
    const levelMin = byId('#levelMin');
    const levelMax = byId('#levelMax');
    const dropItem = byId('#dropItem');
    const dropFilter = byId('#dropFilter');
    const dropSuggestions = byId('#dropSuggestions');
    const lootSource = byId('#lootSource');
    const lootSourceFilter = byId('#lootSourceFilter');
    const results = byId('#results');
    const detail = byId('#detail');
    const schemaNote = byId('#schemaNote');

    let mapping = {};
    let itemLookupTimer = null;
    let currentMonsterData = null;
    let geography = {areas: [], zones: []};
    let searchRevision = 0;

    const iconMap = {
        'Points de vie': 'pv',
        'PA': 'pa',
        'PM': 'pm',
        'Initiative': 'ii',
        'Expérience': 'lvl',
        'Force': 'fo',
        'Sagesse': 'sa',
        'Intelligence': 'in',
        'Chance': 'ch',
        'Agilité': 'ag',
        'Neutre': 'rn',
        'Terre': 'rt',
        'Feu': 'rf',
        'Eau': 're',
        'Air': 'ra',
        'Esquive PA': 'epa',
        'Esquive PM': 'epm',
        'Dommages': 'dmg',
        '% dommages': 'dmg',
        'Soins': 'so',
        'Créatures invocables': 'ic'
    };

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
    const imageUrl = (gfx) => gfx ? `assets/bestiary-images/${encodeURIComponent(gfx)}.png?v=frigost-v2` : 'assets/monster-placeholder.svg';
    const statIconUrl = (code) => `assets/stats/${encodeURIComponent(code)}.png`;

    function statIcon(label) {
        const code = iconMap[label] || null;
        return code
            ? `<img class="stat-icon" loading="lazy" src="${statIconUrl(code)}" alt="${escapeHtml(label)}">`
            : '';
    }

    async function api(url) {
        const response = await fetch(url, { cache: 'no-store' });
        const raw = await response.text();
        let data;
        try { data = JSON.parse(raw); }
        catch { throw new Error(`Réponse JSON invalide du Bestiaire (HTTP ${response.status}).`); }
        if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
        return data;
    }

    function levelText(row) {
        const levels = mapping.derivedLevels ? row[mapping.derivedLevels] : [];
        if (Array.isArray(levels) && levels.length) {
            return levels.length === 1 ? `Niv. ${levels[0]}` : `Niv. ${levels[0]}–${levels[levels.length - 1]}`;
        }
        return mapping.level && row[mapping.level] != null ? `Niv. ${row[mapping.level]}` : '';
    }

    function searchUrl() {
        const params = new URLSearchParams({ action: 'search', q: query.value });
        if (region.value) params.set('region', region.value);
        if (zone.value) params.set('zone', zone.value);
        if (!gfxFilter.hidden && gfxId.value) params.set('gfxId', gfxId.value);
        if (levelMin.value) params.set('levelMin', levelMin.value);
        if (levelMax.value) params.set('levelMax', levelMax.value);
        if (!dropFilter.hidden && dropItem.value) params.set('dropItem', dropItem.dataset.selectedId || dropItem.value);
        if (!lootSourceFilter.hidden && lootSource.value) params.set('lootSource', lootSource.value);
        return `/api/bestiary?${params.toString()}`;
    }

    async function search() {
        const revision = ++searchRevision;
        results.innerHTML = '<p class="muted">Chargement…</p>';
        try {
            const data = await api(searchUrl());
            if (revision !== searchRevision) return;
            byId('#resultCount').textContent = `${data.rows.length} monstre(s) affiché(s) — liste complète des résultats`;
            mapping = data.mapping;
            if (data.dropSearch && dropItem.value.trim()) {
                const resolved = (data.dropSearch.items || []).map((item) => `${item.name} [ID ${item.id}]`).join(', ');
                const nativeCount = (data.dropSearch.nativeMonsterIds || []).length;
                const smartCount = (data.dropSearch.smartMonsterIds || []).length;
                schemaNote.textContent = resolved
                    ? `Objet résolu : ${resolved} · ${nativeCount} provenance(s) native(s) · ${smartCount} provenance(s) Smart Loot.`
                    : `Aucun objet de la base ne correspond à « ${dropItem.value.trim()} ».`;
            }

            results.innerHTML = data.rows.map((row) => {
                const gfx = mapping.gfx ? row[mapping.gfx] : null;
                const level = levelText(row);
                const id = row[mapping.id];
                return `<button type="button" class="monster-row" data-id="${escapeHtml(id)}">
                    <span class="monster-thumb-wrap"><img class="monster-thumb" loading="lazy" src="${imageUrl(gfx)}" onerror="this.onerror=null;this.src='assets/monster-placeholder.svg'" alt=""></span>
                    <span class="monster-id">#${escapeHtml(id)}</span>
                    <span class="monster-summary"><strong>${escapeHtml(row[mapping.name])}</strong><span class="monster-tags">${gfx != null ? `<span class="tag">GFX ${escapeHtml(gfx)}</span>` : ''}${level ? `<span class="tag">${escapeHtml(level)}</span>` : ''}${mapping.family && row[mapping.family] != null ? `<span class="tag">Famille ${escapeHtml(row[mapping.family])}</span>` : ''}</span></span>
                    <span class="monster-open">Ouvrir la fiche →</span>
                </button>`;
            }).join('') || '<p class="muted">Aucun résultat.</p>';
            results.querySelectorAll('[data-id]').forEach((row) => row.addEventListener('click', () => openMonster(row.dataset.id)));
        } catch (error) {
            if (revision !== searchRevision) return;
            byId('#resultCount').textContent = '';
            results.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
        }
    }

    function technicalGrid(monster) {
        return `<dl class="technical-grid">${Object.entries(monster)
            .filter(([key]) => !key.startsWith('_demonis_'))
            .map(([key, value]) => `<div><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(Array.isArray(value) ? value.join(' | ') : value)}</dd></div>`)
            .join('')}</dl>`;
    }

    function itemTitle(itemName, itemId) {
        return `<div class="drop-item-name"><strong>${escapeHtml(itemName || 'Objet non résolu')}</strong>${itemId ? `<span>ID ${escapeHtml(itemId)}</span>` : ''}</div>`;
    }

    const lootPercent = (value) => value != null && value !== '' && Number.isFinite(Number(value))
        ? `${Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 6 })} %` : '—';

    function smartLootCards(rows) {
        if (!rows.length) return '<p class="muted">Aucune règle Smart Loot pour cette provenance.</p>';
        return `<div class="drop-card-grid">${rows.map((rule) => {
            const status = rule.item_missing ? 'Objet absent' : rule.excluded ? 'Exclue'
                : String(rule.enabled) !== '1' ? 'Désactivée' : rule.effective_enabled === false ? 'Global désactivé' : 'Active';
            return `<article class="drop-card smart ${status === 'Active' ? 'enabled' : ''}">
            <div class="drop-card-head"><span class="loot-item-icon ${rule.item_icon ? '' : 'missing'}"><span aria-label="Icône indisponible">◇</span>${rule.item_icon ? `<img loading="lazy" src="${escapeHtml(rule.item_icon)}" alt="" onerror="this.parentElement.classList.add('missing');this.remove()">` : ''}</span>${itemTitle(rule.item_name, rule.item_template_id)}<span class="status-pill ${status === 'Active' ? '' : 'neutral'}">${status}</span></div>
            <div class="monster-tags"><span class="tag">Niveau ${escapeHtml(rule.item_level ?? '—')}</span><span class="tag">${escapeHtml(rule.item_type_name ?? (rule.item_type != null ? `Type ${rule.item_type}` : 'Type inconnu'))}</span></div>
            <div class="drop-stats">
                <span><small>Taux de base</small><strong>${escapeHtml(lootPercent(rule.chance_percent))}</strong></span>
                <span><small>Prospection du groupe min.</small><strong>${escapeHtml(rule.min_prospecting)}</strong></span>
                <span><small>Quantité</small><strong>${escapeHtml(rule.min_quantity)}–${escapeHtml(rule.max_quantity)}</strong></span>
            </div>
            ${rule.item_conditions ? `<p class="drop-note">Conditions d'équipement : ${escapeHtml(rule.item_conditions)}</p>` : ''}
            ${rule.item_client_level != null && rule.item_client_level !== rule.item_level ? `<p class="drop-note">Niveau serveur : ${escapeHtml(rule.item_level)} · niveau affiché par le client : ${escapeHtml(rule.item_client_level)}. Le niveau serveur détermine les règles de jeu.</p>` : ''}
            ${rule.notes ? `<p class="drop-note">${escapeHtml(rule.notes)}</p>` : ''}
        </article>`; }).join('')}</div>`;
    }

    function smartLootNotice() {
        const context = currentMonsterData?.smartLootContext;
        if (!context) return '';
        return `<p class="smartloot-runtime-note">Couche additive ${context.enabled ? 'activée' : 'désactivée'} : les drops classiques restent conservés.
            Taux affichés avant multiplicateur global ×${escapeHtml(context.multiplier)}${context.respectProspecting ? ' et prospection individuelle' : ''}.
            Un jet indépendant par règle, monstre vaincu et joueur éligible ; la quantité affichée s'applique à chaque jet.
            ${context.pityThreshold > 1 ? `Garantie existante après ${escapeHtml(context.pityThreshold)} combats éligibles sans SmartLoot : les taux de base ne représentent donc pas seuls la fréquence réelle.` : 'Garantie désactivée.'}</p>`;
    }

    function nativeGradeDropCards(rows) {
        if (!rows.length) return '<p class="muted">Aucun drop natif pour ce monstre.</p>';
        return `<div class="drop-card-grid">${rows.map((drop) => `<article class="drop-card native">
            ${itemTitle(drop.itemName, drop.itemId)}
            <div class="drop-stats">
                <span><small>Taux de ce niveau</small><strong>${drop.rate != null ? `${escapeHtml(drop.rate)}%` : 'Non exposé'}</strong></span>
                ${drop.minProspecting != null ? `<span><small>Prospection min.</small><strong>${escapeHtml(drop.minProspecting)}</strong></span>` : ''}
                ${drop.maxQuantity != null ? `<span><small>Quantité max.</small><strong>${escapeHtml(drop.maxQuantity)}</strong></span>` : ''}
            </div>
        </article>`).join('')}</div>`;
    }

    function valueCards(values, emptyText = 'Aucune donnée structurée pour ce niveau.') {
        if (!Array.isArray(values) || !values.length) return `<p class="muted">${escapeHtml(emptyText)}</p>`;
        return `<div class="grade-value-grid">${values.map((entry) => {
            const icon = statIcon(entry.label);
            return `<article class="grade-value-card${icon ? ' with-icon' : ''}">${icon}<div><span>${escapeHtml(entry.label)}</span><strong>${escapeHtml(entry.value ?? '—')}</strong></div></article>`;
        }).join('')}</div>`;
    }

    function metricCards(grade) {
        const metrics = [
            ['Points de vie', grade.hp],
            ['PA', grade.pa],
            ['PM', grade.pm],
            ['Initiative', grade.initiative],
            ['Expérience', grade.xp],
        ];
        return `<div class="grade-metric-grid">${metrics.map(([label, value]) => `<article class="grade-metric${statIcon(label) ? ' with-icon' : ''}">${statIcon(label)}<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value ?? '—')}</strong></div></article>`).join('')}</div>`;
    }

    function spellCards(spells) {
        if (!Array.isArray(spells) || !spells.length) return '<p class="muted">Aucun sort structuré pour ce niveau.</p>';
        return `<div class="spell-card-grid">${spells.map((spell) => `<article class="spell-card"><strong>${escapeHtml(spell.name || `Sort #${spell.id}`)}</strong><span>ID ${escapeHtml(spell.id)}${spell.level != null ? ` · Niveau ${escapeHtml(spell.level)}` : ''}</span></article>`).join('')}</div>`;
    }

    function renderGrade(index) {
        if (!currentMonsterData) return;
        const grade = currentMonsterData.grades[index];
        if (!grade) return;

        detail.querySelectorAll('[data-grade-index]').forEach((button) => {
            button.classList.toggle('active', Number(button.dataset.gradeIndex) === index);
            button.setAttribute('aria-selected', Number(button.dataset.gradeIndex) === index ? 'true' : 'false');
        });

        const panel = detail.querySelector('#gradePanel');
        panel.innerHTML = `
            <div class="selected-grade-title"><div><p class="eyebrow">GRADE ${escapeHtml(grade.index)}</p><h3>Niveau ${escapeHtml(grade.level ?? grade.index)}</h3></div><span class="grade-chip">${escapeHtml(grade.hp ?? '—')} PV</span></div>
            ${metricCards(grade)}
            <section class="grade-section"><div class="grade-section-title"><h3>Caractéristiques</h3><span>Valeurs du niveau sélectionné</span></div>${valueCards(grade.stats)}</section>
            <section class="grade-section"><div class="grade-section-title"><h3>Résistances & esquives</h3><span>Valeurs du grade</span></div>${valueCards(grade.resistances)}</section>
            ${Array.isArray(grade.statsInfo) && grade.statsInfo.length ? `<section class="grade-section"><div class="grade-section-title"><h3>Bonus du monstre</h3><span>Dommages, soins et invocations</span></div>${valueCards(grade.statsInfo)}</section>` : ''}
            <section class="grade-section"><div class="grade-section-title"><h3>Sorts</h3><span>${escapeHtml((grade.spells || []).length)} sort(s)</span></div>${spellCards(grade.spells)}</section>
            <section class="grade-section"><div class="grade-section-title"><h3>Drops natifs</h3><span>Taux correspondant au niveau ${escapeHtml(grade.level ?? grade.index)}</span></div>${nativeGradeDropCards(grade.nativeDrops || [])}</section>
            <section class="grade-section"><div class="grade-section-title"><h3>SmartLoot — ${(grade.smartLoot || []).length && grade.smartLoot.every(row => row.item_equipment) ? 'équipements complets' : 'équipements et règles supplémentaires'}</h3><span>Distinct des drops classiques</span></div>${smartLootNotice()}${smartLootCards(grade.smartLoot || [])}</section>
        `;
    }

    function bindGradeTabs() {
        detail.querySelectorAll('[data-grade-index]').forEach((button) => {
            button.addEventListener('click', () => renderGrade(Number(button.dataset.gradeIndex)));
        });
    }

    async function openMonster(id) {
        detail.hidden = false;
        detail.innerHTML = '<p class="muted">Chargement de la fiche…</p>';

        try {
            const data = await api(`/api/bestiary?action=monster&id=${encodeURIComponent(id)}`);
            currentMonsterData = data;
            const monster = data.monster;
            const gfx = data.mapping.gfx ? monster[data.mapping.gfx] : null;
            const grades = Array.isArray(data.grades) ? data.grades : [];
            const levels = grades.map((grade) => grade.level).filter((level) => level != null);
            const levelLabel = levels.length ? (levels.length === 1 ? `${levels[0]}` : `${levels[0]} à ${levels[levels.length - 1]}`) : 'Non exposé';
            const familyValue = data.mapping.family ? monster[data.mapping.family] : null;
            const nativeCount = data.nativeDrops?.normalized?.length || 0;
            const smartCount = data.smartLoot?.filter((row) => row.effective_enabled ?? String(row.enabled) === '1').length || 0;

            const gradeTabs = grades.length
                ? grades.map((grade, index) => `<button type="button" class="grade-tab ${index === 0 ? 'active' : ''}" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}" data-grade-index="${index}"><span>Niv.</span><strong>${escapeHtml(grade.level ?? grade.index)}</strong><small>${escapeHtml(grade.hp ?? '—')} PV</small></button>`).join('')
                : '<span class="muted">Aucun grade structuré.</span>';

            detail.innerHTML = `
                <div class="detail-head codex-head">
                    <div class="detail-image-wrap"><img class="monster-image" src="${imageUrl(gfx)}" onerror="this.onerror=null;this.src='assets/monster-placeholder.svg'" alt=""></div>
                    <div class="codex-title">
                        <p class="eyebrow">MONSTRE #${escapeHtml(monster[data.mapping.id])}</p>
                        <h2>${escapeHtml(monster[data.mapping.name])}${data.smartLootContext?.boss ? ' <span class="tag">Boss Frigost</span>' : ''}</h2>
                        <div class="monster-tags">${gfx != null ? `<span class="tag">GFX ${escapeHtml(gfx)}</span>` : ''}<span class="tag">Niveaux ${escapeHtml(levelLabel)}</span>${familyValue != null ? `<span class="tag">Famille ${escapeHtml(familyValue)}</span>` : ''}</div>
                    </div>
                    <div class="codex-counters"><div><strong>${escapeHtml(grades.length)}</strong><span>Grades</span></div><div><strong>${escapeHtml(nativeCount)}</strong><span>Drops natifs</span></div><div><strong>${escapeHtml(smartCount)}</strong><span>Smart Loot actifs</span></div></div>
                </div>

                <div class="grade-tabs" role="tablist" aria-label="Niveaux du monstre">${gradeTabs}</div>
                <section id="gradePanel" class="grade-panel"></section>

                <details class="technical-details">
                    <summary>Vue technique brute</summary>
                    <p class="muted">Données MariaDB originales conservées pour diagnostic. La présentation par niveau ci-dessus est la vue de référence.</p>
                    ${technicalGrid(monster)}
                </details>
            `;

            bindGradeTabs();
            if (grades.length) renderGrade(0);
            detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (error) {
            detail.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
        }
    }

    function configureFilters(data) {
        const schema = data.schema;
        const filters = data.filters || {};
        gfxFilter.hidden = !filters.gfx;
        dropFilter.hidden = !filters.dropItem;
        lootSourceFilter.hidden = !(filters.nativeDrop || filters.smartLoot);
        levelMin.closest('.filter-field').hidden = !filters.level;
        levelMax.closest('.filter-field').hidden = !filters.level;

        geography = data.geography || {areas: [], zones: []};
        geography.areas.sort((a,b) => a.name.localeCompare(b.name,'fr')).forEach((entry) => region.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.name)}</option>`));
        region.insertAdjacentHTML('beforeend', '<option value="-1">Sans localisation connue</option>');
        refreshZones();
        if (filters.nativeDrop) lootSource.insertAdjacentHTML('beforeend', '<option value="native">Avec drop natif</option>');
        if (filters.smartLoot) lootSource.insertAdjacentHTML('beforeend', '<option value="smart">Avec Smart Loot actif</option>');

        const levelSource = schema.level || (schema.levelDerived ? `dérivé de ${schema.grades}` : 'non disponible');
        schemaNote.textContent = `Source réelle : ${schema.table} · niveaux ${levelSource} · recherche objet sur drops natifs et Smart Loot ${filters.smartLoot ? 'disponible' : 'indisponible'}.`;
    }

    async function lookupItems() {
        const value = dropItem.value.trim();
        dropItem.dataset.selectedId = '';
        if (value.length < 2) {
            dropSuggestions.hidden = true;
            return;
        }

        try {
            const data = await api(`/api/bestiary?action=lookup-items&q=${encodeURIComponent(value)}`);
            dropSuggestions.innerHTML = data.rows.slice(0, 8).map((row) => `<button type="button" class="item-suggestion" data-item-id="${row.id}" data-item-name="${escapeHtml(row.name)}"><span class="item-suggestion-name">${escapeHtml(row.name)}</span><span class="item-suggestion-id">#${row.id}</span></button>`).join('');
            dropSuggestions.hidden = !data.rows.length;
            dropSuggestions.querySelectorAll('[data-item-id]').forEach((button) => button.addEventListener('click', () => {
                dropItem.value = button.dataset.itemName;
                dropItem.dataset.selectedId = button.dataset.itemId;
                dropSuggestions.hidden = true;
                search();
            }));
        } catch {
            dropSuggestions.hidden = true;
        }
    }

    function refreshZones() {
        const selected = zone.value;
        const entries = geography.zones.filter((entry) => !region.value || String(entry.area) === region.value);
        zone.innerHTML = '<option value="">Toutes les zones</option>' + entries.sort((a,b) => a.name.localeCompare(b.name,'fr')).map((entry) => `<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.name)}</option>`).join('');
        if (entries.some((entry) => String(entry.id) === selected)) zone.value = selected;
        zone.disabled = region.value === '-1';
    }

    byId('#search').addEventListener('click', search);
    query.addEventListener('keydown', (event) => { if (event.key === 'Enter') search(); });
    dropItem.addEventListener('input', () => {
        clearTimeout(itemLookupTimer);
        itemLookupTimer = setTimeout(lookupItems, 180);
    });
    dropItem.addEventListener('keydown', (event) => { if (event.key === 'Enter') { dropSuggestions.hidden = true; search(); } });
    region.addEventListener('change', () => { refreshZones(); search(); });
    [zone, gfxId, levelMin, levelMax, lootSource].forEach((control) => control.addEventListener('change', search));

    api('/api/bestiary?action=meta')
        .then((data) => { configureFilters(data); return search(); })
        .catch((error) => { schemaNote.textContent = error.message; results.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`; });
})();

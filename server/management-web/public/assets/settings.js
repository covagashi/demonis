/*
Version: 1.3.7.1
Author: Demonis contributor
Script/File: settings.js
Description: Affiche une seule vue des parametres Login/Game et administre Smart Loot avec recherche assistee.
Run as: Navigateur
Context: JavaScript ES2021+ / réseau local
*/
(() => {
    'use strict';

    const csrf = document.body.dataset.csrf || '';
    const settingsRoot = document.querySelector('#settings');
    const engineNotice = document.querySelector('#engineNotice');
    const settingsCount = document.querySelector('#settingsCount');
    const settingsSearch = document.querySelector('#settingsSearch');
    const componentFilter = document.querySelector('#componentFilter');
    const categoryFilter = document.querySelector('#categoryFilter');
    const lootRoot = document.querySelector('#lootRules');
    const exclusionsRoot = document.querySelector('#lootExclusions');
    const lootPager = document.querySelector('#lootPager');
    const lootCount = document.querySelector('#lootCount');
    const lootPresetStatus = document.querySelector('#lootPresetStatus');
    const tabLootCount = document.querySelector('#tabLootCount');
    const lootSearch = document.querySelector('#lootSearch');
    const lootEnabled = document.querySelector('#lootEnabled');
    const message = document.querySelector('#message');

    let settingsData = [];
    let lootPage = 1;
    let lookupTimer = null;

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));

    const show = (text, error = false) => {
        message.textContent = text;
        message.className = `toast ${error ? 'toast-error' : 'toast-ok'}`;
        message.hidden = false;
        window.setTimeout(() => { message.hidden = true; }, 7000);
    };

    async function api(url, options = {}) {
        const response = await fetch(url, { cache: 'no-store', ...options });
        const raw = await response.text();
        let data;
        try { data = JSON.parse(raw); }
        catch {
            const preview = raw.replace(/\s+/g, ' ').trim().slice(0, 240);
            throw new Error(`Réponse JSON invalide (HTTP ${response.status})${preview ? ` : ${preview}` : ''}`);
        }
        if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
        return data;
    }

    function postBody(values = {}) {
        return new URLSearchParams({ csrf, ...values });
    }

    function bindPageTabs() {
        const tabs = [...document.querySelectorAll('[data-page-tab]')];
        const panels = [...document.querySelectorAll('[data-page-panel]')];

        tabs.forEach((tab) => {
            tab.addEventListener('click', () => {
                const target = tab.dataset.pageTab;
                tabs.forEach((item) => item.classList.toggle('active', item === tab));
                panels.forEach((panel) => { panel.hidden = panel.dataset.pagePanel !== target; });
            });
        });
    }

    function inputFor(setting) {
        if (setting.type === 'boolean') {
            return `<select data-value><option value="true" ${String(setting.value).toLowerCase() === 'true' ? 'selected' : ''}>Activé</option><option value="false" ${String(setting.value).toLowerCase() === 'false' ? 'selected' : ''}>Désactivé</option></select>`;
        }
        if (setting.type === 'list') {
            return `<select data-value>${(setting.choices || []).map((value) => `<option value="${escapeHtml(value)}" ${value === setting.value ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('')}</select>`;
        }
        const type = setting.secret ? 'password' : (setting.type === 'integer' || setting.type === 'number' ? 'number' : 'text');
        const min = setting.min != null ? ` min="${escapeHtml(setting.min)}"` : '';
        const max = setting.max != null ? ` max="${escapeHtml(setting.max)}"` : '';
        const step = setting.step != null ? ` step="${escapeHtml(setting.step)}"` : (setting.type === 'number' ? ' step="any"' : '');
        const input = `<input data-value type="${type}"${min}${max}${step} value="${setting.secret ? '' : escapeHtml(setting.value)}" placeholder="${setting.secret ? 'Laisser vide pour ne pas changer' : ''}">`;
        return setting.suffix ? `<span class="setting-input-wrap">${input}<span class="setting-suffix">${escapeHtml(setting.suffix)}</span></span>` : input;
    }

    function settingCard(setting) {
        const inferred = ['pattern', 'fallback'].includes(setting.descriptionSource);
        return `<article class="setting-card" data-component="${escapeHtml(setting.component)}" data-key="${escapeHtml(setting.key)}">
            <div class="setting-info">
                <div class="setting-title-line"><strong>${escapeHtml(setting.label)}</strong>${setting.secret ? '<span class="setting-badge secret">Secret</span>' : ''}${inferred ? '<span class="setting-badge inferred">Déduite</span>' : ''}</div>
                <code>${escapeHtml(setting.key)}</code>
                <p>${escapeHtml(setting.description)}</p>
                <small>Composant à redémarrer : ${escapeHtml(setting.restart)}</small>
            </div>
            <div class="setting-editor">${inputFor(setting)}<button type="button" class="button secondary" data-setting-save>Enregistrer</button></div>
        </article>`;
    }

    function bindSettingButtons(root) {
        root?.querySelectorAll('[data-setting-save]').forEach((button) => button.addEventListener('click', saveSetting));
    }

    function groupedSettings(rows, includeComponent = true) {
        const groups = {};
        rows.forEach((setting) => {
            const group = includeComponent ? `${setting.component} · ${setting.category}` : setting.category;
            (groups[group] ||= []).push(setting);
        });
        return Object.entries(groups).map(([group, values]) => `<details class="settings-group" open>
            <summary><span>${escapeHtml(group)}</span><span>${values.length} option${values.length > 1 ? 's' : ''}</span></summary>
            <div class="settings-group-content">${values.map(settingCard).join('')}</div>
        </details>`).join('');
    }

    function renderSettings() {
        const needle = settingsSearch.value.trim().toLowerCase();
        const component = componentFilter.value;
        const category = categoryFilter.value;
        const visible = settingsData.filter((setting) => {
            if (component && setting.component !== component) return false;
            if (category && setting.category !== category) return false;
            if (!needle) return true;
            return `${setting.key} ${setting.label} ${setting.description} ${setting.category}`.toLowerCase().includes(needle);
        });

        settingsRoot.innerHTML = groupedSettings(visible, true) || '<p class="settings-empty">Aucun paramètre ne correspond aux filtres.</p>';
        settingsCount.textContent = `${visible.length} / ${settingsData.length}`;
        bindSettingButtons(settingsRoot);
    }


    async function loadSettings() {
        const data = await api('/api/settings?action=list');
        settingsData = data.settings || [];
        engineNotice.className = `notice ${data.engineReady ? 'success' : 'warning'}`;
        engineNotice.innerHTML = data.engineReady
            ? '<strong>Smart Loot prêt.</strong> Le moteur Java est compilé. Son activation reste pilotée par <code>loot.global.enabled</code>.'
            : '<strong>Smart Loot indisponible.</strong> Le moteur Java n’est pas marqué prêt : son activation reste refusée.';

        const categories = [...new Set(settingsData.map((setting) => setting.category))].sort((a, b) => a.localeCompare(b, 'fr'));
        categoryFilter.innerHTML = '<option value="">Toutes les catégories</option>' + categories.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('');
        renderSettings();
    }

    async function saveSetting(event) {
        const row = event.target.closest('.setting-card');
        const input = row.querySelector('[data-value]');
        event.target.disabled = true;
        try {
            const data = await api('/api/settings?action=set', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: postBody({ component: row.dataset.component, key: row.dataset.key, value: input.value })
            });
            show(`${data.message}${data.restart ? ` Redémarrer ${data.restart}.` : ''}`);
            await loadSettings();
        } catch (error) { show(error.message, true); }
        finally { event.target.disabled = false; }
    }

    function entityIdentity(kind, id, name) {
        const label = name || (kind === 'monster' ? 'Monstre inconnu' : 'Objet inconnu');
        return `<span class="entity-identity"><strong>${escapeHtml(label)}</strong><span class="technical-id">ID ${escapeHtml(id || '—')}</span></span>`;
    }

    function ruleForm(rule = {}) {
        const enabled = String(rule.enabled ?? 0) === '1';
        return `<article class="loot-rule ${enabled ? 'is-enabled' : ''}" data-rule="${rule.id || 0}">
            <div class="loot-rule-title">
                <div class="loot-route">
                    ${entityIdentity('monster', rule.source_monster_id, rule.source_monster_name)}
                    <span class="loot-arrow">→</span>
                    ${entityIdentity('item', rule.item_template_id, rule.item_name)}
                </div>
                <div><span class="status-pill">${enabled ? 'Active' : 'Désactivée'}</span>${rule.id ? `<span class="technical-id rule-number">Règle #${escapeHtml(rule.id)}</span>` : ''}</div>
            </div>
            <div class="rule-grid">
                <label>Monstre source
                    <input class="entity-id-input" data-lookup-kind="monster" data-f="source_monster_id" inputmode="numeric" value="${escapeHtml(rule.source_monster_id || '')}" placeholder="ID du monstre">
                    <span class="entity-name-hint">${escapeHtml(rule.source_monster_name || 'Saisir un ID ou commencer une recherche')}</span>
                    <div class="entity-suggestions" hidden></div>
                </label>
                <label>Objet attribué
                    <input class="entity-id-input" data-lookup-kind="item" data-f="item_template_id" inputmode="numeric" value="${escapeHtml(rule.item_template_id || '')}" placeholder="ID de l'objet">
                    <span class="entity-name-hint">${escapeHtml(rule.item_name || 'Saisir un ID ou commencer une recherche')}</span>
                    <div class="entity-suggestions" hidden></div>
                </label>
                <label>Taux (%)<input data-f="chance_percent" type="number" min="0" max="100" step="0.0001" value="${escapeHtml(rule.chance_percent ?? 0)}"></label>
                <label>Prospection minimale<input data-f="min_prospecting" type="number" min="0" value="${escapeHtml(rule.min_prospecting ?? 0)}"></label>
                <label>Quantité min.<input data-f="min_quantity" type="number" min="1" value="${escapeHtml(rule.min_quantity ?? 1)}"></label>
                <label>Quantité max.<input data-f="max_quantity" type="number" min="1" value="${escapeHtml(rule.max_quantity ?? 1)}"></label>
            </div>
            <label>Note<input data-f="notes" value="${escapeHtml(rule.notes || '')}" placeholder="Contexte ou justification de la règle"></label>
            <div class="loot-actions"><label class="toggle-line"><input data-f="enabled" type="checkbox" ${enabled ? 'checked' : ''}> Règle active</label><button data-rule-save type="button" class="button primary">Enregistrer</button>${rule.id ? '<button class="button danger" data-rule-delete type="button">Supprimer</button>' : ''}</div>
        </article>`;
    }

    function exclusionForm(exclusion = {}) {
        return `<article class="loot-rule exclusion-card" data-exclusion="${exclusion.id || 0}">
            <div class="loot-rule-title"><div>${entityIdentity(exclusion.entity_type || 'monster', exclusion.entity_id, exclusion.entity_name)}</div><span class="status-pill neutral">Exclusion</span></div>
            <div class="rule-grid">
                <label>Type<select data-x="entity_type"><option value="monster" ${exclusion.entity_type === 'monster' ? 'selected' : ''}>Monstre</option><option value="item" ${exclusion.entity_type === 'item' ? 'selected' : ''}>Objet</option></select></label>
                <label>ID technique<input data-x="entity_id" type="number" min="1" value="${escapeHtml(exclusion.entity_id || '')}"><span class="entity-name-hint">${escapeHtml(exclusion.entity_name || 'Nom résolu après enregistrement')}</span></label>
            </div>
            <label>Raison<input data-x="reason" value="${escapeHtml(exclusion.reason || '')}" placeholder="Pourquoi cette entité doit être exclue"></label>
            <div class="loot-actions"><button data-exclusion-save type="button" class="button secondary">Enregistrer</button>${exclusion.id ? '<button class="button danger" data-exclusion-delete type="button">Supprimer</button>' : ''}</div>
        </article>`;
    }

    async function loadLoot(page = lootPage) {
        lootPage = page;
        const params = new URLSearchParams({ action: 'list', page: String(page), pageSize: '50' });
        if (lootSearch.value.trim()) params.set('q', lootSearch.value.trim());
        if (lootEnabled.value) params.set('enabled', lootEnabled.value);
        const data = await api(`/api/loot?${params.toString()}`);

        lootRoot.innerHTML = data.rules.length ? data.rules.map(ruleForm).join('') : '<p class="muted">Aucune règle Smart Loot pour ce filtre.</p>';
        exclusionsRoot.innerHTML = (data.exclusions || []).length ? data.exclusions.map(exclusionForm).join('') : '<p class="muted">Aucune exclusion Smart Loot.</p>';
        lootCount.textContent = `${data.pagination.total} règles`;
        tabLootCount.textContent = data.pagination.total ? String(data.pagination.total) : '';
        if (lootPresetStatus && data.preset) {
            const counts = data.preset.counts || {};
            const pityText = data.preset.pityEnabled
                ? ` · pity actif : garantie après ${escapeHtml(data.preset.pityThreshold)} combat(s) éligible(s) sans Smart Loot`
                : ' · pity désactivé';
            lootPresetStatus.className = `loot-preset-status ${data.preset.presetReady ? 'ready' : 'warning'}`;
            lootPresetStatus.innerHTML = `<strong>${data.preset.globalEnabled ? 'Smart Loot global activé' : 'Smart Loot global désactivé'}</strong><span>${escapeHtml(counts.autoCraft || 0)} règles recette/provenance · ${escapeHtml(counts.overrides || 0)} overrides métier · ${escapeHtml(counts.enabled || 0)} règles actives au total${counts.legacyNativePreset ? ` · <b>${escapeHtml(counts.legacyNativePreset)} ancien(s) preset(s) natif(s) à supprimer</b>` : ''}${pityText}</span>`;
        }
        lootPager.innerHTML = `<button class="button secondary" data-page="${Math.max(1, data.pagination.page - 1)}" ${data.pagination.page <= 1 ? 'disabled' : ''}>←</button><span>Page ${data.pagination.page} / ${data.pagination.pages}</span><button class="button secondary" data-page="${Math.min(data.pagination.pages, data.pagination.page + 1)}" ${data.pagination.page >= data.pagination.pages ? 'disabled' : ''}>→</button>`;
        bindLoot();
    }

    function bindLoot() {
        lootPager.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => loadLoot(Number(button.dataset.page))));
        lootRoot.querySelectorAll('[data-rule-save]').forEach((button) => button.addEventListener('click', saveRule));
        lootRoot.querySelectorAll('[data-rule-delete]').forEach((button) => button.addEventListener('click', deleteRule));
        exclusionsRoot.querySelectorAll('[data-exclusion-save]').forEach((button) => button.addEventListener('click', saveExclusion));
        exclusionsRoot.querySelectorAll('[data-exclusion-delete]').forEach((button) => button.addEventListener('click', deleteExclusion));
        document.querySelectorAll('.entity-id-input').forEach((input) => {
            input.addEventListener('input', handleEntityLookup);
            input.addEventListener('focus', handleEntityLookup);
        });
    }

    function handleEntityLookup(event) {
        const input = event.currentTarget;
        window.clearTimeout(lookupTimer);
        lookupTimer = window.setTimeout(() => lookupEntity(input), 180);
    }

    async function lookupEntity(input) {
        const query = input.value.trim();
        const suggestions = input.parentElement.querySelector('.entity-suggestions');
        const hint = input.parentElement.querySelector('.entity-name-hint');

        if (!query) {
            suggestions.hidden = true;
            return;
        }

        try {
            const data = await api(`/api/loot?action=lookup&kind=${encodeURIComponent(input.dataset.lookupKind)}&q=${encodeURIComponent(query)}`);
            if (/^\d+$/.test(query)) {
                const exact = data.rows.find((row) => String(row.id) === query);
                hint.textContent = exact ? exact.name : 'ID non trouvé dans la table de référence.';
            }

            suggestions.innerHTML = data.rows.map((row) => `<button type="button" data-entity-id="${row.id}" data-entity-name="${escapeHtml(row.name)}"><strong>${escapeHtml(row.name)}</strong><span>ID ${row.id}</span></button>`).join('');
            suggestions.hidden = !data.rows.length;

            suggestions.querySelectorAll('[data-entity-id]').forEach((button) => button.addEventListener('click', () => {
                input.value = button.dataset.entityId;
                hint.textContent = button.dataset.entityName;
                suggestions.hidden = true;
            }));
        } catch {
            suggestions.hidden = true;
        }
    }

    async function saveRule(event) {
        const row = event.target.closest('[data-rule]');
        const values = { id: row.dataset.rule };
        row.querySelectorAll('[data-f]').forEach((field) => { values[field.dataset.f] = field.type === 'checkbox' ? (field.checked ? '1' : '') : field.value; });
        try {
            const data = await api('/api/loot?action=save', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: postBody(values) });
            show(data.message); await loadLoot(lootPage);
        } catch (error) { show(error.message, true); }
    }

    async function deleteRule(event) {
        if (!window.confirm('Supprimer cette règle Smart Loot ?')) return;
        const id = event.target.closest('[data-rule]').dataset.rule;
        try {
            const data = await api('/api/loot?action=delete', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: postBody({ id }) });
            show(data.message); await loadLoot(lootPage);
        } catch (error) { show(error.message, true); }
    }

    async function saveExclusion(event) {
        const row = event.target.closest('[data-exclusion]');
        const values = { id: row.dataset.exclusion };
        row.querySelectorAll('[data-x]').forEach((field) => { values[field.dataset.x] = field.value; });
        try {
            const data = await api('/api/loot?action=save-exclusion', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: postBody(values) });
            show(data.message); await loadLoot(lootPage);
        } catch (error) { show(error.message, true); }
    }

    async function deleteExclusion(event) {
        if (!window.confirm('Supprimer cette exclusion ?')) return;
        const id = event.target.closest('[data-exclusion]').dataset.exclusion;
        try {
            const data = await api('/api/loot?action=delete-exclusion', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: postBody({ id }) });
            show(data.message); await loadLoot(lootPage);
        } catch (error) { show(error.message, true); }
    }

    document.querySelector('#newRule').addEventListener('click', () => {
        lootRoot.insertAdjacentHTML('afterbegin', ruleForm());
        bindLoot();
        lootRoot.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    document.querySelector('#newExclusion').addEventListener('click', () => {
        exclusionsRoot.insertAdjacentHTML('afterbegin', exclusionForm());
        bindLoot();
    });
    document.querySelector('#reloadSettings').addEventListener('click', loadSettings);
    document.querySelector('#restartGame').addEventListener('click', async () => {
        if (!window.confirm('Redémarrer le serveur Game maintenant ?')) return;
        try {
            const data = await api('/api/server', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: postBody({ action: 'restartGame' }) });
            show(data.message || 'Game redémarré.');
        } catch (error) { show(error.message, true); }
    });

    [settingsSearch, componentFilter, categoryFilter].forEach((control) => control.addEventListener(control.tagName === 'INPUT' ? 'input' : 'change', renderSettings));
    let lootSearchTimer;
    lootSearch.addEventListener('input', () => {
        clearTimeout(lootSearchTimer);
        lootSearchTimer = setTimeout(() => loadLoot(1), 250);
    });
    lootEnabled.addEventListener('change', () => loadLoot(1));

    bindPageTabs();
    Promise.all([loadSettings(), loadLoot(1)]).catch((error) => show(error.message, true));
})();

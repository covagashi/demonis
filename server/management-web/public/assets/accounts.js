/*
Version: 1.0.67
Author: Demonis contributor
Script/File: accounts.js
Description: Pilote la liste, la creation, la modification et le changement de mot de passe des comptes Demonis Admin.
Run as: Navigateur
Context: JavaScript moderne / reseau local
*/
(() => {
    'use strict';

    const csrf = document.body.dataset.csrf || '';
    const result = document.querySelector('#accountsResult');
    const count = document.querySelector('#accountsCount');
    const search = document.querySelector('#accountsSearch');
    const reload = document.querySelector('#accountsReload');
    const createButton = document.querySelector('#accountCreate');
    const modal = document.querySelector('#accountEditor');
    const closeButton = document.querySelector('#accountEditorClose');
    const title = document.querySelector('#accountEditorTitle');
    const form = document.querySelector('#accountForm');
    const passwordForm = document.querySelector('#accountPasswordForm');
    const passwordOpen = document.querySelector('#accountPasswordOpen');
    const passwordCancel = document.querySelector('#accountPasswordCancel');
    const createPasswordWrap = document.querySelector('#createPasswordWrap');
    const message = document.querySelector('#accountsMessage');
    let rows = [];
    let searchTimer = 0;

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));

    function showMessage(text, error = false) {
        message.textContent = text;
        message.classList.toggle('error', error);
        message.hidden = false;
        window.setTimeout(() => { message.hidden = true; }, 4200);
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {cache: 'no-store', ...options});
        const payload = await response.json().catch(() => ({ok:false,error:'Réponse JSON invalide.'}));
        if (!response.ok || !payload.ok) {
            throw new Error(payload.error || `HTTP ${response.status}`);
        }
        return payload;
    }

    function statusBadge(row) {
        if (Number(row.banned) === 1) return '<span class="account-state banned">Banni</span>';
        if (Number(row.admin) === 1 || Number(row.level) > 0) return '<span class="account-state gm">GM</span>';
        return '<span class="account-state active">Actif</span>';
    }

    function render() {
        count.textContent = `${rows.length} compte${rows.length > 1 ? 's' : ''}`;
        if (!rows.length) {
            result.innerHTML = '<p class="muted">Aucun compte trouvé.</p>';
            return;
        }
        result.innerHTML = `<div class="accounts-table-wrap"><table class="accounts-table"><thead><tr><th>GUID</th><th>Compte</th><th>Pseudo</th><th>État</th><th>GM</th><th>Points</th><th>Dernière connexion</th><th>IP</th><th>Action</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${Number(row.guid)}</td><td><strong>${escapeHtml(row.account)}</strong><small>${escapeHtml(row.email || '')}</small></td><td>${escapeHtml(row.pseudo)}</td><td>${statusBadge(row)}</td><td>${Number(row.level)}${Number(row.admin) === 1 ? ' · admin' : ''}</td><td>${Number(row.points)}</td><td>${escapeHtml(row.lastConnectionDate || '—')}</td><td>${escapeHtml(row.lastIP || '—')}</td><td><button class="button secondary compact" type="button" data-edit="${Number(row.guid)}">Modifier</button></td></tr>`).join('')}</tbody></table></div>`;
        result.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => openEdit(Number(button.dataset.edit))));
    }

    async function load() {
        result.textContent = 'Chargement…';
        try {
            const payload = await request(`/api/accounts?action=list&q=${encodeURIComponent(search.value.trim())}`);
            rows = payload.rows || [];
            render();
        } catch (error) {
            rows = [];
            count.textContent = 'Erreur';
            result.innerHTML = `<p class="notice error">${escapeHtml(error.message)}</p>`;
        }
    }

    function resetPasswordPanel() {
        passwordForm.hidden = true;
        passwordOpen.hidden = !document.querySelector('#accountGuid').value;
        document.querySelector('#newPassword').value = '';
    }

    function openCreate() {
        form.reset();
        document.querySelector('#accountGuid').value = '';
        document.querySelector('#accountLevel').value = '0';
        title.textContent = 'Nouveau compte';
        createPasswordWrap.hidden = false;
        document.querySelector('#accountPassword').required = true;
        passwordOpen.hidden = true;
        passwordForm.hidden = true;
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        document.querySelector('#accountName').focus();
    }

    function openEdit(guid) {
        const row = rows.find((item) => Number(item.guid) === Number(guid));
        if (!row) return;
        form.reset();
        document.querySelector('#accountGuid').value = String(row.guid);
        document.querySelector('#accountName').value = row.account || '';
        document.querySelector('#accountPseudo').value = row.pseudo || '';
        document.querySelector('#accountEmail').value = row.email || '';
        document.querySelector('#accountLevel').value = String(Number(row.level) || 0);
        document.querySelector('#accountAdmin').checked = Number(row.admin) === 1;
        document.querySelector('#accountBanned').checked = Number(row.banned) === 1;
        document.querySelector('#accountPassword').required = false;
        document.querySelector('#accountPassword').value = '';
        createPasswordWrap.hidden = true;
        title.textContent = `Modifier ${row.account}`;
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        resetPasswordPanel();
    }

    function closeModal() {
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
        form.reset();
        passwordForm.reset();
    }

    async function submitForm(event) {
        event.preventDefault();
        const guid = document.querySelector('#accountGuid').value;
        const data = new FormData(form);
        data.set('csrf', csrf);
        data.set('admin', document.querySelector('#accountAdmin').checked ? '1' : '0');
        data.set('banned', document.querySelector('#accountBanned').checked ? '1' : '0');
        const action = guid ? 'update' : 'create';
        if (guid) data.delete('password');
        try {
            const payload = await request(`/api/accounts?action=${action}`, {method:'POST', body:data});
            showMessage(payload.message || 'Compte enregistré.');
            closeModal();
            await load();
        } catch (error) {
            showMessage(error.message, true);
        }
    }

    async function submitPassword(event) {
        event.preventDefault();
        const guid = document.querySelector('#accountGuid').value;
        if (!guid) return;
        const data = new FormData(passwordForm);
        data.set('guid', guid);
        data.set('csrf', csrf);
        try {
            const payload = await request('/api/accounts?action=password', {method:'POST', body:data});
            showMessage(payload.message || 'Mot de passe modifié.');
            resetPasswordPanel();
        } catch (error) {
            showMessage(error.message, true);
        }
    }

    reload.addEventListener('click', load);
    createButton.addEventListener('click', openCreate);
    closeButton.addEventListener('click', closeModal);
    form.addEventListener('submit', submitForm);
    passwordForm.addEventListener('submit', submitPassword);
    passwordOpen.addEventListener('click', () => { passwordForm.hidden = false; document.querySelector('#newPassword').focus(); });
    passwordCancel.addEventListener('click', resetPasswordPanel);
    search.addEventListener('input', () => { window.clearTimeout(searchTimer); searchTimer = window.setTimeout(load, 250); });
    modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !modal.hidden) closeModal(); });
    load();
})();

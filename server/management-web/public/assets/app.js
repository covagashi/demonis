/*
Version: 1.0.117-r2
Author: Demonis contributor
Script/File: app.js
Description: Actualise l'état Demonis, grise les actions inutiles selon les services et déclenche les opérations serveur whitelistées depuis l'interface LAN.
Run as: Navigateur
Context: JavaScript ES2020 / réseau local
*/

(() => {
    'use strict';

    const csrf = document.body.dataset.csrf || '';
    const refreshButton = document.querySelector('#refreshButton');
    const startButton = document.querySelector('#startButton');
    const startGameButton = document.querySelector('#startGameButton');
    const saveButton = document.querySelector('#saveButton');
    const backupButton = document.querySelector('#backupButton');
    const stopGameButton = document.querySelector('#stopGameButton');
    const restartGameButton = document.querySelector('#restartGameButton');
    const stopButton = document.querySelector('#stopButton');
    const restartButton = document.querySelector('#restartButton');
    const lastRefresh = document.querySelector('#lastRefresh');
    const publicReadyBadge = document.querySelector('#publicReadyBadge');
    const controlBadge = document.querySelector('#controlBadge');
    const networkConfig = document.querySelector('#networkConfig');
    const loginControlStatus = document.querySelector('#loginControlStatus');
    const gameControlStatus = document.querySelector('#gameControlStatus');
    const lastBackupStatus = document.querySelector('#lastBackupStatus');
    const logSelect = document.querySelector('#logSelect');
    const logPath = document.querySelector('#logPath');
    const logOutput = document.querySelector('#logOutput');
    const logStorage = document.querySelector('#logStorage');
    const clearLogsButton = document.querySelector('#clearLogsButton');
    const hdvBotCount = document.querySelector('#hdvBotCount');
    const refreshHdvBotButton = document.querySelector('#refreshHdvBotButton');
    const clearHdvBotButton = document.querySelector('#clearHdvBotButton');
    const message = document.querySelector('#message');
    let actionRunning = false;
    let hdvGameControlReady = false; // DEMONIS_HDV_GAME_READY_GUARD_117
    let lastStatus = null;

    const showMessage = (text, error = false) => {
        message.textContent = text;
        message.classList.toggle('error', error);
        message.hidden = false;
        window.setTimeout(() => { message.hidden = true; }, 9000);
    };

    const callApi = async (url, options = {}) => {
        const response = await fetch(url, {
            cache: 'no-store',
            ...options
        });

        const raw = await response.text();

        if (!raw.trim()) {
            throw new Error(`Réponse vide de l’API (HTTP ${response.status}).`);
        }

        let data;

        try {
            data = JSON.parse(raw);
        } catch (error) {
            const preview = raw.replace(/\s+/g, ' ').trim().slice(0, 240);
            throw new Error(
                `Réponse JSON invalide de l’API (HTTP ${response.status})`
                + (preview ? ` : ${preview}` : '.')
            );
        }

        if (!response.ok || !data.ok) {
            throw new Error(data.error || `Erreur HTTP ${response.status}`);
        }

        return data;
    };

    const formatUptime = (seconds) => {
        if (!Number.isFinite(seconds)) return '';
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        if (days > 0) return `${days}j ${hours}h ${minutes}m`;
        if (hours > 0) return `${hours}h ${minutes}m`;
        return `${minutes}m`;
    };

    const updateStatusCard = (endpoint) => {
        const card = document.querySelector(`[data-service="${endpoint.name}"]`);
        if (!card) return;

        card.classList.toggle('ok', Boolean(endpoint.open));
        card.classList.toggle('down', !endpoint.open);

        const copy = card.querySelector('p');

        if (endpoint.open) {
            const uptime = formatUptime(Number(endpoint.uptimeSeconds));
            copy.textContent = `${endpoint.address}:${endpoint.port} · PID ${endpoint.pid} · ${endpoint.process || '?'}${uptime ? ` · ${uptime}` : ''}`;
        } else {
            copy.textContent = 'Arrêté';
        }
    };


    const applyActionAvailability = (status) => {
        const endpoints = Array.isArray(status?.endpoints) ? status.endpoints : null;
        const managedButtons = [
            startButton, startGameButton, saveButton, backupButton,
            stopGameButton, restartGameButton, stopButton, restartButton
        ].filter(Boolean);

        const setState = (button, enabled, reason = '') => {
            if (!button) return;
            button.dataset.stateDisabled = enabled ? 'false' : 'true';
            button.classList.toggle('state-disabled', !enabled);
            button.disabled = actionRunning || !enabled;
            button.title = !enabled && reason ? reason : '';
            button.setAttribute('aria-disabled', button.disabled ? 'true' : 'false');
        };

        if (!endpoints) {
            for (const button of managedButtons) {
                setState(button, false, 'État des services en cours de chargement ou indisponible.');
            }
            return;
        }

        const isOpen = (name) => Boolean(endpoints.find((endpoint) => endpoint.name === name)?.open);
        const mariaDb = isOpen('MariaDB');
        const login = isOpen('Login');
        const exchange = isOpen('Exchange');
        const game = isOpen('Game');
        const loginPairCoherent = login === exchange;
        const demonisCoreRunning = login || exchange || game;
        const demonisFullyRunning = login && exchange && game;

        setState(
            startButton,
            mariaDb && loginPairCoherent && !demonisFullyRunning,
            !mariaDb
                ? 'MariaDB doit être démarré avant Demonis.'
                : (!loginPairCoherent ? 'État Login/Exchange incohérent : actualisez ou utilisez le diagnostic.' : 'Demonis est déjà démarré.')
        );
        setState(
            startGameButton,
            mariaDb && login && exchange && !game,
            game ? 'Game est déjà démarré.' : 'MariaDB, Login et Exchange doivent être démarrés avant Game.'
        );
        setState(saveButton, game, 'Game est arrêté : aucune sauvegarde du monde à demander.');
        setState(backupButton, mariaDb, 'MariaDB est arrêté : le backup SQL est indisponible.');
        setState(stopGameButton, game, 'Game est déjà arrêté.');
        setState(restartGameButton, game, 'Game est arrêté : utilisez Démarrer Game.');
        setState(stopButton, demonisCoreRunning, 'Demonis est déjà arrêté.');
        setState(
            restartButton,
            mariaDb && demonisCoreRunning,
            !mariaDb ? 'MariaDB doit être démarré avant un redémarrage Demonis.' : 'Demonis est arrêté : utilisez Démarrer Demonis.'
        );
    };

    const syncHdvBotAvailability = () => {
        if (!hdvBotCount) return;

        if (!hdvGameControlReady) {
            hdvBotCount.textContent = 'Game arrêté';
            hdvBotCount.classList.remove('good');
            hdvBotCount.classList.add('pending');
        } else if (hdvBotCount.textContent === 'Game arrêté' || hdvBotCount.textContent === 'Game indisponible') {
            hdvBotCount.textContent = 'Prêt à actualiser';
            hdvBotCount.classList.remove('good');
            hdvBotCount.classList.add('pending');
        }

        if (refreshHdvBotButton) refreshHdvBotButton.disabled = !hdvGameControlReady || actionRunning;
        if (clearHdvBotButton) clearHdvBotButton.disabled = !hdvGameControlReady || actionRunning;
    };
    const refreshStatus = async () => {
        refreshButton.disabled = true;

        try {
            const data = await callApi('/api/server?action=status');
            const status = data.status;

            hdvGameControlReady = Boolean(status.management && status.management.gameControlReady);
            syncHdvBotAvailability();
            lastStatus = status;
            applyActionAvailability(status);

            for (const endpoint of status.endpoints) {
                updateStatusCard(endpoint);
            }

            lastRefresh.textContent = `Dernière actualisation : ${status.generatedAt}`;

            const ready = Boolean(status.network.publicConfigReady);
            publicReadyBadge.textContent = ready ? 'Config serveur prête' : 'Config serveur à adapter';
            publicReadyBadge.classList.toggle('good', ready);
            publicReadyBadge.classList.toggle('pending', !ready);

            const patched = Boolean(status.management.loginControlPatched && status.management.gameControlPatched);
            controlBadge.textContent = patched ? 'Patch Management présent' : 'Patch Management incomplet';
            controlBadge.classList.toggle('good', patched);
            controlBadge.classList.toggle('pending', !patched);

            loginControlStatus.textContent = status.management.loginControlReady
                ? 'Actif et prêt'
                : (status.management.loginControlPatched ? 'Patch présent · serveur arrêté' : 'Patch absent');

            gameControlStatus.textContent = status.management.gameControlReady
                ? 'Actif et prêt'
                : (status.management.gameControlPatched ? 'Patch présent · serveur arrêté' : 'Patch absent');

            const latest = status.management.latestBackup;
            lastBackupStatus.textContent = latest
                ? `${latest.createdAt} · ${(Number(latest.sizeBytes) / 1048576).toFixed(2)} Mo`
                : 'Aucun backup';

            networkConfig.textContent = [
                `Login bind : ${status.network.loginConfiguredBind ?? 'non lu'}`,
                `Game annoncé : ${status.network.gameAdvertisedHost ?? 'non lu'}`,
                ...status.network.natRequired.map((entry) => `NAT : ${entry}`)
            ].join('\n');
        } catch (error) {
            hdvGameControlReady = false;
            syncHdvBotAvailability();
            lastStatus = null;
            applyActionAvailability(null);
            showMessage(error.message, true);
            lastRefresh.textContent = 'Diagnostic indisponible';
        } finally {
            refreshButton.disabled = false;
        }
    };

    const loadLog = async () => {
        try {
            const data = await callApi(`/api/server?action=log&type=${encodeURIComponent(logSelect.value)}`);
            logPath.textContent = data.path || '';
            logOutput.textContent = data.content || '';
            logOutput.scrollTop = logOutput.scrollHeight;
        } catch (error) {
            logPath.textContent = '';
            logOutput.textContent = error.message;
        }
    };


    const formatBytes = (bytes) => {
        const value = Number(bytes) || 0;
        if (value < 1024) return `${value} o`;
        if (value < 1048576) return `${(value / 1024).toFixed(1)} Ko`;
        if (value < 1073741824) return `${(value / 1048576).toFixed(2)} Mo`;
        return `${(value / 1073741824).toFixed(2)} Go`;
    };

    const refreshLogStorage = async () => {
        if (!logStorage) return;
        try {
            const data = await callApi('/api/server?action=logsStatus');
            logStorage.textContent = `${data.files} fichier(s) · ${formatBytes(data.bytes)}`;
            logStorage.classList.remove('pending');
            logStorage.classList.add('good');
        } catch (error) {
            logStorage.textContent = 'État indisponible';
            logStorage.classList.add('pending');
        }
    };

    const refreshHdvBotStatus = async () => {
        if (!hdvBotCount) return null;

        // Le statut global est autoritaire : aucun appel HDV n'est émis si le Game est arrêté.
        if (!hdvGameControlReady) {
            syncHdvBotAvailability();
            return null;
        }

        try {
            const data = await callApi('/api/server?action=hdvBotStatus');
            hdvBotCount.textContent = `${data.count} offre(s) bot`;
            hdvBotCount.classList.remove('pending');
            hdvBotCount.classList.add('good');
            syncHdvBotAvailability();
            return Number(data.count) || 0;
        } catch (error) {
            hdvBotCount.textContent = 'Statut indisponible';
            hdvBotCount.classList.remove('good');
            hdvBotCount.classList.add('pending');
            if (clearHdvBotButton) clearHdvBotButton.disabled = true;
            return null;
        }
    };
    const clearHdvBotOffers = async () => {
        if (!clearHdvBotButton || actionRunning) return;

        await refreshStatus();
        const count = await refreshHdvBotStatus();
        if (count === null) {
            showMessage('Le Game doit être démarré pour contrôler les offres HDV système.', true);
            return;
        }
        if (count <= 0) {
            showMessage('Aucune offre HDV du bot à supprimer.');
            return;
        }
        if (!window.confirm(`Supprimer les ${count} offre(s) HDV générée(s) par le bot ?\n\nLes offres joueurs sont exclues par le double marquage système.`)) return;

        const original = clearHdvBotButton.textContent;
        actionRunning = true;
        clearHdvBotButton.disabled = true;
        clearHdvBotButton.textContent = 'Nettoyage…';
        try {
            const body = new URLSearchParams({ action: 'hdvBotClean', csrf });
            const data = await callApi('/api/server', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                body
            });
            showMessage(`${data.deletedOffers} offre(s) HDV du bot supprimée(s).`);
            await refreshHdvBotStatus();
        } catch (error) {
            showMessage(error.message, true);
        } finally {
            actionRunning = false;
            clearHdvBotButton.disabled = false;
            clearHdvBotButton.textContent = original;
            syncHdvBotAvailability();
        }
    };
    const clearLogs = async () => {
        if (!clearLogsButton || actionRunning) return;
        if (!window.confirm('Supprimer les fichiers de logs ?\n\nCette opération n’affecte pas les données du serveur. Les fichiers verrouillés seront ignorés.')) return;
        const original = clearLogsButton.textContent;
        actionRunning = true;
        clearLogsButton.disabled = true;
        clearLogsButton.textContent = 'Nettoyage…';
        try {
            const body = new URLSearchParams({ action: 'clearLogs', csrf });
            const data = await callApi('/api/server', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                body
            });
            showMessage(`${data.deletedFiles} fichier(s) supprimé(s) · ${formatBytes(data.deletedBytes)} libérés · ${data.skippedFiles} ignoré(s).`);
            await loadLog();
            await refreshLogStorage();
        } catch (error) {
            showMessage(error.message, true);
        } finally {
            actionRunning = false;
            clearLogsButton.disabled = false;
            clearLogsButton.textContent = original;
        }
    };

    const runAction = async ({ action, button, busyText, confirmText = '', fallbackMessage = '' }) => {
        if (confirmText && !window.confirm(confirmText)) return;
        if (actionRunning) return;

        const original = button.textContent;
        actionRunning = true;
        button.disabled = true;
        button.textContent = busyText;

        try {
            const body = new URLSearchParams({ action, csrf });
            const data = await callApi('/api/server', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
                },
                body
            });

            const detail = data.output ? `\n${data.output}` : '';
            showMessage(`${data.message || fallbackMessage}${detail}`.trim());
            await refreshStatus();
            await loadLog();
        } catch (error) {
            showMessage(error.message, true);
        } finally {
            actionRunning = false;
            button.textContent = original;
            applyActionAvailability(lastStatus);
        }
    };

    refreshButton.addEventListener('click', refreshStatus);
    logSelect.addEventListener('change', loadLog);
    if (clearLogsButton) clearLogsButton.addEventListener('click', clearLogs);
    if (refreshHdvBotButton) refreshHdvBotButton.addEventListener('click', async () => {
        await refreshStatus();
        await refreshHdvBotStatus();
    });
    if (clearHdvBotButton) clearHdvBotButton.addEventListener('click', clearHdvBotOffers);

    startButton.addEventListener('click', () => runAction({
        action: 'start', button: startButton, busyText: 'Démarrage…', fallbackMessage: 'Demonis démarré.'
    }));

    startGameButton.addEventListener('click', () => runAction({
        action: 'startGame', button: startGameButton, busyText: 'Démarrage…', fallbackMessage: 'Game démarré.'
    }));

    saveButton.addEventListener('click', () => runAction({
        action: 'save', button: saveButton, busyText: 'Sauvegarde…', fallbackMessage: 'Sauvegarde terminée.'
    }));

    backupButton.addEventListener('click', () => runAction({
        action: 'backup', button: backupButton, busyText: 'Backup…', fallbackMessage: 'Backup terminé.'
    }));

    stopGameButton.addEventListener('click', () => runAction({
        action: 'stopGame',
        button: stopGameButton,
        busyText: 'Arrêt…',
        confirmText: 'Arrêter le Game ? Les joueurs connectés seront expulsés après la sauvegarde du monde.',
        fallbackMessage: 'Game arrêté.'
    }));

    restartGameButton.addEventListener('click', () => runAction({
        action: 'restartGame',
        button: restartGameButton,
        busyText: 'Redémarrage…',
        confirmText: 'Redémarrer le Game maintenant ?',
        fallbackMessage: 'Game redémarré.'
    }));

    stopButton.addEventListener('click', () => runAction({
        action: 'stop',
        button: stopButton,
        busyText: 'Arrêt…',
        confirmText: 'Arrêter complètement Demonis ? Game sera sauvegardé puis Login/Exchange seront fermés.',
        fallbackMessage: 'Demonis arrêté.'
    }));

    restartButton.addEventListener('click', () => runAction({
        action: 'restart',
        button: restartButton,
        busyText: 'Redémarrage…',
        confirmText: 'Redémarrer complètement Demonis maintenant ?',
        fallbackMessage: 'Demonis redémarré.'
    }));

    applyActionAvailability(null);
    const refreshDashboardStatus = async () => {
        await refreshStatus();
        await refreshHdvBotStatus();
    };

    refreshDashboardStatus();
    loadLog();
    refreshLogStorage();

    window.setInterval(() => {
        if (!actionRunning) {
            refreshStatus();
        }
    }, 10000);
})();

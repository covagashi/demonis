/*
Version: 1.4.0.1
Author: Demonis contributor
Script/File: docs-video.js
Description: Charge les vidéos locales de documentation uniquement à la demande et bascule proprement vers YouTube en cas d'échec.
Run as: Navigateur
Context: JavaScript ES2020 / documentation locale Demonis
*/
(() => {
    'use strict';

    const cards = Array.from(document.querySelectorAll('[data-tutorial-video]'));

    const showFallback = (card, mount, button) => {
        mount.replaceChildren();
        const box = document.createElement('div');
        box.className = 'tutorial-player-error';

        const title = document.createElement('strong');
        title.textContent = 'Copie locale indisponible';

        const text = document.createElement('span');
        text.textContent = 'Le fichier MP4 est absent, inaccessible ou non lisible. Utilisez le bouton YouTube de cette carte.';

        box.append(title, text);
        mount.append(box);

        if (button) {
            button.disabled = true;
            button.textContent = 'Copie locale indisponible';
        }
    };

    for (const card of cards) {
        const mount = card.querySelector('[data-video-mount]');
        const button = card.querySelector('[data-video-local-button]');
        const localSrc = String(card.dataset.localSrc || '').trim();

        if (!mount || !button || !localSrc) continue;

        button.addEventListener('click', () => {
            if (card.dataset.localLoaded === '1') return;
            card.dataset.localLoaded = '1';

            const video = document.createElement('video');
            video.controls = true;
            video.preload = 'metadata';
            video.playsInline = true;
            video.setAttribute('aria-label', card.querySelector('h4')?.textContent || 'Tutoriel vidéo');

            const source = document.createElement('source');
            source.src = localSrc;
            source.type = 'video/mp4';

            let failed = false;
            const fail = () => {
                if (failed) return;
                failed = true;
                showFallback(card, mount, button);
            };

            source.addEventListener('error', fail, { once: true });
            video.addEventListener('error', fail, { once: true });
            video.addEventListener('loadedmetadata', () => {
                button.disabled = true;
                button.textContent = 'Copie locale chargée';
            }, { once: true });

            video.append(source);
            mount.replaceChildren(video);
            video.load();
        });
    }
})();

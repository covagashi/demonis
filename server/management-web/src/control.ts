/*
Script/File: control.ts
Description: Canal de contrôle local par fichiers (save/stop/hdv) des serveurs Game et Login — port de Invoke-DemonisGameSave, Invoke-DemonisGameStop, Invoke-DemonisLoginStop et Invoke-DemonisDirectMarker115.
*/

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';
import { portOpen, portOwner, processAlive, sleep, waitPort } from './ports.ts';
import { RuntimeError } from './properties.ts';

function readUtf8(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function removeQuietly(filePath: string): void {
  try {
    fs.rmSync(filePath, { force: true });
  } catch {
    // ignoré, comme -ErrorAction SilentlyContinue
  }
}

export function controlDir(component: 'Login' | 'Game'): string {
  const dir = component === 'Login' ? config.loginControlDir : config.gameControlDir;
  if (!fs.existsSync(dir)) {
    throw new RuntimeError(`Canal de contrôle ${component} introuvable : ${dir}`);
  }
  return dir;
}

/** Invoke-DemonisGameSave */
export async function gameSave(timeoutSeconds = 120): Promise<string> {
  if (!(await portOpen(config.gamePort))) {
    throw new RuntimeError('Le serveur Game est arrêté : aucune sauvegarde à chaud ne peut être demandée.');
  }
  const dir = controlDir('Game');
  const request = path.join(dir, 'save.request');
  const done = path.join(dir, 'save.done');
  const errorMarker = path.join(dir, 'save.error');

  removeQuietly(request);
  removeQuietly(done);
  removeQuietly(errorMarker);
  fs.writeFileSync(request, '');

  const deadline = Date.now() + timeoutSeconds * 1000;
  do {
    if (fs.existsSync(done)) return readUtf8(done) ?? '';
    if (fs.existsSync(errorMarker)) {
      throw new RuntimeError('Sauvegarde Game refusée ou en erreur : ' + (readUtf8(errorMarker) ?? ''));
    }
    await sleep(500);
  } while (Date.now() < deadline);

  throw new RuntimeError(`Timeout après ${timeoutSeconds} secondes en attente de save.done.`);
}

let stopLock = false;

/** Invoke-DemonisGameStop : jeton uuid|pid|expiration, jamais d'arrêt forcé. */
export async function gameStop(timeoutSeconds = 120): Promise<string> {
  if (!(await portOpen(config.gamePort))) return 'Game déjà arrêté.';

  const dir = controlDir('Game');
  const request = path.join(dir, 'stop.request');
  const accepted = path.join(dir, 'stop.accepted');
  const done = path.join(dir, 'stop.done');
  const errorMarker = path.join(dir, 'stop.error');

  if (stopLock) {
    throw new RuntimeError("Une autre demande d'arrêt Game est en cours, ou le verrou est inaccessible.");
  }
  stopLock = true;
  let token: string | null = null;
  let temporary: string | null = null;
  let acknowledged = false;

  try {
    const game = await portOwner(config.gamePort);
    if (game === null)
      throw new RuntimeError('Le processus Game ne peut pas être identifié. Aucun arrêt envoyé.');

    const expires = Date.now() + timeoutSeconds * 1000;
    token = `${crypto.randomUUID()}|${game.pid}|${expires}`;
    if (fs.existsSync(request)) {
      throw new RuntimeError(
        'Une demande stop.request existe déjà. Vérifier ses marqueurs avant de recommencer.',
      );
    }
    temporary = path.join(dir, `stop.${crypto.randomUUID().replace(/-/g, '')}.tmp`);
    fs.writeFileSync(temporary, token, 'utf8');
    fs.renameSync(temporary, request);
    temporary = null;

    const started = Date.now();
    do {
      const ackText = readUtf8(accepted);
      const doneText = readUtf8(done);
      const errorText = readUtf8(errorMarker);
      if (errorText && errorText.startsWith(token + '\n')) {
        throw new RuntimeError('Arrêt Game en erreur : ' + errorText.slice(token.length).trim());
      }
      if (ackText && ackText.startsWith(token + '\n')) acknowledged = true;
      if (!processAlive(game.pid)) {
        if (!acknowledged || !doneText || !doneText.startsWith(token + '\n')) {
          throw new RuntimeError(
            'Le processus Game est terminé sans confirmation complète de son arrêt propre.',
          );
        }
        if (await portOpen(config.gamePort)) {
          throw new RuntimeError(
            `Le Game initial est arrêté mais le port ${config.gamePort} a été repris par un autre processus.`,
          );
        }
        return doneText.slice(token.length).trim();
      }
      await sleep(250);
    } while (Date.now() - started < timeoutSeconds * 1000);

    if (!acknowledged) {
      throw new RuntimeError(
        `Le Game n'a pas accusé réception de stop.request après ${timeoutSeconds} secondes. Aucun arrêt forcé.`,
      );
    }
    throw new RuntimeError(
      `Le Game a accepté l'arrêt mais le processus n'est pas terminé après ${timeoutSeconds} secondes. ` +
        'Consulter stop.done, stop.error et les journaux ; aucun arrêt forcé.',
    );
  } finally {
    try {
      if (token) {
        const outstanding = readUtf8(request);
        if (outstanding !== null && outstanding.trim() === token) removeQuietly(request);
      }
      if (temporary) removeQuietly(temporary);
    } finally {
      stopLock = false;
    }
  }
}

/** Invoke-DemonisLoginStop */
export async function loginStop(timeoutSeconds = 45): Promise<string> {
  const loginOpen = await portOpen(config.loginPort);
  const exchangeOpen = await portOpen(config.exchangePort);
  if (!loginOpen && !exchangeOpen) return 'Login + Exchange déjà arrêtés.';
  if (loginOpen !== exchangeOpen) {
    throw new RuntimeError(
      `État Login incohérent avant arrêt : ports ${config.loginPort} et ${config.exchangePort}.`,
    );
  }

  const dir = controlDir('Login');
  const request = path.join(dir, 'stop.request');
  const accepted = path.join(dir, 'stop.accepted');
  removeQuietly(request);
  removeQuietly(accepted);
  fs.writeFileSync(request, '');

  const deadline = Date.now() + Math.min(10, timeoutSeconds) * 1000;
  do {
    if (fs.existsSync(accepted)) break;
    await sleep(250);
  } while (Date.now() < deadline);

  if (!fs.existsSync(accepted)) throw new RuntimeError("Le Login n'a pas accusé réception de stop.request.");

  const loginClosed = await waitPort(config.loginPort, false, timeoutSeconds);
  const exchangeClosed = await waitPort(config.exchangePort, false, 10);
  if (!loginClosed || !exchangeClosed) {
    throw new RuntimeError("Le Login a accepté l'arrêt mais Login ou Exchange écoute encore.");
  }
  return readUtf8(accepted) ?? '';
}

/** Invoke-DemonisDirectMarker115 (hdv-status / hdv-clean). */
async function directMarker(
  requestName: string,
  doneName: string,
  errorName: string,
  timeoutSeconds: number,
): Promise<string> {
  const dir = config.gameControlDir;
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new RuntimeError(`Canal ManagementControl introuvable : ${dir}. Le Game est-il démarré ?`);
  }
  const requestPath = path.join(dir, requestName);
  const donePath = path.join(dir, doneName);
  const errorPath = path.join(dir, errorName);

  removeQuietly(donePath);
  removeQuietly(errorPath);
  removeQuietly(requestPath);
  fs.writeFileSync(requestPath, new Date().toISOString(), 'utf8');

  const deadline = Date.now() + timeoutSeconds * 1000;
  while (Date.now() < deadline) {
    if (fs.existsSync(errorPath)) {
      const message = readUtf8(errorPath) ?? '';
      removeQuietly(requestPath);
      removeQuietly(donePath);
      removeQuietly(errorPath);
      throw new RuntimeError(message);
    }
    if (fs.existsSync(donePath)) {
      const message = readUtf8(donePath) ?? '';
      removeQuietly(requestPath);
      removeQuietly(donePath);
      removeQuietly(errorPath);
      return message;
    }
    await sleep(100);
  }
  removeQuietly(requestPath);
  throw new RuntimeError(`Aucune réponse du Game après ${timeoutSeconds} seconde(s) pour ${requestName}.`);
}

/** Get-HdvBotStatus-Demonis.ps1 */
export async function hdvBotStatus(): Promise<number> {
  const marker = await directMarker('hdv-status.request', 'hdv-status.done', 'hdv-status.error', 15);
  const m = /COUNT=(\d+)/.exec(marker);
  if (!m) throw new RuntimeError('Le Game a retourné un état HDV invalide.');
  return Number(m[1]);
}

/** Clear-HdvBotOffers-Demonis.ps1 */
export async function hdvBotClean(): Promise<number> {
  const marker = await directMarker('hdv-clean.request', 'hdv-clean.done', 'hdv-clean.error', 30);
  const m = /COUNT=(\d+)/.exec(marker);
  if (!m) throw new RuntimeError('Le Game a retourné un résultat de nettoyage HDV invalide.');
  return Number(m[1]);
}

/*
Script/File: routes/server.ts
Description: Expose au dashboard Demonis les actions whitelistées d'état, démarrage, sauvegarde, backup, arrêt, redémarrage, HDV bot et consultation des journaux (port de api.php).
*/

import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { config } from '../config.ts';
import { hdvBotClean, hdvBotStatus } from '../control.ts';
import { fail, getField, postField, requireCsrf, requirePost, sendJson, wrap } from '../http.ts';
import * as ops from '../ops.ts';

const router = Router();

function logDirectories(): Record<string, string> {
  return {
    Login: config.loginLogsDir,
    Game: config.gameLogsDir,
    Management: config.logsDir,
  };
}

interface LogFile {
  scope: string;
  path: string;
  size: number;
}

function collectLogFiles(): LogFile[] {
  const result: LogFile[] = [];
  for (const [scope, directory] of Object.entries(logDirectories())) {
    if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) continue;
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile()) result.push({ scope, path: full, size: fs.statSync(full).size });
      }
    };
    walk(directory);
  }
  return result;
}

/** Une opération longue à la fois, comme le verrou de session PHP ne l'imposait pas — mais Start/Stop concurrents sont dangereux. */
let operationRunning: string | null = null;

async function runExclusive<T>(name: string, task: () => Promise<T>): Promise<T> {
  if (operationRunning !== null) {
    fail(`Une opération est déjà en cours : ${operationRunning}.`, 409);
  }
  operationRunning = name;
  try {
    return await task();
  } finally {
    operationRunning = null;
  }
}

const operations: Record<string, { run: () => Promise<string[]>; message: string }> = {
  start: { run: () => ops.startAll(true), message: 'Démarrage Demonis terminé.' },
  startGame: { run: () => ops.startGame(), message: 'Démarrage Game terminé.' },
  save: { run: () => ops.save(), message: 'Sauvegarde du monde terminée.' },
  backup: { run: () => ops.backup(), message: 'Backup MariaDB terminé.' },
  stopGame: { run: () => ops.stopGame(), message: 'Game arrêté proprement.' },
  restartGame: { run: () => ops.restartGame(), message: 'Game redémarré.' },
  stop: { run: () => ops.stopAll(), message: 'Demonis arrêté proprement.' },
  restart: { run: () => ops.restartAll(true), message: 'Demonis redémarré.' },
};

const logPatterns: Record<string, RegExp> = {
  login: /^Login-Console-.*\.log$/,
  loginError: /^Login-Error-.*\.log$/,
  game: /^Game-Console-.*\.log$/,
  gameError: /^Game-Error-.*\.log$/,
};

router.all(
  '/',
  wrap(async (req, res) => {
    const action = String(getField(req, 'action') ?? postField(req, 'action') ?? '');

    if (action === 'logsStatus') {
      const files = collectLogFiles();
      sendJson(res, { ok: true, files: files.length, bytes: files.reduce((sum, f) => sum + f.size, 0) });
      return;
    }

    if (action === 'clearLogs') {
      requirePost(req);
      requireCsrf(req);
      const files = collectLogFiles();
      let deletedFiles = 0;
      let deletedBytes = 0;
      const skipped: string[] = [];
      for (const file of files) {
        try {
          fs.unlinkSync(file.path);
          deletedFiles++;
          deletedBytes += file.size;
        } catch {
          skipped.push(file.path);
        }
      }
      sendJson(res, {
        ok: true,
        message: 'Nettoyage des journaux terminé.',
        deletedFiles,
        deletedBytes,
        skippedFiles: skipped.length,
        skipped: skipped.slice(0, 20),
      });
      return;
    }

    if (action === 'hdvBotStatus') {
      let count: number;
      try {
        count = await hdvBotStatus();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, { ok: false, error: message || 'Impossible de compter les offres HDV système.' }, 503);
        return;
      }
      if (!Number.isInteger(count) || count < 0) fail('Compteur HDV système invalide.', 500);
      sendJson(res, { ok: true, count });
      return;
    }

    if (action === 'hdvBotClean') {
      requirePost(req);
      requireCsrf(req);
      let count: number;
      try {
        count = await hdvBotClean();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, { ok: false, error: message || 'Impossible de nettoyer les offres HDV système.' }, 500);
        return;
      }
      if (!Number.isInteger(count) || count < 0) fail('Résultat de nettoyage HDV invalide.', 500);
      sendJson(res, {
        ok: true,
        message: `${count} offre(s) HDV du bot supprimée(s).`,
        deletedOffers: count,
      });
      return;
    }

    if (action === 'status') {
      try {
        sendJson(res, { ok: true, status: await ops.status() });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, { ok: false, error: message || 'Échec du diagnostic.' }, 500);
      }
      return;
    }

    const operation = operations[action];
    if (operation) {
      requirePost(req);
      requireCsrf(req);
      req.setTimeout(0);
      let output: string[];
      try {
        output = await runExclusive(action, operation.run);
      } catch (error) {
        if (error instanceof Error && 'payload' in error) throw error;
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, { ok: false, error: message || 'Échec de l’action.' }, 500);
        return;
      }
      sendJson(res, { ok: true, message: operation.message, output: output.join('\n') });
      return;
    }

    if (action === 'log') {
      const type = String(getField(req, 'type') ?? 'game');
      const pattern = logPatterns[type];
      if (!pattern) fail('Type de journal invalide.', 400);

      let files: string[] = [];
      if (fs.existsSync(config.logsDir)) {
        files = fs
          .readdirSync(config.logsDir)
          .filter((name) => pattern.test(name))
          .map((name) => path.join(config.logsDir, name))
          .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      }
      const latest = files[0];
      if (!latest) {
        sendJson(res, {
          ok: true,
          path: null,
          content: 'Aucun journal créé par 04-Management pour le moment.',
        });
        return;
      }

      const size = fs.statSync(latest).size;
      const max = 200000;
      const offset = Math.max(0, size - max);
      let content = '';
      let handle: number | null = null;
      try {
        handle = fs.openSync(latest, 'r');
        const buffer = Buffer.alloc(size - offset);
        fs.readSync(handle, buffer, 0, buffer.length, offset);
        content = buffer.toString('utf8');
      } catch {
        fail('Impossible de lire le journal.', 500);
      } finally {
        if (handle !== null) fs.closeSync(handle);
      }
      sendJson(res, { ok: true, path: latest, content });
      return;
    }

    fail('Action inconnue.', 404);
  }),
);

export default router;

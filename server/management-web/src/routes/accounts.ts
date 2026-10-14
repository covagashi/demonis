/*
Script/File: routes/accounts.ts
Description: Expose la consultation et la gestion securisee des comptes Demonis directement dans demonis_login sans afficher les mots de passe (port de api-accounts.php).
*/

import { Router } from 'express';
import type { Request } from 'express';
import { column, execute, isDuplicateError, isSqlError, loginDb, rows, scalar } from '../db.ts';
import {
  InvalidArgument,
  fail,
  getField,
  postField,
  requireCsrf,
  requirePost,
  sendJson,
  validateInt,
  wrap,
} from '../http.ts';
import { RuntimeError } from '../properties.ts';
import type { Db } from '../db.ts';

const router = Router();

async function validateSchema(db: Db): Promise<void> {
  const required = [
    'guid',
    'account',
    'pass',
    'banned',
    'bannedTime',
    'pseudo',
    'lastConnectionDate',
    'lastIP',
    'points',
    'email',
    'dateRegister',
    'admin',
    'level',
  ];
  const available = new Set(
    (
      await column<string>(
        db,
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'accounts'",
      )
    ).map(String),
  );
  for (const name of required) {
    if (!available.has(name)) {
      throw new RuntimeError(`Schema demonis_login.accounts inattendu : colonne manquante ${name}.`);
    }
  }
}

function stringField(req: Request, key: string, maxLength: number, allowEmpty = false): string {
  const value = String(postField(req, key) ?? '').trim();
  const length = [...value].length;
  // eslint-disable-next-line no-control-regex
  if ((!allowEmpty && value === '') || length > maxLength || /[\x00-\x1F\x7F]/u.test(value)) {
    throw new InvalidArgument(`Valeur invalide pour ${key}.`);
  }
  return value;
}

function loginName(req: Request): string {
  const value = stringField(req, 'account', 30);
  if (!/^[A-Za-z0-9._-]{1,30}$/.test(value)) {
    throw new InvalidArgument(
      'Le compte doit contenir uniquement lettres, chiffres, point, tiret ou underscore.',
    );
  }
  return value;
}

function email(req: Request): string | null {
  const value = stringField(req, 'email', 254, true);
  if (value === '') return null;
  // Approximation de FILTER_VALIDATE_EMAIL
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || /\.\./.test(value) || value.length > 254) {
    throw new InvalidArgument('Adresse e-mail invalide.');
  }
  return value;
}

function flag(req: Request, key: string): number {
  return String(postField(req, key) ?? '0') === '1' ? 1 : 0;
}

function level(req: Request): number {
  const value = validateInt(postField(req, 'level') ?? 0);
  if (value === null || value < 0 || value > 1000) throw new InvalidArgument('Niveau GM invalide.');
  return value;
}

function guid(req: Request): number {
  const value = validateInt(postField(req, 'guid') ?? 0);
  if (value === null || value <= 0) throw new InvalidArgument('Identifiant de compte invalide.');
  return value;
}

function today(): string {
  const d = new Date();
  const pad = (n: number) => (n < 10 ? '0' + n : String(n));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

router.all(
  '/',
  wrap(async (req, res) => {
    try {
      const db = loginDb();
      await validateSchema(db);
      const action = String(getField(req, 'action') ?? 'list');

      if (action === 'list') {
        const query = String(getField(req, 'q') ?? '').trim();
        let where = '';
        let args: unknown[] = [];
        if (query !== '') {
          where =
            " WHERE CAST(`guid` AS CHAR) LIKE ? OR `account` LIKE ? OR `pseudo` LIKE ? OR COALESCE(`email`, '') LIKE ? ";
          const like = '%' + query + '%';
          args = [like, like, like, like];
        }
        const list = await rows(
          db,
          'SELECT `guid`, `account`, `pseudo`, `email`, `banned`, `bannedTime`, `admin`, `level`, `points`, `lastIP`, `lastConnectionDate`, `dateRegister`' +
            ' FROM `accounts`' +
            where +
            ' ORDER BY `account` LIMIT 300',
          args,
        );
        sendJson(res, { ok: true, rows: list });
        return;
      }

      requirePost(req);
      requireCsrf(req);

      if (action === 'create') {
        const account = loginName(req);
        const password = stringField(req, 'password', 128);
        const pseudo = stringField(req, 'pseudo', 30);
        const mail = email(req);
        const admin = flag(req, 'admin');
        const lvl = level(req);
        const banned = flag(req, 'banned');

        const result = await execute(
          db,
          'INSERT INTO `accounts` (`account`, `pass`, `pseudo`, `email`, `admin`, `level`, `banned`, `dateRegister`) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [account, password, pseudo, mail, admin, lvl, banned, today()],
        );
        sendJson(res, {
          ok: true,
          message:
            'Compte cree. Le mot de passe a ete stocke dans le format en clair attendu par le Login Demonis actuel.',
          guid: Number(result.insertId),
        });
        return;
      }

      if (action === 'update') {
        const id = guid(req);
        const account = loginName(req);
        const pseudo = stringField(req, 'pseudo', 30);
        const mail = email(req);
        const admin = flag(req, 'admin');
        const lvl = level(req);
        const banned = flag(req, 'banned');

        const result = await execute(
          db,
          'UPDATE `accounts` SET `account` = ?, `pseudo` = ?, `email` = ?, `admin` = ?, `level` = ?, `banned` = ?,' +
            ' `bannedTime` = CASE WHEN ? = 0 THEN 0 ELSE `bannedTime` END WHERE `guid` = ?',
          [account, pseudo, mail, admin, lvl, banned, banned, id],
        );
        if (result.affectedRows === 0) {
          const count = Number(await scalar(db, 'SELECT COUNT(*) FROM `accounts` WHERE `guid` = ?', [id]));
          if (count !== 1) throw new RuntimeError('Compte introuvable.');
        }
        sendJson(res, { ok: true, message: 'Compte mis a jour.' });
        return;
      }

      if (action === 'password') {
        const id = guid(req);
        const password = stringField(req, 'password', 128);
        const result = await execute(db, 'UPDATE `accounts` SET `pass` = ? WHERE `guid` = ?', [password, id]);
        if (result.affectedRows !== 1) {
          const count = Number(await scalar(db, 'SELECT COUNT(*) FROM `accounts` WHERE `guid` = ?', [id]));
          if (count !== 1) throw new RuntimeError('Compte introuvable.');
        }
        sendJson(res, {
          ok: true,
          message:
            'Mot de passe modifie dans le format en clair attendu par le Login. Il ne sera pas relu ni affiche par cette interface.',
        });
        return;
      }

      fail('Action inconnue.', 404);
    } catch (error) {
      if (error instanceof Error && 'payload' in error) throw error;
      if (isDuplicateError(error)) {
        sendJson(res, { ok: false, error: 'Ce nom de compte existe deja.' }, 409);
        return;
      }
      if (isSqlError(error)) {
        sendJson(res, { ok: false, error: 'Erreur SQL lors de la gestion du compte.' }, 500);
        return;
      }
      throw error;
    }
  }),
);

export default router;

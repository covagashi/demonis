/*
Script/File: routes/dualclass.ts
Description: Expose la consultation des classes des personnages et permet de définir une classe secondaire encore vide avec validation serveur (port de api-dualclass.php).
*/

import { Router } from 'express';
import { config } from '../config.ts';
import { execute, loginDb, one, rows, scalar } from '../db.ts';
import {
  InvalidArgument,
  fail,
  getField,
  postField,
  requireCsrf,
  requirePost,
  sendJson,
  toInt,
  wrap,
} from '../http.ts';
import { readPropertiesTrimmed, RuntimeError } from '../properties.ts';

const router = Router();

function forbiddenPairs(): string[] {
  const props = readPropertiesTrimmed(config.gameConfig);
  const value = (props['dualclass.forbiddenPairs'] ?? '').trim();
  if (value === '') return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

function isForbidden(primary: number, secondary: number, pairs: string[]): boolean {
  return pairs.includes(`${primary}-${secondary}`) || pairs.includes(`${secondary}-${primary}`);
}

function isPlayableClass(classId: number): boolean {
  return (classId >= 1 && classId <= 12) || [21, 22, 23, 24, 25, 26, 27].includes(classId);
}

router.all(
  '/',
  wrap(async (req, res) => {
    const db = loginDb();

    const columnCount = Number(
      await scalar(
        db,
        "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'players' AND COLUMN_NAME = 'secondary_class'",
      ),
    );
    if (columnCount !== 1) throw new RuntimeError('La migration secondary_class n’est pas installée.');

    const action = String(getField(req, 'action') ?? 'list');

    if (action === 'list') {
      const query = String(getField(req, 'q') ?? '').trim();
      let where = '';
      let args: unknown[] = [];
      if (query !== '') {
        where = ' WHERE CAST(`id` AS CHAR) LIKE ? OR `name` LIKE ? ';
        args = ['%' + query + '%', '%' + query + '%'];
      }
      const list = await rows(
        db,
        'SELECT `id`, `name`, `level`, `class`, `secondary_class`, `prestige`, `prestige_xp` FROM `players`' +
          where +
          ' ORDER BY `name` LIMIT 200',
        args,
      );
      sendJson(res, { ok: true, rows: list, forbiddenPairs: forbiddenPairs() });
      return;
    }

    requirePost(req);
    requireCsrf(req);

    if (action === 'set') {
      const playerId = toInt(postField(req, 'playerId') ?? 0);
      const secondary = toInt(postField(req, 'secondaryClass') ?? 0);
      if (playerId <= 0 || !isPlayableClass(secondary)) {
        throw new InvalidArgument('Identifiant de personnage ou classe secondaire invalide.');
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const player = await one(
          connection,
          'SELECT `id`, `name`, `class`, `secondary_class` FROM `players` WHERE `id` = ? FOR UPDATE',
          [playerId],
        );
        if (!player) throw new RuntimeError('Personnage introuvable.');

        const primary = toInt(player.class);
        const currentSecondary = toInt(player.secondary_class);
        if (currentSecondary !== 0) {
          throw new RuntimeError(
            'Une classe secondaire existe déjà. La v1.5.0 bloque son remplacement pour ne pas conserver des sorts de l’ancienne classe.',
          );
        }
        if (primary === secondary) {
          throw new RuntimeError('La classe secondaire doit être différente de la classe principale.');
        }
        if (isForbidden(primary, secondary, forbiddenPairs())) {
          throw new RuntimeError('Cette combinaison de classes est interdite par la configuration.');
        }

        const update = await execute(
          connection,
          'UPDATE `players` SET `secondary_class` = ? WHERE `id` = ? AND `secondary_class` = 0',
          [secondary, playerId],
        );
        if (update.affectedRows !== 1) {
          throw new RuntimeError('La classe secondaire n’a pas pu être enregistrée.');
        }
        await connection.commit();
      } catch (error) {
        try {
          await connection.rollback();
        } catch {
          // déjà annulée
        }
        throw error;
      } finally {
        connection.release();
      }

      sendJson(res, {
        ok: true,
        message: 'Classe secondaire enregistrée. Le personnage doit se reconnecter pour charger ses sorts.',
      });
      return;
    }

    fail('Action inconnue.', 404);
  }),
);

export default router;

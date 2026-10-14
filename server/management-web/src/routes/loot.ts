/*
Version: 1.3.6.2
Script/File: loot.ts
Description: Gère les règles Smart Loot additif avec recherche lisible, exclusions, pagination, statut du preset de provenance, paramètres de pity et publication du runtime Game (port de api-loot.php).
*/

import fs from 'node:fs';
import { Router } from 'express';
import { config } from '../config.ts';
import {
  columns,
  entityNameMap,
  entitySearch,
  execute,
  gameDb,
  itemSchema,
  monsterSchema,
  placeholders,
  rows,
  scalar,
  tableExists,
  type Db,
  type Row,
} from '../db.ts';
import {
  fail,
  getField,
  InvalidArgument,
  postField,
  requireCsrf,
  requirePost,
  sendJson,
  toFloat,
  toInt,
  wrap,
} from '../http.ts';
import { readProperties, RuntimeError } from '../properties.ts';

const router = Router();

function pickColumnCi(cols: Record<string, unknown>, candidates: string[]): string | null {
  const index = new Map<string, string>();
  for (const name of Object.keys(cols)) index.set(name.toLowerCase(), name);
  for (const candidate of candidates) {
    const found = index.get(candidate.toLowerCase());
    if (found !== undefined) return found;
  }
  return null;
}

function isNumericSqlType(type: string): boolean {
  return /^(tinyint|smallint|mediumint|int|bigint|decimal|numeric|float|double|real)/i.test(type);
}

async function nativeSchema(db: Db): Promise<Record<string, unknown>> {
  if (!(await tableExists(db, 'drops'))) {
    return { available: false, reason: 'Table drops absente.' };
  }

  const cols = await columns(db, 'drops');
  const monster = pickColumnCi(cols, [
    'monster_id',
    'monsterId',
    'monster',
    'monsters',
    'mob_id',
    'mobId',
    'mob',
    'mobs',
    'monstre_id',
    'monstreId',
    'monstre',
    'monstres',
    'monster_template_id',
    'monsterTemplateId',
  ]);
  const item = pickColumnCi(cols, [
    'item_template_id',
    'itemTemplateId',
    'item_template',
    'item_id',
    'itemId',
    'item',
    'idItem',
    'id_item',
    'object_id',
    'objectId',
    'object',
    'idObj',
    'id_obj',
    'objet_id',
    'objetId',
    'template_id',
    'templateId',
  ]);
  const prospecting = pickColumnCi(cols, [
    'min_prospecting',
    'prospecting',
    'prospection',
    'pp',
    'seuil',
    'threshold',
    'seuilPP',
    'seuil_pp',
  ]);
  const quantity = pickColumnCi(cols, [
    'max_quantity',
    'maxQuantity',
    'quantity',
    'quantite',
    'max',
    'maxCount',
    'max_count',
  ]);

  const ignored = [monster, item, prospecting, quantity].filter((c): c is string => c !== null);
  const chanceColumns: string[] = [];
  for (const [name, definition] of Object.entries(cols)) {
    if (ignored.includes(name)) continue;
    if (!isNumericSqlType(String(definition.Type ?? ''))) continue;
    if (/(taux|rate|chance|percent|pourcent)/i.test(name)) chanceColumns.push(name);
  }

  return {
    available: true,
    columns: Object.keys(cols),
    monster,
    item,
    prospecting,
    quantity,
    chances: chanceColumns,
  };
}

async function enrichRules(db: Db, rules: Row[]): Promise<Row[]> {
  if (rules.length === 0) return [];

  const monsterIds: number[] = [];
  const itemIds: number[] = [];
  for (const rule of rules) {
    monsterIds.push(toInt(rule.source_monster_id ?? 0));
    itemIds.push(toInt(rule.item_template_id ?? 0));
  }

  const monsterNames = await entityNameMap(db, await monsterSchema(db), monsterIds);
  const itemNames = await entityNameMap(db, await itemSchema(db), itemIds);

  for (const rule of rules) {
    const monsterId = toInt(rule.source_monster_id ?? 0);
    const itemId = toInt(rule.item_template_id ?? 0);
    rule.source_monster_name = monsterNames.get(monsterId) ?? null;
    rule.item_name = itemNames.get(itemId) ?? null;
  }
  return rules;
}

async function enrichExclusions(db: Db, exclusions: Row[]): Promise<Row[]> {
  if (exclusions.length === 0) return [];

  const monsterIds: number[] = [];
  const itemIds: number[] = [];
  for (const exclusion of exclusions) {
    const entityId = toInt(exclusion.entity_id ?? 0);
    if ((exclusion.entity_type ?? '') === 'monster') monsterIds.push(entityId);
    else if ((exclusion.entity_type ?? '') === 'item') itemIds.push(entityId);
  }

  const monsterNames = await entityNameMap(db, await monsterSchema(db), monsterIds);
  const itemNames = await entityNameMap(db, await itemSchema(db), itemIds);

  for (const exclusion of exclusions) {
    const entityId = toInt(exclusion.entity_id ?? 0);
    exclusion.entity_name =
      (exclusion.entity_type ?? '') === 'monster'
        ? (monsterNames.get(entityId) ?? null)
        : (itemNames.get(entityId) ?? null);
  }
  return exclusions;
}

async function searchEntityIds(db: Db, query: string): Promise<{ monster: number[]; item: number[] }> {
  return {
    monster: (await entitySearch(db, await monsterSchema(db), query, 100)).map((r) => r.id),
    item: (await entitySearch(db, await itemSchema(db), query, 100)).map((r) => r.id),
  };
}

function stringValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean')
    return String(value);
  return JSON.stringify(value);
}

async function refreshRuntime(db: Db): Promise<{ path: string; rules: number; exclusions: number }> {
  const target = config.smartLootRuntime;
  const rules = await rows(
    db,
    'SELECT source_monster_id, item_template_id, chance_percent, min_prospecting, min_quantity, max_quantity' +
      ' FROM smart_loot_rules WHERE enabled = 1 ORDER BY source_monster_id, item_template_id, id',
  );
  const exclusions = (await tableExists(db, 'smart_loot_exclusions'))
    ? await rows(
        db,
        'SELECT entity_type, entity_id FROM smart_loot_exclusions ORDER BY entity_type, entity_id, id',
      )
    : [];

  const lines = ['# DEMONIS_SMART_LOOT_RUNTIME_V1', '# Généré depuis MariaDB. Ne pas éditer manuellement.'];
  for (const row of rules) {
    lines.push(
      [
        'R',
        toInt(row.source_monster_id),
        toInt(row.item_template_id),
        stringValue(row.chance_percent),
        toInt(row.min_prospecting),
        toInt(row.min_quantity),
        toInt(row.max_quantity),
      ].join('\t'),
    );
  }
  for (const row of exclusions) {
    if (row.entity_type !== 'monster' && row.entity_type !== 'item') continue;
    lines.push(['X', String(row.entity_type), toInt(row.entity_id)].join('\t'));
  }

  const temp = `${target}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(temp, lines.join('\r\n') + '\r\n');
  } catch {
    throw new RuntimeError('Impossible d’écrire le runtime Smart Loot.');
  }
  try {
    fs.renameSync(temp, target);
  } catch {
    fs.rmSync(temp, { force: true });
    throw new RuntimeError('Impossible de publier le runtime Smart Loot.');
  }

  return { path: target, rules: rules.length, exclusions: exclusions.length };
}

async function presetStatus(db: Db): Promise<Record<string, unknown>> {
  const count = async (sql: string): Promise<number> => toInt((await scalar(db, sql)) ?? 0);
  const counts = {
    total: await count('SELECT COUNT(*) FROM smart_loot_rules'),
    enabled: await count('SELECT COUNT(*) FROM smart_loot_rules WHERE enabled = 1'),
    autoCraft: await count("SELECT COUNT(*) FROM smart_loot_rules WHERE notes LIKE 'AUTO-CRAFT-1.3.5|%'"),
    overrides: await count("SELECT COUNT(*) FROM smart_loot_rules WHERE notes LIKE 'OVERRIDE-1.3.5|%'"),
    legacyNativePreset: await count(
      "SELECT COUNT(*) FROM smart_loot_rules WHERE notes LIKE 'Preset Demonis 1.43.7%'",
    ),
  };

  const props = readProperties(config.gameConfig);
  const globalEnabled = (props['loot.global.enabled'] ?? 'false').trim().toLowerCase() === 'true';
  const respectNative = (props['loot.global.respectNativeDrops'] ?? 'true').trim().toLowerCase() === 'true';
  const pityThreshold = Math.max(0, toInt(props['loot.global.pity.threshold'] ?? 0));

  return {
    counts,
    globalEnabled,
    respectNativeDrops: respectNative,
    pityThreshold,
    pityEnabled: pityThreshold > 1,
    presetReady: globalEnabled && respectNative && counts.autoCraft > 0 && counts.legacyNativePreset === 0,
  };
}

router.all(
  '/',
  wrap(async (req, res) => {
    const db = gameDb();
    if (!(await tableExists(db, 'smart_loot_rules'))) {
      throw new RuntimeError('Le schéma Smart Loot n’est pas installé.');
    }

    const action = getField(req, 'action') ?? 'list';

    if (action === 'lookup') {
      const kind = (getField(req, 'kind') ?? '').trim();
      const query = (getField(req, 'q') ?? '').trim();
      if (kind !== 'item' && kind !== 'monster') {
        throw new InvalidArgument('Type de recherche inconnu.');
      }
      const schema = kind === 'item' ? await itemSchema(db) : await monsterSchema(db);
      sendJson(res, { ok: true, kind, rows: await entitySearch(db, schema, query, 20) });
      return;
    }

    if (action === 'list') {
      let page = Math.max(1, toInt(getField(req, 'page') ?? 1));
      const pageSize = Math.min(100, Math.max(10, toInt(getField(req, 'pageSize') ?? 50)));
      const q = (getField(req, 'q') ?? '').trim();
      const enabled = (getField(req, 'enabled') ?? '').trim();
      const where: string[] = [];
      const args: unknown[] = [];

      if (q !== '') {
        const qClauses = [
          'CAST(source_monster_id AS CHAR) LIKE ?',
          'CAST(item_template_id AS CHAR) LIKE ?',
          'notes LIKE ?',
        ];
        args.push('%' + q + '%', '%' + q + '%', '%' + q + '%');

        const entityIds = await searchEntityIds(db, q);
        if (entityIds.monster.length > 0) {
          qClauses.push('source_monster_id IN (' + placeholders(entityIds.monster.length) + ')');
          args.push(...entityIds.monster);
        }
        if (entityIds.item.length > 0) {
          qClauses.push('item_template_id IN (' + placeholders(entityIds.item.length) + ')');
          args.push(...entityIds.item);
        }
        where.push('(' + qClauses.join(' OR ') + ')');
      }
      if (enabled === '0' || enabled === '1') {
        where.push('enabled = ?');
        args.push(toInt(enabled));
      }
      const whereSql = where.length > 0 ? ' WHERE ' + where.join(' AND ') : '';

      const total = toInt((await scalar(db, 'SELECT COUNT(*) FROM smart_loot_rules' + whereSql, args)) ?? 0);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.min(page, pages);
      const offset = (page - 1) * pageSize;

      const sql =
        'SELECT id, enabled, source_monster_id, item_template_id, chance_percent,' +
        ' min_prospecting, min_quantity, max_quantity, notes FROM smart_loot_rules' +
        whereSql +
        ' ORDER BY source_monster_id, item_template_id, id' +
        ` LIMIT ${pageSize} OFFSET ${offset}`;
      const rules = await enrichRules(db, await rows(db, sql, args));

      const exclusions = (await tableExists(db, 'smart_loot_exclusions'))
        ? await enrichExclusions(
            db,
            await rows(
              db,
              'SELECT id, entity_type, entity_id, reason FROM smart_loot_exclusions ORDER BY entity_type, entity_id, id',
            ),
          )
        : [];

      sendJson(res, {
        ok: true,
        rules,
        exclusions,
        pagination: { page, pageSize, pages, total },
        nativeSchema: await nativeSchema(db),
        engineReady: fs.existsSync(config.smartLootMarker),
        preset: await presetStatus(db),
        runtime: await refreshRuntime(db),
      });
      return;
    }

    requirePost(req);
    requireCsrf(req);

    if (action === 'seed-native') {
      fail(
        'Ce preset a été retiré : recopier les drops natifs créerait des doublons. Le preset 1.3.5 est construit depuis les recettes et la provenance des ingrédients.',
        410,
      );
    }

    if (action === 'save') {
      const id = toInt(postField(req, 'id') ?? 0);
      const source = Math.max(0, toInt(postField(req, 'source_monster_id') ?? 0));
      const item = Math.max(0, toInt(postField(req, 'item_template_id') ?? 0));
      const chance = toFloat((postField(req, 'chance_percent') ?? '0').replace(/,/g, '.'));
      const pp = Math.max(0, toInt(postField(req, 'min_prospecting') ?? 0));
      const min = Math.max(1, toInt(postField(req, 'min_quantity') ?? 1));
      const max = Math.max(min, toInt(postField(req, 'max_quantity') ?? 1));
      const enabledRaw = postField(req, 'enabled') ?? '';
      const enabled = enabledRaw !== '' && enabledRaw !== '0' ? 1 : 0;
      const notes = (postField(req, 'notes') ?? '').trim();
      if (source < 1 || item < 1 || chance < 0 || chance > 100) {
        throw new InvalidArgument('Règle Smart Loot invalide.');
      }

      if (id > 0) {
        await execute(
          db,
          'UPDATE smart_loot_rules SET enabled=?, source_monster_id=?, item_template_id=?, chance_percent=?, min_prospecting=?, min_quantity=?, max_quantity=?, notes=? WHERE id=?',
          [enabled, source, item, chance, pp, min, max, notes || null, id],
        );
      } else {
        await execute(
          db,
          'INSERT INTO smart_loot_rules (enabled,source_monster_id,item_template_id,chance_percent,min_prospecting,min_quantity,max_quantity,notes) VALUES (?,?,?,?,?,?,?,?)',
          [enabled, source, item, chance, pp, min, max, notes || null],
        );
      }
      sendJson(res, {
        ok: true,
        message: 'Règle Smart Loot enregistrée.',
        runtime: await refreshRuntime(db),
      });
      return;
    }

    if (action === 'delete') {
      await execute(db, 'DELETE FROM smart_loot_rules WHERE id=?', [toInt(postField(req, 'id') ?? 0)]);
      sendJson(res, { ok: true, message: 'Règle Smart Loot supprimée.', runtime: await refreshRuntime(db) });
      return;
    }

    if (action === 'save-exclusion') {
      if (!(await tableExists(db, 'smart_loot_exclusions'))) {
        throw new RuntimeError('La table des exclusions Smart Loot n’est pas installée.');
      }
      const id = toInt(postField(req, 'id') ?? 0);
      const type = (postField(req, 'entity_type') ?? '').trim();
      const entityId = Math.max(0, toInt(postField(req, 'entity_id') ?? 0));
      const reason = (postField(req, 'reason') ?? '').trim();
      if ((type !== 'monster' && type !== 'item') || entityId < 1) {
        throw new InvalidArgument('Exclusion Smart Loot invalide.');
      }
      if (id > 0) {
        await execute(
          db,
          'UPDATE smart_loot_exclusions SET entity_type=?, entity_id=?, reason=? WHERE id=?',
          [type, entityId, reason || null, id],
        );
      } else {
        await execute(
          db,
          'INSERT INTO smart_loot_exclusions (entity_type,entity_id,reason) VALUES (?,?,?) ON DUPLICATE KEY UPDATE reason=VALUES(reason)',
          [type, entityId, reason || null],
        );
      }
      sendJson(res, {
        ok: true,
        message: 'Exclusion Smart Loot enregistrée.',
        runtime: await refreshRuntime(db),
      });
      return;
    }

    if (action === 'delete-exclusion') {
      await execute(db, 'DELETE FROM smart_loot_exclusions WHERE id=?', [toInt(postField(req, 'id') ?? 0)]);
      sendJson(res, {
        ok: true,
        message: 'Exclusion Smart Loot supprimée.',
        runtime: await refreshRuntime(db),
      });
      return;
    }

    fail('Action inconnue.', 404);
  }),
);

export default router;

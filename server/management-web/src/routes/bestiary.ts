/*
Script/File: bestiary.ts
Description: Bestiaire Demonis — résolution normalisée des objets, recherche unifiée des drops natifs et Smart Loot, données par grade. Port de api-bestiary.php.
*/

import { Router } from 'express';
import type { Request } from 'express';
import {
  type ColumnInfo,
  type Db,
  type EntitySchema,
  type Row,
  columns,
  entityNameMap,
  entitySchema,
  entitySearch,
  gameDb,
  itemSchema,
  monsterSchema,
  one,
  placeholders,
  positiveIds,
  quoteIdent,
  rows,
  tableExists,
} from '../db.ts';
import {
  InvalidArgument,
  fail,
  getField,
  isDigits,
  isNumeric,
  sendJson,
  toFloat,
  toInt,
  wrap,
} from '../http.ts';
import { geography, matchGeography } from '../bestiary-geography.ts';
import { smartContext, smartEnrich } from '../bestiary-smartloot.ts';

type Columns = Record<string, ColumnInfo>;

/** (string) PHP sur une valeur SQL ou JSON inconnue. */
function str(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object')
    return Buffer.isBuffer(value) ? value.toString('utf8') : JSON.stringify(value);
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint')
    return String(value);
  return '';
}

function pickColumnCi(cols: Columns, candidates: string[]): string | null {
  const index = new Map<string, string>();
  for (const name of Object.keys(cols)) index.set(name.toLowerCase(), name);
  for (const candidate of candidates) {
    const found = index.get(candidate.toLowerCase());
    if (found !== undefined) return found;
  }
  return null;
}

interface DropSchema {
  available: boolean;
  columns: Columns;
  monster: string | null;
  monsterList?: boolean;
  item: string | null;
  prospecting?: string | null;
  quantity?: string | null;
  chances?: string[];
}

interface Schema {
  monsterTable: string;
  monsterColumns: Columns;
  id: string | null;
  name: string | null;
  gfx: string | null;
  family: string | null;
  level: string | null;
  grades: string | null;
  levelDerived: boolean;
  drops: DropSchema;
  smartLoot: boolean;
}

async function dropSchema(db: Db): Promise<DropSchema> {
  if (!(await tableExists(db, 'drops'))) {
    return { available: false, columns: {}, monster: null, item: null };
  }
  const cols = await columns(db, 'drops');
  const monster = pickColumnCi(cols, [
    'monster_id',
    'monsterId',
    'monsterid',
    'monster',
    'monsters',
    'mob_id',
    'mobId',
    'mobid',
    'mob',
    'mobs',
    'monstre_id',
    'monstreId',
    'monstre',
    'monstres',
    'monster_template_id',
    'monsterTemplateId',
    'mob_template_id',
    'mobTemplateId',
  ]);
  const item = pickColumnCi(cols, [
    'item_template_id',
    'itemTemplateId',
    'itemtemplateid',
    'item_template',
    'itemTemplate',
    'item_id',
    'itemId',
    'itemid',
    'item',
    'idItem',
    'id_item',
    'object_id',
    'objectId',
    'objectid',
    'object',
    'idObj',
    'id_obj',
    'objet_id',
    'objetId',
    'objet',
    'template_id',
    'templateId',
    'templateid',
  ]);
  let monsterList = false;
  if (monster !== null && cols[monster] !== undefined) {
    monsterList = !/^(tinyint|smallint|mediumint|int|bigint)/i.test(String(cols[monster].Type ?? ''));
  }
  const prospecting = pickColumnCi(cols, [
    'min_prospecting',
    'prospecting',
    'prospection',
    'pp',
    'ceil',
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
  const chances = Object.keys(cols).filter((name) => /(taux|rate|chance|percent|pourcent)/i.test(name));
  const trailing = (s: string): number => {
    const m = /(\d+)$/.exec(s);
    return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
  };
  chances.sort((a, b) => {
    const na = trailing(a);
    const nb = trailing(b);
    if (na !== nb) return na < nb ? -1 : 1;
    return a.toLowerCase().localeCompare(b.toLowerCase());
  });
  return { available: true, columns: cols, monster, monsterList, item, prospecting, quantity, chances };
}

async function loadSchema(db: Db): Promise<Schema> {
  const monsterTable = (await tableExists(db, 'monsters'))
    ? 'monsters'
    : (await tableExists(db, 'monster'))
      ? 'monster'
      : null;
  if (monsterTable === null) throw new Error('Table monstres introuvable.');
  const cols = await columns(db, monsterTable);
  const grades = pickColumnCi(cols, ['grades', 'grade']);
  const directLevel = pickColumnCi(cols, ['level', 'lvl', 'niveau']);
  return {
    monsterTable,
    monsterColumns: cols,
    id: pickColumnCi(cols, ['id', 'ID', 'guid']),
    name: pickColumnCi(cols, ['name', 'nom']),
    gfx: pickColumnCi(cols, ['gfxID', 'gfxId', 'gfxid', 'gfx']),
    family: pickColumnCi(cols, ['family', 'family_id', 'familyId', 'famille']),
    level: directLevel,
    grades,
    levelDerived: directLevel === null && grades !== null,
    drops: await dropSchema(db),
    smartLoot: await tableExists(db, 'smart_loot_rules'),
  };
}

function gradeLevels(value: unknown): number[] {
  if (value === null || value === undefined || str(value).trim() === '') return [];
  const levels: number[] = [];
  for (const raw of str(value).split('|')) {
    const grade = raw.trim();
    if (grade === '') continue;
    // La partie numérique avant "@" porte le niveau du grade ; entrées sans données après "@" ignorées.
    const m = /^(\d+)@(.+)$/.exec(grade);
    if (m && m[2]!.trim() !== '') levels.push(toInt(m[1]));
  }
  return [...new Set(levels)];
}

function enrichRow(row: Row, schema: Schema): Row {
  let levels: number[] = [];
  if (schema.level !== null && schema.level in row && isNumeric(row[schema.level])) {
    levels = [toInt(row[schema.level])];
  } else if (schema.grades !== null && schema.grades in row) {
    levels = gradeLevels(row[schema.grades]);
  }
  row._demonis_levels = levels;
  row._demonis_level_min = levels.length ? Math.min(...levels) : null;
  row._demonis_level_max = levels.length ? Math.max(...levels) : null;
  return row;
}

function matchLevel(row: Row, min: string, max: string): boolean {
  if (min === '' && max === '') return true;
  const levels: unknown = row._demonis_levels;
  if (!Array.isArray(levels) || levels.length === 0) return false;
  const numeric = levels.map((v) => Number(v));
  const rowMin = Math.min(...numeric);
  const rowMax = Math.max(...numeric);
  if (min !== '' && isNumeric(min) && rowMax < toInt(min)) return false;
  if (max !== '' && isNumeric(max) && rowMin > toInt(max)) return false;
  return true;
}

interface NormalizedDrop {
  itemId: number | null;
  itemName: string | null;
  rates: { label: string; value: number }[];
  minProspecting: number | null;
  maxQuantity: number | null;
}

interface NativeDrops {
  available: boolean;
  rows: Row[];
  normalized: NormalizedDrop[];
  reason?: string;
  columns?: string[];
  mapping?: Record<string, unknown>;
}

async function nativeDrops(db: Db, monsterId: number, ds: DropSchema): Promise<NativeDrops> {
  if (!ds.available) return { available: false, rows: [], normalized: [], reason: 'Table drops absente.' };
  if (ds.monster === null) {
    return {
      available: false,
      rows: [],
      normalized: [],
      reason: 'Colonne monstre de drops non reconnue ; aucun lien n’est inventé.',
      columns: Object.keys(ds.columns),
    };
  }
  const monsterColumn = quoteIdent(ds.monster);
  let list: Row[];
  if (ds.monsterList) {
    list = await rows(db, `SELECT * FROM \`drops\` WHERE CAST(${monsterColumn} AS CHAR) REGEXP ?`, [
      `(^|[^0-9])${monsterId}([^0-9]|$)`,
    ]);
  } else {
    list = await rows(db, `SELECT * FROM \`drops\` WHERE ${monsterColumn} = ?`, [monsterId]);
  }
  const itemIds: number[] = [];
  if (ds.item !== null) for (const row of list) itemIds.push(toInt(row[ds.item] ?? 0));
  const itemNames = await entityNameMap(db, await itemSchema(db), itemIds);
  const normalized: NormalizedDrop[] = [];
  for (const row of list) {
    const itemId = ds.item !== null ? toInt(row[ds.item] ?? 0) : 0;
    const itemName = itemNames.get(itemId) ?? null;
    row._demonis_item_id = itemId > 0 ? itemId : null;
    row._demonis_item_name = itemName;
    const rates: { label: string; value: number }[] = [];
    for (const chanceColumn of ds.chances ?? []) {
      if (chanceColumn in row && isNumeric(row[chanceColumn])) {
        rates.push({ label: chanceColumn, value: toFloat(row[chanceColumn]) });
      }
    }
    normalized.push({
      itemId: itemId > 0 ? itemId : null,
      itemName,
      rates,
      minProspecting:
        ds.prospecting != null && isNumeric(row[ds.prospecting] ?? null) ? toInt(row[ds.prospecting]) : null,
      maxQuantity:
        ds.quantity != null && isNumeric(row[ds.quantity] ?? null) ? toInt(row[ds.quantity]) : null,
    });
  }
  return {
    available: true,
    rows: list,
    normalized,
    mapping: {
      monster: ds.monster,
      item: ds.item,
      prospecting: ds.prospecting ?? null,
      quantity: ds.quantity ?? null,
      chances: ds.chances ?? [],
    },
  };
}

async function smartLoot(db: Db, monsterId: number): Promise<Row[]> {
  if (!(await tableExists(db, 'smart_loot_rules'))) return [];
  const list = await rows(
    db,
    'SELECT * FROM smart_loot_rules WHERE source_monster_id = ? ORDER BY enabled DESC, chance_percent DESC, item_template_id',
    [monsterId],
  );
  const itemNames = await entityNameMap(
    db,
    await itemSchema(db),
    list.map((r) => r.item_template_id),
  );
  for (const row of list) row.item_name = itemNames.get(toInt(row.item_template_id ?? 0)) ?? null;
  return smartEnrich(db, list, monsterId);
}

function pipeParts(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  return str(value)
    .split('|')
    .map((s) => s.trim());
}

function numberOrText(value: string): number | string | null {
  value = value.trim();
  if (value === '') return null;
  if (/^-?\d+$/.test(value)) return toInt(value);
  const dotted = value.replace(/,/g, '.');
  if (isNumeric(dotted)) return toFloat(dotted);
  return value;
}

function labeledValues(
  value: string,
  separator: string,
  labels: string[],
): { label: string; value: number | string | null }[] {
  if (value.trim() === '') return [];
  return value
    .split(separator)
    .map((s) => s.trim())
    .map((part, index) => ({ label: labels[index] ?? `Valeur ${index + 1}`, value: numberOrText(part) }));
}

function spellSchema(db: Db): Promise<EntitySchema | null> {
  return entitySchema(db, ['sorts', 'spells'], ['id', 'ID', 'spell_id', 'spellId'], ['nom', 'name', 'label']);
}

interface ParsedSpell {
  id: number;
  level: number | null;
  raw: string;
  name?: string | null;
}

function parseSpellChunk(chunk: string): ParsedSpell[] {
  chunk = chunk.trim();
  if (chunk === '' || chunk === '-1' || chunk === '||||') return [];
  const result: ParsedSpell[] = [];
  const matches = [...chunk.matchAll(/(\d+)\s*[@:#]\s*(\d+)/g)];
  if (matches.length > 0) {
    for (const m of matches) result.push({ id: toInt(m[1]), level: toInt(m[2]), raw: m[0] });
    return result;
  }
  for (const token of chunk.split(/[^0-9]+/)) {
    if (token !== '' && toInt(token) > 0) result.push({ id: toInt(token), level: null, raw: token });
  }
  return result;
}

async function structuredGrades(
  db: Db,
  monster: Row,
  schema: Schema,
  native: NativeDrops,
  smart: Row[],
): Promise<Row[]> {
  const cols = schema.monsterColumns;
  const gradesColumn = schema.grades;
  const statsColumn = pickColumnCi(cols, ['stats']);
  const statsInfoColumn = pickColumnCi(cols, ['statsInfos', 'stats_infos']);
  const spellsColumn = pickColumnCi(cols, ['spells', 'sorts']);
  const hpColumn = pickColumnCi(cols, ['pdvs', 'pdv', 'hp', 'life']);
  const pointsColumn = pickColumnCi(cols, ['points', 'pa_pm', 'papm']);
  const initColumn = pickColumnCi(cols, ['inits', 'init', 'initiative']);
  const xpColumn = pickColumnCi(cols, ['exps', 'exp', 'xp', 'experience']);

  let gradeParts = gradesColumn !== null ? pipeParts(monster[gradesColumn] ?? '') : [];
  if (gradeParts.length === 0 && schema.level !== null) gradeParts = [str(monster[schema.level])];

  const statsParts = statsColumn !== null ? pipeParts(monster[statsColumn] ?? '') : [];
  const spellParts = spellsColumn !== null ? pipeParts(monster[spellsColumn] ?? '') : [];
  const hpParts = hpColumn !== null ? pipeParts(monster[hpColumn] ?? '') : [];
  const pointsParts = pointsColumn !== null ? pipeParts(monster[pointsColumn] ?? '') : [];
  const initParts = initColumn !== null ? pipeParts(monster[initColumn] ?? '') : [];
  const xpParts = xpColumn !== null ? pipeParts(monster[xpColumn] ?? '') : [];
  const statsInfo =
    statsInfoColumn !== null
      ? labeledValues(str(monster[statsInfoColumn]), ';', [
          'Dommages',
          '% dommages',
          'Soins',
          'Créatures invocables',
        ])
      : [];

  const parsedSpellGrades: ParsedSpell[][] = [];
  const spellIds: number[] = [];
  gradeParts.forEach((_g, index) => {
    parsedSpellGrades[index] = parseSpellChunk(spellParts[index] ?? '');
    for (const spell of parsedSpellGrades[index] ?? []) spellIds.push(spell.id);
  });
  const spellNames = await entityNameMap(db, await spellSchema(db), spellIds);

  const result: Row[] = [];
  gradeParts.forEach((gradeRawIn, index) => {
    const gradeRaw = gradeRawIn.trim();
    if (gradeRaw === '') return;
    let level: number | null = null;
    let resistRaw = '';
    const m = /^(\d+)@(.+)$/.exec(gradeRaw);
    if (m) {
      level = toInt(m[1]);
      resistRaw = m[2]!.trim();
    } else if (isNumeric(gradeRaw)) {
      level = toInt(gradeRaw);
    }
    const points = labeledValues(pointsParts[index] ?? '', ';', ['PA', 'PM']);
    const pa = points[0]?.value ?? null;
    const pm = points[1]?.value ?? null;

    const spells: ParsedSpell[] = (parsedSpellGrades[index] ?? []).map((spell) => ({
      ...spell,
      name: spellNames.get(spell.id) ?? null,
    }));

    const gradeDrops: Row[] = [];
    for (const drop of native.normalized) {
      const rates = drop.rates;
      let rate = rates[index] ?? null;
      if (rate === null && rates.length === 1) rate = rates[0]!;
      const { rates: _omit, ...gradeDrop } = drop;
      gradeDrops.push({
        ...gradeDrop,
        rate: rate !== null ? toFloat(rate.value) : null,
        rateLabel: rate?.label ?? null,
      });
    }

    result.push({
      index: index + 1,
      level,
      hp: numberOrText(hpParts[index] ?? ''),
      pa,
      pm,
      initiative: numberOrText(initParts[index] ?? ''),
      xp: numberOrText(xpParts[index] ?? ''),
      stats: labeledValues(statsParts[index] ?? '', ',', [
        'Force',
        'Sagesse',
        'Intelligence',
        'Chance',
        'Agilité',
      ]),
      statsInfo,
      resistances: labeledValues(resistRaw, ';', [
        'Neutre',
        'Terre',
        'Feu',
        'Eau',
        'Air',
        'Esquive PA',
        'Esquive PM',
      ]),
      spells,
      nativeDrops: gradeDrops,
      smartLoot: smart,
      raw: {
        grade: gradeRaw,
        stats: statsParts[index] ?? '',
        spells: spellParts[index] ?? '',
        hp: hpParts[index] ?? '',
        points: pointsParts[index] ?? '',
        initiative: initParts[index] ?? '',
        xp: xpParts[index] ?? '',
      },
    });
  });
  return result;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  acirc: 'â',
  ccedil: 'ç',
  ocirc: 'ô',
  ucirc: 'û',
  icirc: 'î',
  euml: 'ë',
  iuml: 'ï',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  ugrave: 'ù',
  oelig: 'œ',
  aelig: 'æ',
  rsquo: '’',
  lsquo: '‘',
};

function htmlEntityDecode(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body] ?? whole;
  });
}

const ACCENTS: Record<string, string> = {
  à: 'a',
  á: 'a',
  â: 'a',
  ä: 'a',
  ã: 'a',
  å: 'a',
  ç: 'c',
  è: 'e',
  é: 'e',
  ê: 'e',
  ë: 'e',
  ì: 'i',
  í: 'i',
  î: 'i',
  ï: 'i',
  ñ: 'n',
  ò: 'o',
  ó: 'o',
  ô: 'o',
  ö: 'o',
  õ: 'o',
  ù: 'u',
  ú: 'u',
  û: 'u',
  ü: 'u',
  ý: 'y',
  ÿ: 'y',
  œ: 'oe',
  æ: 'ae',
};

function normalizeSearchText(value: string): string {
  value = htmlEntityDecode(value).trim();
  value = value
    .replace(/[’‘`´]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/_/g, ' ');
  value = value.toLowerCase();
  value = value.replace(/[àáâäãåçèéêëìíîïñòóôöõùúûüýÿœæ]/g, (c) => ACCENTS[c] ?? c);
  value = value.replace(/[^a-z0-9]+/g, ' ');
  return value.replace(/\s+/g, ' ').trim();
}

function normalizePositiveIds(ids: unknown[]): number[] {
  return positiveIds(ids).sort((a, b) => a - b);
}

interface ItemHit {
  id: number;
  name: string;
  match: string;
}

async function searchItemsRobust(db: Db, query: string, limit = 100): Promise<ItemHit[]> {
  query = query.trim();
  if (query === '') return [];
  const schema = await itemSchema(db);
  if (schema === null) return [];

  if (isDigits(query)) {
    const map = await entityNameMap(db, schema, [toInt(query)]);
    const name = map.get(toInt(query));
    return name !== undefined ? [{ id: toInt(query), name, match: 'id' }] : [];
  }

  const normalRows = await entitySearch(db, schema, query, limit);
  if (normalRows.length > 0) return normalRows.map((row) => ({ id: row.id, name: row.name, match: 'sql' }));

  // Repli : parcours ID + nom des templates, indépendant de la collation MariaDB.
  const list = await rows(
    db,
    `SELECT ${quoteIdent(schema.id)} AS id, ${quoteIdent(schema.name)} AS name FROM ${quoteIdent(schema.table)} WHERE ${quoteIdent(schema.name)} IS NOT NULL`,
  );
  const needle = normalizeSearchText(query);
  const exact: ItemHit[] = [];
  const partial: ItemHit[] = [];
  for (const row of list) {
    const id = toInt(row.id ?? 0);
    const name = str(row.name).trim();
    if (id <= 0 || name === '') continue;
    const normalizedName = normalizeSearchText(name);
    if (normalizedName === needle) {
      exact.push({ id, name, match: 'normalized-exact' });
      continue;
    }
    if (needle !== '' && normalizedName.includes(needle))
      partial.push({ id, name, match: 'normalized-partial' });
  }
  exact.sort((a, b) => a.id - b.id);
  partial.sort((a, b) => {
    const byLength = Buffer.byteLength(a.name) - Buffer.byteLength(b.name);
    return byLength !== 0 ? byLength : a.id - b.id;
  });
  return [...exact, ...partial].slice(0, Math.max(1, limit));
}

async function nativeMonsterIdsForItems(db: Db, itemIds: number[], schema: Schema): Promise<number[]> {
  const ds = schema.drops;
  itemIds = normalizePositiveIds(itemIds);
  if (itemIds.length === 0 || !ds.available || ds.monster === null || ds.item === null) return [];
  const monsterColumn = quoteIdent(ds.monster);
  const itemColumn = quoteIdent(ds.item);
  const ph = placeholders(itemIds.length);
  if (!ds.monsterList) {
    const list = await rows(
      db,
      `SELECT DISTINCT ${monsterColumn} AS monster_id FROM \`drops\` WHERE ${itemColumn} IN (${ph})`,
      itemIds,
    );
    return normalizePositiveIds(list.map((r) => r.monster_id));
  }
  const list = await rows(
    db,
    `SELECT ${monsterColumn} AS monster_refs FROM \`drops\` WHERE ${itemColumn} IN (${ph})`,
    itemIds,
  );
  const monsterIds: number[] = [];
  for (const row of list) {
    for (const m of str(row.monster_refs).matchAll(/\d+/g)) {
      if (toInt(m[0]) > 0) monsterIds.push(toInt(m[0]));
    }
  }
  return normalizePositiveIds(monsterIds);
}

async function smartMonsterIdsForItems(db: Db, itemIds: number[], schema: Schema): Promise<number[]> {
  itemIds = normalizePositiveIds(itemIds);
  if (itemIds.length === 0 || !schema.smartLoot) return [];
  const list = await rows(
    db,
    `SELECT DISTINCT source_monster_id FROM smart_loot_rules WHERE enabled = 1 AND item_template_id IN (${placeholders(itemIds.length)})`,
    itemIds,
  );
  return normalizePositiveIds(list.map((r) => r.source_monster_id));
}

async function dropSources(
  db: Db,
  query: string,
  schema: Schema,
): Promise<Record<string, unknown> & { items: ItemHit[]; monsterIds: number[] }> {
  const items = await searchItemsRobust(db, query, 100);
  const itemIds = normalizePositiveIds(items.map((i) => i.id));
  const nativeMonsterIds = await nativeMonsterIdsForItems(db, itemIds, schema);
  const smartMonsterIds = await smartMonsterIdsForItems(db, itemIds, schema);
  const monsterIds = normalizePositiveIds([...nativeMonsterIds, ...smartMonsterIds]);
  const monsterNames = await entityNameMap(db, await monsterSchema(db), monsterIds);
  return {
    query,
    items,
    nativeMonsterIds,
    smartMonsterIds,
    monsterIds,
    monsters: monsterIds.map((id) => ({ id, name: monsterNames.get(id) ?? null })),
  };
}

function addNativeExistsFilter(where: string[], schema: Schema): boolean {
  if (!schema.drops.available || schema.drops.monster === null) return false;
  const dropMonster = quoteIdent(schema.drops.monster);
  const monsterTable = quoteIdent(schema.monsterTable);
  const monsterId = quoteIdent(schema.id!);
  if (schema.drops.monsterList) {
    where.push(
      `EXISTS (SELECT 1 FROM \`drops\` d WHERE CAST(d.${dropMonster} AS CHAR) REGEXP CONCAT('(^|[^0-9])', ${monsterTable}.${monsterId}, '([^0-9]|$)'))`,
    );
  } else {
    where.push(`EXISTS (SELECT 1 FROM \`drops\` d WHERE d.${dropMonster} = ${monsterTable}.${monsterId})`);
  }
  return true;
}

function addSmartExistsFilter(where: string[], schema: Schema): boolean {
  if (!schema.smartLoot) return false;
  where.push(
    `EXISTS (SELECT 1 FROM smart_loot_rules sl WHERE sl.source_monster_id = ${quoteIdent(schema.monsterTable)}.${quoteIdent(schema.id!)} AND sl.enabled = 1)`,
  );
  return true;
}

function mapping(schema: Schema): Record<string, unknown> {
  return {
    id: schema.id,
    name: schema.name,
    gfx: schema.gfx,
    family: schema.family,
    level: schema.level,
    grades: schema.grades,
    derivedLevels: '_demonis_levels',
    derivedLevelMin: '_demonis_level_min',
    derivedLevelMax: '_demonis_level_max',
  };
}

function q(req: Request, key: string): string {
  return (getField(req, key) ?? '').trim();
}

const router = Router();

router.all(
  '/',
  wrap(async (req, res) => {
    const db = gameDb();
    const schema = await loadSchema(db);
    if (schema.id === null || schema.name === null)
      throw new Error('Colonnes ID/nom des monstres non reconnues.');

    const action = getField(req, 'action') ?? 'search';

    if (action === 'lookup-items') {
      sendJson(res, { ok: true, rows: await searchItemsRobust(db, q(req, 'q'), 20) });
      return;
    }

    if (action === 'drop-sources') {
      const query = q(req, 'q');
      if (query === '') throw new InvalidArgument('Objet requis.');
      sendJson(res, { ok: true, sources: await dropSources(db, query, schema) });
      return;
    }

    if (action === 'meta') {
      let families: unknown[] = [];
      if (schema.family !== null) {
        const familyColumn = quoteIdent(schema.family);
        const list = await rows(
          db,
          `SELECT DISTINCT ${familyColumn} AS value FROM ${quoteIdent(schema.monsterTable)} WHERE ${familyColumn} IS NOT NULL ORDER BY ${familyColumn} LIMIT 500`,
        );
        families = list.map((r) => r.value);
      }
      const nativeDropFilter =
        schema.drops.available && schema.drops.monster !== null && schema.drops.item !== null;
      const geo = geography();
      sendJson(res, {
        ok: true,
        schema: {
          table: schema.monsterTable,
          id: schema.id,
          name: schema.name,
          gfx: schema.gfx,
          family: schema.family,
          level: schema.level,
          grades: schema.grades,
          levelDerived: schema.levelDerived,
          columns: Object.keys(schema.monsterColumns),
          dropColumns: Object.keys(schema.drops.columns),
          dropMonsterColumn: schema.drops.monster,
          dropMonsterIsList: Boolean(schema.drops.monsterList),
          dropItemColumn: schema.drops.item,
          families,
        },
        geography: { areas: geo.areas ?? [], zones: geo.zones ?? [] },
        filters: {
          family: schema.family !== null,
          gfx: schema.gfx !== null,
          level: schema.level !== null || schema.levelDerived,
          nativeDrop: nativeDropFilter,
          smartLoot: schema.smartLoot,
          dropItem: nativeDropFilter || schema.smartLoot,
        },
      });
      return;
    }

    if (action === 'search') {
      const region = q(req, 'region');
      const zone = q(req, 'zone');
      if ((region !== '' && region !== '-1' && !isDigits(region)) || (zone !== '' && !isDigits(zone))) {
        throw new InvalidArgument('Région ou zone invalide');
      }
      const query = q(req, 'q');
      const family = q(req, 'family');
      const gfxId = q(req, 'gfxId');
      const levelMin = q(req, 'levelMin');
      const levelMax = q(req, 'levelMax');
      const dropItem = q(req, 'dropItem');
      const lootSource = q(req, 'lootSource');
      const where: string[] = [];
      const args: unknown[] = [];

      const table = quoteIdent(schema.monsterTable);
      const idColumn = quoteIdent(schema.id);
      const nameColumn = quoteIdent(schema.name);

      if (query !== '') {
        if (isDigits(query)) {
          where.push(`(${idColumn} = ? OR ${nameColumn} LIKE ?)`);
          args.push(toInt(query), '%' + query + '%');
        } else {
          where.push(`${nameColumn} LIKE ?`);
          args.push('%' + query + '%');
        }
      }
      if (family !== '' && schema.family !== null) {
        where.push(`${quoteIdent(schema.family)} = ?`);
        args.push(family);
      }
      if (gfxId !== '' && isDigits(gfxId) && schema.gfx !== null) {
        where.push(`${quoteIdent(schema.gfx)} = ?`);
        args.push(toInt(gfxId));
      }
      if (lootSource === 'native') addNativeExistsFilter(where, schema);
      else if (lootSource === 'smart') addSmartExistsFilter(where, schema);

      if (dropItem !== '') {
        const sources = await dropSources(db, dropItem, schema);
        const monsterIds = sources.monsterIds;
        if (sources.items.length === 0 || monsterIds.length === 0) {
          sendJson(res, { ok: true, rows: [], dropSearch: sources, mapping: mapping(schema) });
          return;
        }
        where.push(`${idColumn} IN (${placeholders(monsterIds.length)})`);
        args.push(...monsterIds);
      }

      const requiresDerivedLevelFilter = (levelMin !== '' || levelMax !== '') && schema.levelDerived;
      if (!requiresDerivedLevelFilter && schema.level !== null) {
        const levelColumn = quoteIdent(schema.level);
        if (levelMin !== '' && isNumeric(levelMin)) {
          where.push(`${levelColumn} >= ?`);
          args.push(toInt(levelMin));
        }
        if (levelMax !== '' && isNumeric(levelMax)) {
          where.push(`${levelColumn} <= ?`);
          args.push(toInt(levelMax));
        }
      }

      const listColumns = [
        ...new Set(
          [schema.id, schema.name, schema.gfx, schema.grades, schema.level, schema.family].filter(
            (c): c is string => Boolean(c),
          ),
        ),
      ];
      const sql =
        `SELECT ${listColumns.map(quoteIdent).join(',')} FROM ${table}` +
        (where.length ? ' WHERE ' + where.join(' AND ') : '') +
        ` ORDER BY ${idColumn}`;
      const result: Row[] = [];
      for (const row of await rows(db, sql, args)) {
        if (!matchGeography(toInt(row[schema.id]), region, zone)) continue;
        const enriched = enrichRow(row, schema);
        if (!matchLevel(enriched, levelMin, levelMax)) continue;
        result.push(enriched);
      }
      sendJson(res, {
        ok: true,
        rows: result,
        dropSearch: dropItem !== '' ? await dropSources(db, dropItem, schema) : null,
        mapping: mapping(schema),
      });
      return;
    }

    if (action === 'monster') {
      const id = toInt(getField(req, 'id') ?? 0);
      const monster = await one(
        db,
        `SELECT * FROM ${quoteIdent(schema.monsterTable)} WHERE ${quoteIdent(schema.id)} = ? LIMIT 1`,
        [id],
      );
      if (!monster) fail('Monstre introuvable.', 404);
      const enriched = enrichRow(monster, schema);
      const native = await nativeDrops(db, id, schema.drops);
      const smart = await smartLoot(db, id);
      const grades = await structuredGrades(db, enriched, schema, native, smart);
      sendJson(res, {
        ok: true,
        monster: enriched,
        mapping: mapping(schema),
        grades,
        nativeDrops: native,
        smartLoot: smart,
        smartLootContext: smartContext(id),
      });
      return;
    }

    fail('Action inconnue.', 404);
  }),
);

export default router;

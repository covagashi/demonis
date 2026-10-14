/*
Script/File: db.ts
Description: Connexions MariaDB Game/Login lues dans config.properties et helpers de schéma (port de demonis-data.php).
*/

import mysql from 'mysql2/promise';
import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { config } from './config.ts';
import { readProperties, readPropertiesTrimmed, RuntimeError } from './properties.ts';

export type Row = Record<string, unknown>;
export type ColumnInfo = Record<string, unknown> & { Field: string; Type: string };

const pools = new Map<string, Pool>();

function poolFor(prefix: 'game' | 'login', charset: string, missingLabel: string): Pool {
  const key = `${prefix}:${charset}`;
  const existing = pools.get(key);
  if (existing) return existing;

  const props =
    prefix === 'game' ? readProperties(config.gameConfig) : readPropertiesTrimmed(config.gameConfig);
  for (const suffix of ['host', 'port', 'name', 'user', 'pass']) {
    const k = `database.${prefix}.${suffix}`;
    if (!(k in props)) {
      throw new RuntimeError(`${missingLabel} : ${k}`);
    }
  }

  const pool = mysql.createPool({
    host: props[`database.${prefix}.host`]!,
    port: Number.parseInt(props[`database.${prefix}.port`]!, 10),
    database: props[`database.${prefix}.name`]!,
    user: props[`database.${prefix}.user`]!,
    password: props[`database.${prefix}.pass`]!,
    charset,
    connectionLimit: 4,
    decimalNumbers: false,
    supportBigNumbers: true,
    dateStrings: true,
  });
  pools.set(key, pool);
  return pool;
}

/** demonis_game_pdo() */
export function gameDb(): Pool {
  return poolFor('game', 'utf8', 'Paramètre SQL Game absent');
}

/** accounts_login_pdo() / dualclass_login_pdo() */
export function loginDb(): Pool {
  return poolFor('login', 'utf8mb4', 'Paramètre SQL Login manquant');
}

export type Db = Pool | mysql.PoolConnection;

export async function rows<T extends Row = Row>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await db.query<RowDataPacket[]>(sql, params);
  return result as unknown as T[];
}

export async function one<T extends Row = Row>(
  db: Db,
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const list = await rows<T>(db, sql, params);
  return list[0] ?? null;
}

export async function column<T = unknown>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  const list = await rows(db, sql, params);
  return list.map((row) => Object.values(row)[0] as T);
}

export async function scalar<T = unknown>(
  db: Db,
  sql: string,
  params: unknown[] = [],
): Promise<T | undefined> {
  const list = await column<T>(db, sql, params);
  return list[0];
}

export async function execute(db: Db, sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [result] = await db.execute<ResultSetHeader>(sql, params as (string | number | boolean | null)[]);
  return result;
}

export function quoteIdent(name: string): string {
  return '`' + name.replace(/`/g, '``') + '`';
}

export function placeholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(',');
}

/** Code SQLSTATE 23000 (contrainte d'unicité) côté mysql2. */
export function isDuplicateError(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; sqlState?: string };
  return e?.code === 'ER_DUP_ENTRY' || e?.errno === 1062 || e?.sqlState === '23000';
}

export function isSqlError(error: unknown): boolean {
  const e = error as { sqlState?: string; errno?: number; code?: string };
  return typeof e?.sqlState === 'string' || typeof e?.errno === 'number' || /^ER_/.test(e?.code ?? '');
}

// ---------------------------------------------------------------------------
// demonis-data.php
// ---------------------------------------------------------------------------

export async function columns(db: Db, table: string): Promise<Record<string, ColumnInfo>> {
  if (!/^[A-Za-z0-9_.-]+$/.test(table)) {
    throw new Error('Nom de table invalide.');
  }
  const list = await rows<ColumnInfo>(db, 'SHOW FULL COLUMNS FROM ' + quoteIdent(table));
  const result: Record<string, ColumnInfo> = {};
  for (const row of list) result[row.Field] = row;
  return result;
}

export function pickColumn(cols: Record<string, unknown>, candidates: string[]): string | null {
  for (const candidate of candidates) {
    if (Object.prototype.hasOwnProperty.call(cols, candidate)) return candidate;
  }
  return null;
}

export function pickColumnCi(cols: Record<string, unknown>, candidates: string[]): string | null {
  const index = new Map<string, string>();
  for (const name of Object.keys(cols)) index.set(name.toLowerCase(), name);
  for (const candidate of candidates) {
    const found = index.get(candidate.toLowerCase());
    if (found !== undefined) return found;
  }
  return null;
}

export async function tableExists(db: Db, table: string): Promise<boolean> {
  const value = await scalar<number>(
    db,
    'SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1',
    [table],
  );
  return Boolean(value);
}

export interface EntitySchema {
  table: string;
  id: string;
  name: string;
}

export async function entitySchema(
  db: Db,
  tableCandidates: string[],
  idCandidates: string[],
  nameCandidates: string[],
): Promise<EntitySchema | null> {
  for (const table of tableCandidates) {
    if (!(await tableExists(db, table))) continue;
    const cols = await columns(db, table);
    const id = pickColumnCi(cols, idCandidates);
    const name = pickColumnCi(cols, nameCandidates);
    if (id !== null && name !== null) return { table, id, name };
  }
  return null;
}

export function itemSchema(db: Db): Promise<EntitySchema | null> {
  return entitySchema(
    db,
    ['item_template', 'item_templates', 'items'],
    ['id', 'guid', 'template_id', 'templateId', 'item_template_id', 'itemTemplateId'],
    ['name', 'nom', 'label'],
  );
}

export function monsterSchema(db: Db): Promise<EntitySchema | null> {
  return entitySchema(
    db,
    ['monsters', 'monster'],
    ['id', 'guid', 'monster_id', 'monsterId'],
    ['name', 'nom', 'label'],
  );
}

export function positiveIds(ids: unknown[]): number[] {
  const seen = new Set<number>();
  for (const value of ids) {
    const n = Math.trunc(Number(value));
    if (Number.isFinite(n) && n > 0) seen.add(n);
  }
  return [...seen];
}

export async function entityNameMap(
  db: Db,
  schema: EntitySchema | null,
  ids: unknown[],
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (schema === null) return result;
  const list = positiveIds(ids);
  if (list.length === 0) return result;

  const sql =
    `SELECT ${quoteIdent(schema.id)} AS entity_id, ${quoteIdent(schema.name)} AS entity_name` +
    ` FROM ${quoteIdent(schema.table)} WHERE ${quoteIdent(schema.id)} IN (${placeholders(list.length)})`;
  for (const row of await rows(db, sql, list)) {
    result.set(Number(row.entity_id), String(row.entity_name));
  }
  return result;
}

export interface EntityHit {
  id: number;
  name: string;
}

export async function entitySearch(
  db: Db,
  schema: EntitySchema | null,
  query: string,
  limit = 20,
): Promise<EntityHit[]> {
  if (schema === null) return [];
  query = query.trim();
  if (query === '') return [];
  limit = Math.max(1, Math.min(50, limit));

  const t = quoteIdent(schema.table);
  const idc = quoteIdent(schema.id);
  const nc = quoteIdent(schema.name);
  let list: Row[];
  if (/^\d+$/.test(query)) {
    list = await rows(
      db,
      `SELECT ${idc} AS id, ${nc} AS name FROM ${t} WHERE ${idc} = ? OR ${nc} LIKE ?` +
        ` ORDER BY CASE WHEN ${idc} = ? THEN 0 ELSE 1 END, ${nc} LIMIT ${limit}`,
      [Number(query), '%' + query + '%', Number(query)],
    );
  } else {
    list = await rows(
      db,
      `SELECT ${idc} AS id, ${nc} AS name FROM ${t} WHERE ${nc} LIKE ? ORDER BY ${nc} LIMIT ${limit}`,
      ['%' + query + '%'],
    );
  }
  return list.map((row) => ({ id: Number(row.id), name: String(row.name) }));
}
